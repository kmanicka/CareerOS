// Hear replies as they arrive (#345): with "complete", the log says a Claude-written message once, when it ends; with
// "as it arrives", each checked sentence is said once as it appears, and the finished message is not said again.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatTurn } from '../../runtime/local'
import { aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import { CAREER_HELLO, DISTRESS_REPLY, FALLBACK, STOPPED, leftOut } from './copy'

const said = vi.hoisted(() => [] as string[])
vi.mock('../../ui', async (orig) => ({
  ...(await orig<typeof import('../../ui')>()),
  announce: (m: string) => said.push(m)
}))

// Imported after the mock, so the store's announcer is the spy.
const { createChatStore } = await import('./chatStore')
const { ChatScreen } = await import('./ChatScreen')

afterEach(cleanup)
beforeEach(() => {
  said.length = 0
})

const STREAM: ChatTurn = [
  { text: 'You list SQL as a skill [f:rec_skill_sql]. ' },
  { delayMs: 5 },
  { text: 'You led 400 engineers. ' },
  { text: 'You raised trial-to-active conversion from 31% to 37% [f:rec_ach_conv].' }
]
const SHOWN = ['You list SQL as a skill.', 'You raised trial-to-active conversion from 31% to 37%.']

async function storeWith(hear: 'complete' | 'as-it-arrives', chat: ChatTurn[] = [STREAM]) {
  const rt = fakeRuntime({ chat } as never)
  const repo = await seededRepo(rt, {
    records: RESUME_RECORDS,
    conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
  })
  await repo.setPrefs({ hear })
  const store = createChatStore(repo, rt, { id: 'c1', coach: 'career', chat: true })
  await store.getState().load()
  return { rt, repo, store }
}
const times = (text: string) => said.filter((s) => s === text).length

describe('heard complete (the default)', () => {
  it('no sentence is said as it streams; the log says the finished message, once', async () => {
    const { store } = await storeWith('complete')
    await store.getState().send([{ kind: 'words', text: 'what should I lead with' }])
    for (const t of SHOWN) expect(times(t)).toBe(0)
    expect(store.getState().silent).toBeNull()
    // The failed sentence is never said, in any form.
    expect(said.join(' ')).not.toContain('400')
  })
})

describe('heard as it arrives', () => {
  it('each checked sentence is said once as it appears; the left-out line once; the finished message not again', async () => {
    const { store } = await storeWith('as-it-arrives')
    await store.getState().send([{ kind: 'words', text: 'what should I lead with' }])
    for (const t of SHOWN) expect(times(t)).toBe(1)
    expect(said.join(' ')).not.toContain('400')
    expect(times(leftOut(1))).toBe(1)
    const last = store.getState().conv!.messages.at(-1)!
    expect(store.getState().silent).toBe(last.id)
  })

  it('the log is quiet for that message, and speaks again when the person sends the next', async () => {
    ;(globalThis as { __CAREEROS_CHAT__?: boolean }).__CAREEROS_CHAT__ = true
    try {
      const { repo, rt } = await storeWith('as-it-arrives', [
        STREAM,
        [{ text: 'You list SQL as a skill [f:rec_skill_sql].' }]
      ])
      render(<ChatScreen repo={repo} rt={rt} id="c1" />)
      const box = await screen.findByRole('textbox', { name: /message/i })
      const log = screen.getByRole('log')
      fireEvent.change(box, { target: { value: 'what should I lead with' } })
      fireEvent.keyDown(box, { key: 'Enter' })
      // The log is quiet from the moment the reply starts (#449), and stays so once it is stored.
      await waitFor(() => expect(log.textContent).toContain(SHOWN[1]))
      expect(log.getAttribute('aria-live')).toBe('off')
      fireEvent.change(box, { target: { value: 'and after that' } })
      fireEvent.keyDown(box, { key: 'Enter' })
      await waitFor(() => expect(log.textContent).toContain('and after that'))
      await waitFor(() => expect(log.getAttribute('aria-busy')).toBeNull())
    } finally {
      delete (globalThis as { __CAREEROS_CHAT__?: boolean }).__CAREEROS_CHAT__
    }
  })

  it('a distress reply: the fixed acknowledgement said first, then each comfort sentence once, and nothing twice', async () => {
    const { store } = await storeWith('as-it-arrives', [[{ text: 'That sounds exhausting. Rest is fine today.' }]])
    await store.getState().send([{ kind: 'words', text: 'I feel so worn down and hopeless about all of this' }])
    expect(said[0]).toBe(DISTRESS_REPLY)
    expect(times('That sounds exhausting.')).toBe(1)
    expect(times('Rest is fine today.')).toBe(1)
    expect(store.getState().silent).toBe(store.getState().conv!.messages.at(-1)!.id)
  })
})

describe('held for the second opinion (#448)', () => {
  it('a sentence the second opinion takes back is never said; the ones it keeps are said once, in order', async () => {
    const rt = fakeRuntime({
      ai: { secondOpinion: { verdicts: [{ index: 0, verdict: 'says-more' }] } },
      chat: [
        [
          {
            text: 'You list SQL as a skill [f:rec_skill_sql]. You raised trial-to-active conversion from 31% to 37% [f:rec_ach_conv]. Start with the posting. '
          }
        ]
      ]
    } as never)
    const repo = await seededRepo(rt, {
      records: RESUME_RECORDS,
      conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
    })
    await repo.setPrefs({ hear: 'as-it-arrives' })
    const store = createChatStore(repo, rt, { id: 'c1', coach: 'career', chat: true })
    await store.getState().load()
    await store.getState().send([{ kind: 'words', text: 'what should I lead with' }])
    // SHOWN[0] was taken back by the second opinion: never said. SHOWN[1] was kept: said once, then the general line.
    expect(times(SHOWN[0])).toBe(0)
    expect(times(SHOWN[1])).toBe(1)
    expect(said.indexOf(SHOWN[1])).toBeLessThan(said.indexOf('Start with the posting.'))
  })

  it('a reply that falls back says only its fallback, once', async () => {
    const { store } = await storeWith('as-it-arrives', [
      [{ text: 'You led 400 engineers. You ran 90 teams. You know SQL [f:rec_skill_sql].' }]
    ])
    await store.getState().send([{ kind: 'words', text: 'what should I lead with' }])
    expect(said.filter((x) => x.startsWith(FALLBACK))).toHaveLength(1)
    expect(times('You know SQL.')).toBe(0)
  })
})

describe('a distress reply, heard complete (#449)', () => {
  it('the fixed acknowledgement is stored and said before Claude is asked, and the comfort joins the same message', async () => {
    const { store } = await storeWith('complete', [[{ delayMs: 80 }, { text: 'Rest is fine today.' }]])
    const sending = store
      .getState()
      .send([{ kind: 'words', text: 'I feel so worn down and hopeless about all of this' }])
    await new Promise((r) => setTimeout(r, 30))
    const early = store.getState().conv!.messages.at(-1)!
    expect(early.from).toBe('coach')
    expect(JSON.stringify(early)).toContain(DISTRESS_REPLY)
    await sending
    const last = store.getState().conv!.messages.at(-1)!
    expect(last.id).toBe(early.id)
    expect(JSON.stringify(last)).toContain('Rest is fine today.')
  })
})

describe('Stop', () => {
  it('says "Stopped." once, in either mode', async () => {
    for (const hear of ['complete', 'as-it-arrives'] as const) {
      said.length = 0
      const { store } = await storeWith(hear, [
        [{ text: 'You list SQL as a skill [f:rec_skill_sql]. ' }, { delayMs: 200 }]
      ])
      const sending = store.getState().send([{ kind: 'words', text: 'what should I lead with' }])
      await new Promise((r) => setTimeout(r, 20))
      store.getState().stop()
      store.getState().stop()
      await sending
      expect(times(STOPPED)).toBe(1)
    }
  })
})
