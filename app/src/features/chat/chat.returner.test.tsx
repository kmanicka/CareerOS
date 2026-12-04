// Returners (#339): the routes back in, the career-break flow, help to word a break, and a break's reason kept out of
// every prompt.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { CareerBreak, Message } from '../../model/types'
import { AT, aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import type { MessageActions } from './actions'
import { createChatStore } from './chatStore'
import {
  BREAK_SAVED,
  CAREER_HELLO,
  EXPLAIN_BREAK_AFTER,
  EXPLAIN_BREAK_INTRO,
  EXPLAIN_BREAK_SHAPE,
  ROUTE_IDS,
  ROUTE_WORDS,
  ROUTES_INTRO,
  WHAT_DOES_IT_MEAN
} from './copy'
import { guidedEngine, START_ID } from './engine'
import { MessageView } from './MessageView'

afterEach(cleanup)

const JUDGING = /\b(?:outdated|rusty|stale|out of touch|behind the times)\b/i
const allRouteWords = ROUTE_IDS.flatMap((id) => Object.values(ROUTE_WORDS[id]))

describe('the routes’ words', () => {
  it('name no programme, employer or figure, and never judge', () => {
    for (const w of [...allRouteWords, EXPLAIN_BREAK_INTRO, EXPLAIN_BREAK_SHAPE, EXPLAIN_BREAK_AFTER, ROUTES_INTRO]) {
      expect(w).not.toMatch(/\d|[$£€₹]/)
      expect(w).not.toMatch(/\b(?:Inc|Ltd|LLC|plc|Corp)\b/)
      expect(w).not.toMatch(JUDGING)
      // A capital starts a sentence or a quote, never a name.
      for (const m of w.matchAll(/(?<![.!?“”"]\s|^|“)\b[A-Z][a-z]+/g)) expect(['I']).toContain(m[0])
    }
  })

  it('are written for the US (#505)', () => {
    expect(ROUTE_WORDS.returnship.name).toBe('A returnship')
    expect(allRouteWords.join(' ')).not.toMatch(/\bCV\b|programme|NMC/)
  })
})

const card = () =>
  render(
    <MessageView
      msg={{ id: 'm1', at: '', from: 'coach', coach: 'career', blocks: [{ kind: 'card', card: { type: 'routes' } }] }}
      a={{ records: [], byId: new Map(), sources: new Map() } as unknown as MessageActions}
    />
  )

describe('the Routes card', () => {
  it('shows four routes, each with "What does this mean?", named for the route', () => {
    card()
    for (const id of ROUTE_IDS) expect(screen.getByText(ROUTE_WORDS[id].name, { selector: 'strong' })).toBeTruthy()
    const summaries = screen.getAllByText(WHAT_DOES_IT_MEAN)
    expect(summaries).toHaveLength(4)
    // Each is named for its route, not only "What does this mean?".
    expect(summaries[0].textContent).toBe(`${WHAT_DOES_IT_MEAN} ${ROUTE_WORDS.returnship.name}`)
    fireEvent.click(summaries[0])
    expect(screen.getByText(ROUTE_WORDS.returnship.what)).toBeTruthy()
  })
})

describe('asking about a break', () => {
  const ctx = { coach: 'career' as const, records: RESUME_RECORDS, conv: aConversation({ id: 'c1' }) }
  const typed = (text: string): Message => ({ id: 'm', at: '', from: 'person', blocks: [{ kind: 'words', text }] })

  it('"How do I explain my break?" gives a shape with blanks, never a reason', () => {
    const turn = guidedEngine.answer(typed('How do I explain my break to a recruiter?'), ctx)
    expect(JSON.stringify(turn)).toContain(EXPLAIN_BREAK_SHAPE)
    // #464: the ways back in sit beside adding a break, without saving one first.
    expect(JSON.stringify(turn)).toContain('"see-routes"')
  })

  it('"are there returnships for me?" gives the Routes card', () => {
    const turn = guidedEngine.answer(typed('are there returnships I could try?'), ctx)
    expect(turn).toMatchObject({ kind: 'say', blocks: [{}, { kind: 'card', card: { type: 'routes' } }] })
  })
})

describe('a returner’s older conversation', () => {
  it('a conversation with the deleted "Coming back after a break" answer still loads; a saved break says so (#506)', async () => {
    const rt = fakeRuntime()
    const start = aConversation({
      id: START_ID,
      messages: [
        aCoachMessage([CAREER_HELLO], 'h'),
        { id: 'p1', at: AT, from: 'person', blocks: [{ kind: 'words', text: 'Coming back after a break' }] },
        {
          id: 'c2',
          at: AT,
          from: 'coach',
          coach: 'career',
          blocks: [{ kind: 'replies', options: ['mood-returning'], picked: 'mood-returning' }]
        },
        { id: 'c3', at: AT, from: 'coach', coach: 'career', blocks: [{ kind: 'card', card: { type: 'career-break' } }] }
      ]
    })
    const repo = await seededRepo(rt, { records: RESUME_RECORDS, conversations: [start] })
    const store = createChatStore(repo, rt, { id: null, start: true, coach: 'career' })
    await store.getState().load()
    expect(
      await store.getState().addBreak('c3', { start: '2018-06', end: '2020-01', label: 'caring', reason: '' })
    ).toBeNull()
    const said = JSON.stringify(store.getState().conv!.messages.at(-1))
    expect(said).toContain(BREAK_SAVED)
    // The ways back in stay one tap away in the break help, not pushed after a save.
    expect(said).not.toContain('"routes"')
  })
})

describe('a break’s reason never reaches Claude', () => {
  it('not in any chat prompt, whatever tools Claude calls', async () => {
    const REASON = 'Cared for my mother through her cancer treatment'
    const brk: CareerBreak = {
      id: 'brk_1',
      start: '2018-06',
      end: '2020-01',
      label: 'caring',
      reason: REASON,
      addedAt: AT,
      updatedAt: AT
    }
    const rt = fakeRuntime({
      chat: [
        [
          { toolCall: { name: 'profileStatus', input: {} } },
          { toolCall: { name: 'useTools', input: { group: 'plans' } } },
          { toolCall: { name: 'routes', input: {} } },
          { toolCall: { name: 'proposeCareerBreak', input: { start: '2018-06', end: '2020-01', label: 'caring' } } }
        ],
        [{ text: 'A break is yours to describe.' }]
      ]
    } as never)
    const repo = await seededRepo(rt, {
      records: RESUME_RECORDS,
      careerBreaks: [brk],
      conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
    })
    const store = createChatStore(repo, rt, { id: 'c1', coach: 'career', chat: true })
    await store.getState().load()
    await store.getState().send([{ kind: 'words', text: 'what should I do about the years I was away' }])
    expect(rt.chatCalls.length).toBeGreaterThan(1)
    const everything = JSON.stringify([rt.chatCalls, rt.prompts])
    expect(everything).not.toContain('cancer')
    expect(everything).not.toContain(REASON)
    // The coach's cards came from the tools: the Routes card and the Career break form.
    const types = store
      .getState()
      .conv!.messages.at(-1)!
      .blocks.flatMap((b) => (b.kind === 'card' ? [b.card.type] : []))
    expect(types).toEqual(['routes', 'career-break'])
  })
})
