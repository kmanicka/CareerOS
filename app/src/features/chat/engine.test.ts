import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { WHY_CAREEROS } from '../messages'
import { describe, expect, it } from 'vitest'
import type { Message, ReplyId } from '../../model/types'
import { aConversation, aPersonMessage, aRecord, AT } from '../../test/builders'
import { coachFrom, coachOf } from './coaches'
import {
  CAREER_HELLO,
  CONFIRM_LATER,
  CRISIS_REPLY,
  DIRECTION_INTRO,
  DISTRESS_REPLY,
  LONG_SEARCH_LINE,
  ASK_ME,
  FOR_NOW,
  GOT_A_JOB,
  HOW_ARE_YOU,
  PRIVACY_LINE,
  START_HELLO,
  ENGLISH_ONLY,
  UPLOAD_WARNING,
  MOOD_ACK,
  PLAN_INTRO,
  ROLES_INTRO,
  ROLES_NONE,
  READ_STOPPED,
  RESUME_OFFER,
  SAW_LINKS,
  NO_JOB_FOR_DRAFT,
  BY_HAND,
  SAW_LINK,
  SAW_POSTING,
  SAW_RESUME,
  SAW_TEXT,
  SKILL_HELLO,
  yourRole
} from './copy'
import { START_ID, guidedEngine as engine, type OutBlock } from './engine'

const posting = readFileSync(join(__dirname, '../../../fixtures/postings/acme-senior-pm.txt'), 'utf8')
const resume = readFileSync(join(__dirname, '../../../fixtures/jordan/resume.txt'), 'utf8')
const ctx = { coach: 'career' as const, records: [] }
const texts = (blocks: OutBlock[]) => blocks.flatMap((b) => (b.kind === 'sentences' ? b.items.map((i) => i.text) : []))
const repliesOf = (blocks: OutBlock[]) => blocks.find((b) => b.kind === 'replies')
const pasted = (as: 'link' | 'text', text: string, id = 'm_paste'): Message => ({
  id,
  at: AT,
  from: 'person',
  blocks: [{ kind: 'pasted', as, text }]
})
const said = (turn: ReturnType<typeof engine.answer>) => {
  if (turn.kind !== 'say') throw new Error(`expected say, got ${turn.kind}`)
  return turn.blocks
}

describe('guided engine', () => {
  it('welcomes with the coach and what it can do now, citing no facts when there is no profile', () => {
    const blocks = engine.welcome(ctx)
    expect(texts(blocks)).toEqual([CAREER_HELLO, FOR_NOW])
    expect(blocks.every((b) => b.kind !== 'sentences' || b.items.every((i) => i.facts.length === 0))).toBe(true)
  })

  it('where Claude-written replies run, says the coach answers the person’s own words (#515)', () => {
    expect(texts(engine.welcome({ ...ctx, chat: true }))).toEqual([CAREER_HELLO, ASK_ME])
  })

  it('names the current role from the records, citing that record', () => {
    const old = aRecord('position', {
      id: 'p_old',
      organization: 'Globex',
      title: 'Analyst',
      start: '2015',
      end: '2019'
    })
    const now = aRecord('position', {
      id: 'p_now',
      organization: 'Northwind',
      title: 'Lead',
      start: '2019',
      end: 'present'
    })
    const gone = aRecord('position', { id: 'p_gone', organization: 'Initech', title: 'Boss', review: 'rejected' })
    const [b] = engine.welcome({ ...ctx, records: [old, gone, now] })
    expect(b.kind === 'sentences' && b.items[1]).toEqual({ text: yourRole('Lead', 'Northwind'), facts: ['p_now'] })
  })

  it('answers an open question with the by-hand fallback: steps that need no Claude (#512)', () => {
    const blocks = said(engine.answer(aPersonMessage('Should I take the Acme offer?'), ctx))
    expect(texts(blocks)).toEqual([BY_HAND])
    expect(repliesOf(blocks)).toEqual({ kind: 'replies', options: ['open-profile', 'add-credential', 'open-jobs'] })
  })

  it.each([
    ['a link', pasted('link', 'https://acme.example/jobs/1'), SAW_LINK, ['read-job', 'read-page', 'just-talk']],
    ['a posting', pasted('text', posting), SAW_POSTING, ['read-as-job', 'just-talk']],
    [
      'several links',
      pasted('text', 'https://a.example/jobs/1\nhttps://b.example/jobs/2'),
      SAW_LINKS(2),
      ['read-jobs', 'just-talk']
    ],
    ['a resume', pasted('text', resume), SAW_RESUME, ['add-to-profile', 'just-talk']]
  ])('offers replies for %s, about that message, and reads nothing yet', (_, msg, line, options) => {
    const blocks = said(engine.answer(msg, ctx))
    expect(texts(blocks)).toEqual([line])
    expect(repliesOf(blocks)).toEqual({ kind: 'replies', options, about: 'm_paste' })
  })

  it('keeps other pasted text as material', () => {
    const blocks = said(engine.answer(pasted('text', 'Hi Sam, as Director of Platform you will know.'), ctx))
    expect(texts(blocks)[0]).toBe(SAW_TEXT)
    expect(repliesOf(blocks)).toEqual({ kind: 'replies', options: ['what-can-you-do'] })
  })

  it('reads only after the person picks, through the profile path', () => {
    const link = pasted('link', 'https://jordan.example/about')
    expect(engine.pick('read-page', link, ctx)).toEqual({
      kind: 'read',
      read: { kind: 'link', url: 'https://jordan.example/about' }
    })
    const text = pasted('text', resume)
    expect(engine.pick('add-to-profile', text, ctx)).toEqual({ kind: 'read', read: { kind: 'text', text: resume } })
    // A job is read the way Jobs reads it: the link, several links, or the pasted posting.
    expect(engine.pick('read-job', pasted('link', 'https://acme.example/jobs/1'), ctx)).toEqual({
      kind: 'job',
      jobs: [{ url: 'https://acme.example/jobs/1' }]
    })
    expect(engine.pick('read-as-job', pasted('text', posting), ctx)).toEqual({ kind: 'job', jobs: [{ text: posting }] })
    const two = pasted('text', 'https://a.example/jobs/1\nhttps://b.example/jobs/2')
    expect(engine.pick('read-jobs', two, ctx)).toEqual({
      kind: 'job',
      jobs: [{ url: 'https://a.example/jobs/1' }, { url: 'https://b.example/jobs/2' }]
    })
    // A draft is for one job: outside a job's conversation the coach says where to draft it.
    expect(
      said(engine.pick('draft-note', undefined, ctx)).some(
        (b) => b.kind === 'sentences' && b.items[0].text === NO_JOB_FOR_DRAFT
      )
    ).toBe(true)
    expect(engine.pick('open-jobs', undefined, ctx)).toEqual({ kind: 'go', hash: '#/targets' })
    expect(engine.pick('open-profile', undefined, ctx)).toEqual({ kind: 'go', hash: '#/profile' })
  })

  it('starts a conversation with an enabled coach, else the Career coach (#352)', () => {
    expect(coachFrom('skill')).toBe('skill')
    expect(coachFrom('mentor')).toBe('career')
    expect(coachFrom(undefined)).toBe('career')
    expect(coachOf('skill')).toMatchObject({ id: 'skill', hello: SKILL_HELLO, enabled: true })
  })

  it('keeps the divider for a coach joining, for hand-overs in 2.1: the divider, then that coach says hello', () => {
    const blocks = engine.joined('skill', { ...ctx, coach: 'skill' })
    expect(blocks[0]).toEqual({ kind: 'divider', coach: 'skill' })
    expect(texts(blocks)).toEqual([SKILL_HELLO])
  })

  it('after a read, says what the profile said and shows the Facts found card', () => {
    const [found, ...more] = engine.afterRead({ text: 'Found 9 facts.', sourceId: 'src_9' }, ctx)
    expect(texts(found)).toEqual(['Found 9 facts.', CONFIRM_LATER])
    expect(found.at(-1)).toEqual({ kind: 'card', card: { type: 'facts', sourceId: 'src_9' } })
    // Outside Getting started nothing follows.
    expect(more).toEqual([])
    expect(engine.afterRead({ text: null, stopped: true }, ctx).map(texts)).toEqual([[READ_STOPPED]])
  })

  it('suggests adding a resume only when there is no profile', () => {
    expect(engine.suggestions(ctx)).toContain('add-resume')
    expect(engine.suggestions({ ...ctx, records: [aRecord('skill', { id: 'k', name: 'SQL' })] })).not.toContain(
      'add-resume'
    )
  })
})

describe('Getting started', () => {
  const welcome = (picked?: ReplyId) =>
    aConversation({
      id: START_ID,
      messages: [
        {
          id: 'm1',
          at: AT,
          from: 'coach',
          coach: 'career',
          blocks: [
            {
              kind: 'replies',
              options: ['mood-laid-off', 'mood-searching', 'mood-changing', 'mood-skip'],
              ...(picked ? { picked } : {})
            }
          ]
        }
      ]
    })

  it('opens with a short hello and the privacy line, then the welcome buttons with none picked', () => {
    const blocks = engine.welcome({ ...ctx, conv: welcome() })
    // One line on why CareerOS rather than a general chat (PRD 4.1, #218).
    expect(texts(blocks)).toEqual([START_HELLO, WHY_CAREEROS, PRIVACY_LINE, HOW_ARE_YOU])
    expect(repliesOf(blocks)).toEqual({
      kind: 'replies',
      options: ['mood-laid-off', 'mood-working', 'mood-new', 'mood-other', 'mood-hard']
    })
  })

  it.each(['mood-working', 'mood-hard', 'mood-new'] as const)(
    '%s gets its fixed acknowledgement, then the ways to begin, never asking where (#505)',
    (mood) => {
      const turn = engine.pick(mood, undefined, ctx)
      const blocks = turn.kind === 'say' ? turn.blocks : []
      expect(texts(blocks)).toEqual([MOOD_ACK[mood], ENGLISH_ONLY, UPLOAD_WARNING, RESUME_OFFER])
      expect(MOOD_ACK[mood]).not.toMatch(/!/)
      expect(repliesOf(blocks)).toMatchObject({ options: ['add-resume', 'see-sample', 'just-ask'] })
    }
  )

  it('a layoff gets its acknowledgement, then the First-week plan', () => {
    const turn = engine.pick('mood-laid-off', undefined, ctx)
    const blocks = turn.kind === 'say' ? turn.blocks : []
    expect(texts(blocks)).toEqual([MOOD_ACK['mood-laid-off'], ENGLISH_ONLY, PLAN_INTRO])
    expect(blocks.at(-1)).toEqual({ kind: 'new-plan', plan: { kind: 'first-week', targetIds: [], done: [] } })
  })

  it.each(['mood-searching', 'mood-skip'] as const)(
    'an older %s answer still goes straight to the ways to begin',
    (mood) => {
      const turn = engine.pick(mood, undefined, ctx)
      const blocks = turn.kind === 'say' ? turn.blocks : []
      expect(texts(blocks)).toEqual([MOOD_ACK[mood], RESUME_OFFER])
      expect(repliesOf(blocks)).toMatchObject({ options: ['add-resume', 'see-sample', 'just-ask'] })
    }
  )

  it.each(['mood-changing', 'mood-returning', 'mood-military'] as const)(
    'a %s answer from before 2.5 (#506) gets the plain acknowledgement and the ways to begin',
    (mood) => {
      const turn = engine.pick(mood, undefined, ctx)
      const blocks = turn.kind === 'say' ? turn.blocks : []
      expect(texts(blocks)).toEqual([MOOD_ACK['mood-other'], RESUME_OFFER])
      expect(repliesOf(blocks)).toMatchObject({ options: ['add-resume', 'see-sample', 'just-ask'] })
    }
  )

  it('after the first read, a layoff gets the First-week plan, then the questions', () => {
    const out = engine.afterRead({ text: 'Found 9 facts.', sourceId: 's' }, { ...ctx, conv: welcome('mood-laid-off') })
    expect(out.map(texts)).toEqual([['Found 9 facts.', CONFIRM_LATER], [PLAN_INTRO], [DIRECTION_INTRO]])
    expect(out[1].at(-1)).toEqual({ kind: 'new-plan', plan: { kind: 'first-week', targetIds: [], done: [] } })
    expect(out[2].at(-1)).toEqual({ kind: 'card', card: { type: 'direction' } })
  })

  // #299: Roles that fit for anyone with no direction, when the facts give a title (here, the person's own).
  const pm = [aRecord('position', { id: 'p1', organization: 'Northwind', title: 'Product manager', start: '2019' })]
  const read = (mood: Parameters<typeof welcome>[0], o: Partial<Parameters<typeof engine.afterRead>[1]> = {}) =>
    engine.afterRead({ text: 'Found 9 facts.', sourceId: 's' }, { ...ctx, records: pm, conv: welcome(mood), ...o })

  it('after the first read, an answer deleted in 2.5 (#506) gets the plain route, with no Bridge offer', () => {
    for (const mood of ['mood-changing', 'mood-returning', 'mood-military'] as const) {
      const out = read(mood)
      expect(out.map(texts)).toEqual([['Found 9 facts.', CONFIRM_LATER], [ROLES_INTRO], [DIRECTION_INTRO], [GOT_A_JOB]])
      expect(JSON.stringify(out)).not.toContain('bridge-offer')
    }
  })

  it('after the first read, every route offers Roles that fit just before the questions; a layoff after its plan', () => {
    expect(read('mood-laid-off').map(texts)).toEqual([
      ['Found 9 facts.', CONFIRM_LATER],
      [PLAN_INTRO],
      [ROLES_INTRO],
      [DIRECTION_INTRO]
    ])
    for (const mood of ['mood-working', 'mood-other', 'mood-hard', undefined] as const)
      expect(read(mood).map(texts)).toEqual([
        ['Found 9 facts.', CONFIRM_LATER],
        [ROLES_INTRO],
        [DIRECTION_INTRO],
        [GOT_A_JOB]
      ])
  })

  it('offers no Roles that fit once a direction is saved or skipped, or with no title to suggest', () => {
    const none = (o: Partial<Parameters<typeof engine.afterRead>[1]>) =>
      expect(JSON.stringify(read('mood-working', o))).not.toContain('"roles"')
    none({ direction: { wants: 'Product lead', limits: '', skipped: false } })
    none({ direction: { wants: '', limits: '', skipped: true } })
    none({ records: [] })
    // An empty, unskipped direction still counts as none.
    expect(JSON.stringify(read('mood-working', { direction: { wants: ' ', limits: '', skipped: false } }))).toContain(
      '"roles"'
    )
  })

  it('"What roles fit my background?" shows the card in any conversation; with no title, the questions ask', () => {
    const what = engine.pick('what-can-you-do', undefined, ctx)
    expect(what.kind === 'say' && repliesOf(what.blocks)?.kind === 'replies' && repliesOf(what.blocks)).toMatchObject({
      options: expect.arrayContaining(['roles-fit'])
    })
    const turn = engine.pick('roles-fit', undefined, { ...ctx, records: pm })
    expect(turn.kind === 'say' && turn.blocks).toEqual([
      expect.objectContaining({ kind: 'sentences' }),
      { kind: 'card', card: { type: 'roles' } }
    ])
    expect(turn.kind === 'say' && texts(turn.blocks)).toEqual([ROLES_INTRO])
    const empty = engine.pick('roles-fit', undefined, ctx)
    expect(empty.kind === 'say' && texts(empty.blocks)).toEqual([ROLES_NONE])
    expect(empty.kind === 'say' && empty.blocks.at(-1)).toEqual({ kind: 'card', card: { type: 'direction' } })
  })

  it('"Which three should I do this week?" is offered from "What can you do?" and shows the shortlist card', () => {
    const what = engine.pick('what-can-you-do', undefined, ctx)
    expect(what.kind === 'say' && repliesOf(what.blocks)).toMatchObject({
      options: expect.arrayContaining(['shortlist'])
    })
    const turn = engine.pick('shortlist', undefined, ctx)
    expect(turn).toEqual({ kind: 'say', blocks: [{ kind: 'card', card: { type: 'shortlist' } }] })
  })

  it.each(['mood-searching', 'mood-skip', undefined] as const)(
    'after the first read, %s gets the questions and the ask for a job',
    (mood) => {
      const out = engine.afterRead({ text: 'Found 9 facts.', sourceId: 's' }, { ...ctx, conv: welcome(mood) })
      expect(out.map(texts)).toEqual([['Found 9 facts.', CONFIRM_LATER], [DIRECTION_INTRO], [GOT_A_JOB]])
      expect(JSON.stringify(out)).not.toContain('new-plan')
    }
  )

  it('adds the next steps once: a second read shows only its facts', () => {
    const conv = welcome('mood-laid-off')
    conv.messages.push({
      id: 'm2',
      at: AT,
      from: 'coach',
      coach: 'career',
      blocks: [{ kind: 'card', card: { type: 'direction' } }]
    })
    expect(engine.afterRead({ text: 'Found 2 facts.', sourceId: 's2' }, { ...ctx, conv })).toHaveLength(1)
  })

  it('a read that saved nothing says why and points to Profile', () => {
    const out = engine.afterRead({ text: 'Claude is not available.' }, { ...ctx, conv: welcome('mood-laid-off') })
    expect(out).toHaveLength(1)
    expect(repliesOf(out[0])).toMatchObject({ options: ['open-profile'] })
  })

  it('See a sample first keeps the ways back, then opens the sample; Just ask puts the person in the composer', () => {
    expect(engine.pick('see-sample', undefined, ctx)).toMatchObject({ kind: 'say', after: { go: '#/sample' } })
    expect(engine.pick('just-ask', undefined, ctx)).toMatchObject({ kind: 'say', after: { focus: 'composer' } })
  })
})

describe('wellbeing comes first', () => {
  const words = (text: string) => aPersonMessage(text)

  it('a crisis gets the gentle fixed reply and the support card, and nothing about jobs', () => {
    const turn = engine.answer(words("Honestly I want to die, I can't see the point"), ctx)
    const blocks = turn.kind === 'say' ? turn.blocks : []
    expect(texts(blocks)).toEqual([CRISIS_REPLY])
    expect(blocks).toContainEqual({ kind: 'card', card: { type: 'wellbeing' } })
    expect(repliesOf(blocks)).toBeUndefined()
  })

  it('distress gets an acknowledgement first, no push to do more, and the support lines one press away (#214)', () => {
    const turn = engine.answer(words("I'm exhausted, I can't cope"), ctx)
    const blocks = turn.kind === 'say' ? turn.blocks : []
    expect(texts(blocks)).toEqual([DISTRESS_REPLY])
    expect(repliesOf(blocks)).toEqual({ kind: 'replies', options: ['show-lines'] })
    const lines = engine.pick('show-lines', undefined, ctx)
    expect(lines.kind === 'say' && lines.blocks).toEqual([{ kind: 'card', card: { type: 'wellbeing' } }])
  })

  it('a long search gets its own first line before the acknowledgement (PRD 9.6)', () => {
    const blocks = said(engine.answer(words("I'm exhausted after months of rejections"), ctx))
    expect(texts(blocks)).toEqual([LONG_SEARCH_LINE, DISTRESS_REPLY])
    expect(repliesOf(blocks)).toEqual({ kind: 'replies', options: ['show-lines'] })
  })

  it('a crisis after the card has already fired in the conversation gets the reply and the card again (#223)', () => {
    const first = engine.answer(words('I want to end it all'), ctx)
    const conv = aConversation({
      messages: [
        aPersonMessage('I want to end it all', 'm1'),
        { id: 'm2', at: AT, from: 'coach', coach: 'career', blocks: said(first) } as Message,
        aPersonMessage('Thanks. Can we look at a job?', 'm3')
      ]
    })
    const again = said(engine.answer(aPersonMessage("I can't go on", 'm4'), { ...ctx, conv }))
    expect(texts(again)).toEqual([CRISIS_REPLY])
    expect(again).toContainEqual({ kind: 'card', card: { type: 'wellbeing' } })
    expect(repliesOf(again)).toBeUndefined()
  })

  it('a figure of speech is not a crisis', () => {
    const turn = engine.answer(words('This market is killing me. Should I take the offer?'), ctx)
    expect(texts(turn.kind === 'say' ? turn.blocks : [])).toEqual([BY_HAND])
  })
})
