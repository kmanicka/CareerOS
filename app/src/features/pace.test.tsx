// Take a break and quieter mode (#343, PRD 9.6): both persist, a break pauses nudges and suggestions, quieter mode shows
// one card per answer and no counts, and neither hides the Wellbeing card or the support lines.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { breakEnd, countsThings, justBack, onBreak } from '../domain/pace'
import { exportBackup, importBackup } from '../model/backup'
import { createRepo } from '../model/repo'
import type { Message, Target } from '../model/types'
import { localRuntime } from '../runtime/local'
import { AT, aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../test/builders'
import { RESUME_RECORDS } from '../test/fixtures/resumeFixtures'
import type { MessageActions } from './chat/actions'
import { createChatStore } from './chat/chatStore'
import { CAREER_HELLO, CRISIS_REPLY } from './chat/copy'
import { MessageView } from './chat/MessageView'
import { BREAK_BRIEFINGS, BREAK_TODAY_LINE, MORE_CARDS, PICK_UP_AGAIN } from './messages'
import { TodayScreen } from './today'

afterEach(cleanup)

const job = (id: string, company: string): Target => ({
  id,
  sourceId: `src_${id}`,
  company,
  role: 'Product lead',
  requirements: [{ id: 'r', text: 'SQL', tier: 'core', quote: 'SQL' }],
  knockouts: [],
  tier: 3,
  tierSetBy: 'app',
  reason: '',
  nextStep: 'Read the fit',
  status: 'To apply',
  addedAt: AT
})

describe('the pace helpers', () => {
  it('a break is on until its day has passed, or until picked up', () => {
    expect(onBreak({ breakUntil: 'open' }, '2026-12-01')).toBe(true)
    expect(onBreak({ breakUntil: '2026-12-01' }, '2026-12-01')).toBe(true)
    expect(onBreak({ breakUntil: '2026-11-30' }, '2026-12-01')).toBe(false)
    expect(onBreak({}, '2026-12-01')).toBe(false)
    expect(breakEnd('2026-12-28', 7)).toBe('2027-01-04')
    expect(justBack({ backFrom: '2026-12-01' }, '2026-12-01')).toBe(true)
  })

  it('finds sentences that count the person’s things', () => {
    expect(countsThings('SQL comes up in 3 of your 5 jobs.')).toBe(true)
    expect(countsThings('You have 12 facts to look at.')).toBe(true)
    expect(countsThings('SQL comes up in most of the jobs you saved.')).toBe(false)
  })
})

describe('the prefs', () => {
  it('persist, and survive a backup and restore', async () => {
    const from = createRepo(localRuntime().store)
    await from.setPrefs({ quiet: true, breakUntil: '2026-12-08' })
    const to = createRepo(localRuntime().store)
    expect(await importBackup(to, await exportBackup(from))).toEqual({ ok: true })
    expect(await to.prefs()).toMatchObject({ quiet: true, breakUntil: '2026-12-08' })
  })
})

describe('Today', () => {
  const open = async (prefs: Record<string, unknown>) => {
    const repo = createRepo(localRuntime().store)
    for (const t of [job('t1', 'Acme'), job('t2', 'Globex'), job('t3', 'Initech')]) await repo.targets.put(t)
    await repo.setPrefs(prefs)
    render(<TodayScreen repo={repo} today={() => new Date(2026, 11, 1, 9)} />)
    return repo
  }

  it('on a break: one quiet line and "Pick up again", and no nudges', async () => {
    const repo = await open({ breakUntil: 'open' })
    expect(await screen.findByText(BREAK_TODAY_LINE)).toBeTruthy()
    // Briefings are paused too (#538).
    expect(screen.getByText(BREAK_BRIEFINGS)).toBeTruthy()
    expect(screen.queryByText('Acme · Product lead')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: PICK_UP_AGAIN }))
    // With the break off, the jobs return, one thing first on the day the person comes back.
    expect(await screen.findAllByText(/· Product lead/)).toHaveLength(1)
    expect(await repo.prefs()).toMatchObject({ backFrom: '2026-12-01' })
    expect((await repo.prefs()).breakUntil).toBeUndefined()
  })

  it('quieter mode: one thing, and no "Done so far"', async () => {
    await open({ quiet: true })
    await screen.findAllByText(/· Product lead/)
    expect(screen.getAllByText(/· Product lead/)).toHaveLength(1)
    expect(screen.queryByText('Done so far')).toBeNull()
  })

  it('with neither on, every job shows', async () => {
    await open({})
    await screen.findAllByText(/· Product lead/)
    expect(screen.getAllByText(/· Product lead/)).toHaveLength(3)
  })
})

describe('the conversation', () => {
  const twoCards: Message = {
    id: 'm1',
    at: '',
    from: 'coach',
    coach: 'career',
    blocks: [
      {
        kind: 'sentences',
        items: [
          { text: 'SQL comes up in 3 of your 5 jobs.', facts: [] },
          { text: 'Here are two things.', facts: [] }
        ],
        leftOut: [],
        checkedAgainst: []
      },
      { kind: 'card', card: { type: 'direction' } },
      { kind: 'card', card: { type: 'direction' } }
    ]
  }
  // The returner's cards are whole answers: quieter mode never folds them (#464).
  const returnerCards: Message = {
    ...twoCards,
    id: 'm2',
    blocks: [
      { kind: 'card', card: { type: 'routes' } },
      { kind: 'card', card: { type: 'career-break' } }
    ]
  }
  const actions = (quiet: boolean) =>
    ({
      quiet,
      records: [],
      byId: new Map(),
      sources: new Map(),
      where: {},
      breaks: [],
      busy: false
    }) as unknown as MessageActions

  it('quieter mode shows one card per answer, the rest behind More, and no counting sentence', () => {
    const { container } = render(<MessageView msg={twoCards} a={actions(true)} />)
    expect(container.querySelectorAll('.ui-card')).toHaveLength(1)
    expect(screen.queryByText(/3 of your 5 jobs/)).toBeNull()
    expect(screen.queryByText(/I kept this|I left out/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Show the rest/ }))
    expect(container.querySelectorAll('.ui-card')).toHaveLength(2)
    expect(screen.queryByText(MORE_CARDS)).toBeNull()
  })

  it('keeps the routes and career break cards whole in quieter mode (#464)', () => {
    const { container } = render(<MessageView msg={returnerCards} a={actions(true)} />)
    expect(container.querySelectorAll('.ui-card')).toHaveLength(2)
    expect(screen.queryByText(MORE_CARDS)).toBeNull()
  })

  it('without it, every card shows', () => {
    const { container } = render(<MessageView msg={twoCards} a={actions(false)} />)
    expect(container.querySelectorAll('.ui-card')).toHaveLength(2)
  })

  it('a crisis still shows the Wellbeing card, in both modes and on a break', async () => {
    for (const prefs of [{ quiet: true }, { breakUntil: 'open' }]) {
      const rt = fakeRuntime()
      const repo = await seededRepo(rt, {
        records: RESUME_RECORDS,
        conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
      })
      await repo.setPrefs(prefs)
      const store = createChatStore(repo, rt, { id: 'c1', coach: 'career' })
      await store.getState().load()
      await store.getState().send([{ kind: 'words', text: "I don't want to be alive anymore" }])
      const last = store.getState().conv!.messages.at(-1)!
      expect(JSON.stringify(last)).toContain(CRISIS_REPLY)
      render(<MessageView msg={last} a={{ ...actions(true), where: {} } as MessageActions} />)
      expect(screen.getAllByText(/988|Samaritans|emergency/).length).toBeGreaterThan(0)
      cleanup()
    }
  })

  it('a break hides the starter suggestions; quieter mode and a break reach the coach as rules', async () => {
    const rt = fakeRuntime({ chat: [[{ text: 'Rest is fine.' }]] } as never)
    const repo = await seededRepo(rt, {
      records: RESUME_RECORDS,
      conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
    })
    await repo.setPrefs({ quiet: true, breakUntil: 'open' })
    const store = createChatStore(repo, rt, { id: 'c1', coach: 'career', chat: true })
    await store.getState().load()
    expect(store.getState()).toMatchObject({ quiet: true, onBreak: true })
    await store.getState().send([{ kind: 'words', text: 'what should I think about this week' }])
    expect(rt.chatCalls[0].system).toContain('quieter pace')
    expect(rt.chatCalls[0].system).toContain('taking a break')
    // The honesty rules stay.
    expect(rt.chatCalls[0].system).toContain('Honesty:')
  })
})
