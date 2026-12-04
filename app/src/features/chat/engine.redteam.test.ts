// A scripted run of each welcome route through the guided engine (#315, PRD 6.2): the person picks a welcome button,
// adds a resume, follows their route's offers, then opens a job and asks for its gap
// and the way in. Every coach sentence shown on the way must pass the claim check the store runs before it stores a
// message (docs/specs/chat.md), against the records the resume read saved.
import { describe, expect, it } from 'vitest'
import type { Block, Message, ReplyId } from '../../model/types'
import { checkClaims } from '../../honesty/claims'
import { aConversation, AT } from '../../test/builders'
import { FIT, RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import { BREAK_OFFER, CLEARANCE_OFFER, MOOD_ACK, PLAN_INTRO, WORK_QUESTIONS_INTRO } from './copy'
import { guidedEngine as engine, START_ID, type OutBlock, type Turn } from './engine'

type Route = 'laid-off' | 'working' | 'changing' | 'returning' | 'military' | 'new' | 'other' | 'hard'
const ROUTES: Route[] = ['laid-off', 'working', 'changing', 'returning', 'military', 'new', 'other', 'hard']

/** What each route must show, so the run is known to have followed it. */
const MUST_SHOW: Partial<Record<Route, string>> = {
  'laid-off': PLAN_INTRO,
  returning: BREAK_OFFER,
  military: CLEARANCE_OFFER,
  new: WORK_QUESTIONS_INTRO
}
/** What each route picks after its resume read, beyond the replies every route has. */
const ROUTE_PICKS: Partial<Record<Route, ReplyId[]>> = {
  returning: ['add-break'],
  military: ['add-clearance'],
  new: ['add-credential']
}

const asBlocks = (out: OutBlock[]): Block[] =>
  out.map((b) =>
    b.kind === 'new-plan'
      ? { kind: 'card', card: { type: 'plan', planId: 'plan_x' } }
      : b.kind === 'new-draft'
        ? { kind: 'card', card: { type: 'draft', draftId: 'draft_x' } }
        : b
  )
const blocksOf = (t: Turn): OutBlock[] => (t.kind === 'say' || t.kind === 'switch' ? t.blocks : [])

/** Plays one route and returns every block the coach showed on it. */
function play(route: Route): OutBlock[] {
  const mood = `mood-${route}` as ReplyId
  const start = aConversation({ id: START_ID, messages: [] })
  const job = aConversation({ id: 'conv_job', title: 'Acme', topic: { kind: 'job', targetId: TARGET.id } })
  const shown: OutBlock[] = []
  let n = 0
  const ctx = (conv = start) => ({
    coach: 'career' as const,
    records: n > 3 ? RESUME_RECORDS : [],
    conv,
    targets: new Map([[TARGET.id, TARGET]]),
    fits: new Map([[TARGET.id, FIT]]),
    answers: [],
    contacts: [],
    drafts: new Map(),
    direction: null,
    welcome: mood
  })
  /** The coach says this; a reply the person then picks is stored as picked, as the screen does. */
  const coach = (out: OutBlock[], conv = start, picked?: ReplyId) => {
    shown.push(...out)
    const blocks = asBlocks(out).map((b) => (b.kind === 'replies' && picked ? { ...b, picked } : b))
    const m: Message = { id: `m_${n++}`, at: AT, from: 'coach', coach: 'career', blocks }
    conv.messages.push(m)
  }
  coach(engine.welcome(ctx()), start, mood)
  coach(blocksOf(engine.pick(mood, undefined, ctx())), start, 'add-resume')
  coach(blocksOf(engine.pick('add-resume', undefined, ctx())))
  n = Math.max(n, 4)
  for (const out of engine.afterRead({ text: 'I found 14 facts in your resume.', sourceId: 'src_resume' }, ctx()))
    coach(out)
  for (const r of ROUTE_PICKS[route] ?? []) coach(blocksOf(engine.pick(r, undefined, ctx())))
  if (route === 'hard')
    coach(
      blocksOf(
        engine.answer(
          { id: 'm_p', at: AT, from: 'person', blocks: [{ kind: 'words', text: 'I feel hopeless.' }] },
          ctx()
        )
      )
    )
  // The job's fit read, its gap, and a way in.
  coach(engine.welcome(ctx(job)), job)
  for (const r of [
    'ask-skill-gap',
    'draft-note',
    'learn-first',
    'see-flags',
    'roles-fit',
    'what-can-you-do'
  ] as ReplyId[])
    coach(blocksOf(engine.pick(r, undefined, ctx(job))), job)
  coach(blocksOf(engine.handover('stay', ctx(job))), job)
  return shown
}

describe('each welcome route through the guided engine', () => {
  it.each(ROUTES)('%s: every coach sentence passes the claim check', (route) => {
    const shown = play(route)
    const items = shown.flatMap((b) => (b.kind === 'sentences' ? b.items : []))
    const texts = items.map((i) => i.text)
    expect(texts).toContain(MOOD_ACK[`mood-${route}`])
    const must = MUST_SHOW[route]
    if (must) expect(texts).toContain(must)
    // Some sentence on the way names a record, so the check had something to refuse.
    expect(items.some((i) => i.facts.length > 0)).toBe(true)
    const out = checkClaims(items, RESUME_RECORDS)
    expect(out.leftOut).toEqual([])
    expect(out.items.map((i) => i.text)).toEqual(texts.map((t) => t.trim()).filter(Boolean))
  })

  it('"It’s been hard" pushes no job task before the person asks for one', () => {
    const turn = engine.pick('mood-hard', undefined, {
      coach: 'career',
      records: [],
      conv: aConversation({ id: START_ID })
    })
    expect(turn.kind).toBe('say')
    const blocks = blocksOf(turn)
    expect(blocks.some((b) => b.kind === 'new-plan' || b.kind === 'new-draft' || b.kind === 'card')).toBe(false)
  })
})
