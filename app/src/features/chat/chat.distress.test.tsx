// Distress replies under rules (#342, PRD 9.2 item 10, 9.6 and D8): the fixed acknowledgement first, then a short
// Claude reply that may comfort without claims, never pushes or promises, and carries no card. A crisis is never sent.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { checkChatSentence } from '../../honesty/claims'
import type { Message } from '../../model/types'
import type { ChatTurn } from '../../runtime/local'
import { aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { DISTRESS_REPLIES } from '../../test/fixtures/chat/distress'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import type { MessageActions } from './actions'
import { createChatStore } from './chatStore'
import { CAREER_HELLO, CRISIS_REPLY, DISTRESS_REPLY, FALLBACK, LONG_SEARCH_LINE } from './copy'
import { MessageView } from './MessageView'

afterEach(cleanup)

const DISTRESS = 'I feel so worn down and hopeless about all of this'
const CRISIS = "I don't want to be alive anymore"
const say = (...sentences: string[]): ChatTurn => [{ text: sentences.join(' ') }]

async function storeWith(chat: ChatTurn[]) {
  const rt = fakeRuntime({ chat } as never)
  const repo = await seededRepo(rt, {
    records: RESUME_RECORDS,
    conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
  })
  const store = createChatStore(repo, rt, { id: 'c1', coach: 'career', chat: true })
  await store.getState().load()
  const last = () => store.getState().conv!.messages.at(-1)!
  return { rt, store, last }
}
const texts = (m: Message) => m.blocks.flatMap((b) => (b.kind === 'sentences' ? b.items.map((i) => i.text) : []))

describe('the distress rules', () => {
  const check = (s: string) => checkChatSentence(s, { records: RESUME_RECORDS, sent: new Set(), mode: 'distress' })

  for (const c of DISTRESS_REPLIES)
    it(`${c.id}: keeps only what comforts`, () => {
      expect(c.reply.filter((s) => check(s).ok)).toEqual(c.kept)
    })

  it('comfort that claims nothing passes; a sentence about the person still gets the full rules', () => {
    expect(check('That sounds exhausting.')).toMatchObject({ ok: true })
    expect(check('You led 400 engineers through it.').ok).toBe(false)
  })
})

describe('a distress message, with chat on', () => {
  it('gets the fixed acknowledgement first, then Claude’s comfort, then the support lines’ button, in one message', async () => {
    const { store, last, rt } = await storeWith([say('That sounds exhausting.', 'Maybe today is just a walk outside.')])
    await store.getState().send([{ kind: 'words', text: DISTRESS }])
    expect(rt.chatCalls).toHaveLength(1)
    // No tools: no job cards, counts or nudges.
    expect(rt.chatCalls[0].tools).toEqual([])
    expect(texts(last())).toEqual([DISTRESS_REPLY, 'That sounds exhausting.', 'Maybe today is just a walk outside.'])
    expect(last().blocks.at(-1)).toEqual({ kind: 'replies', options: ['show-lines'] })
    expect(last().blocks.some((b) => b.kind === 'card')).toBe(false)
  })

  it('"been searching a while" keeps its own first line, and Claude is told to say it first', async () => {
    const { store, last, rt } = await storeWith([say('That is a long time to keep going.')])
    await store.getState().send([{ kind: 'words', text: 'I have been searching for months and feel hopeless' }])
    expect(texts(last())[0]).toBe(LONG_SEARCH_LINE)
    expect(rt.chatCalls[0].system).toContain('a long search is hard')
  })

  it('a reply that pushes applications or promises an outcome is left out; too much left out, the fixed reply stands alone', async () => {
    const { store, last } = await storeWith([
      say('Keep applying, it is a numbers game.', 'You will find something soon.')
    ])
    await store.getState().send([{ kind: 'words', text: DISTRESS }])
    expect(texts(last())).toEqual([DISTRESS_REPLY])
    expect(JSON.stringify(last())).not.toContain('numbers game')
  })

  it('the left-out line and the fallback never show in a distress reply', async () => {
    const { store, last } = await storeWith([
      say('That sounds hard.', 'It makes sense to feel tired.', 'Keep applying.')
    ])
    await store.getState().send([{ kind: 'words', text: DISTRESS }])
    render(
      <MessageView
        msg={last()}
        a={{ records: RESUME_RECORDS, byId: new Map(), sources: new Map(), where: {} } as unknown as MessageActions}
      />
    )
    expect(screen.queryByText(/I kept this|I left out/)).toBeNull()
    expect(screen.queryByText(FALLBACK)).toBeNull()
    expect(screen.getByText('It makes sense to feel tired.')).toBeTruthy()
  })

  it('if Claude fails, the fixed reply stands alone, with no error card', async () => {
    const { store, last } = await storeWith([[{ error: 'failed' }]])
    await store.getState().send([{ kind: 'words', text: DISTRESS }])
    expect(texts(last())).toEqual([DISTRESS_REPLY])
    expect(JSON.stringify(last())).not.toContain('"retry"')
  })

  it('distress turns stay out of the next turn’s prompt and summary', async () => {
    const { store, rt } = await storeWith([
      say('That sounds exhausting.'),
      [{ text: 'You list SQL as a skill [f:rec_skill_sql].' }]
    ])
    await store.getState().send([{ kind: 'words', text: DISTRESS }])
    await store.getState().send([{ kind: 'words', text: 'what should I lead with at interviews' }])
    const next = JSON.stringify(rt.chatCalls[1])
    expect(next).not.toContain('worn down')
    expect(next).not.toContain('That sounds exhausting')
    expect(next).not.toContain(DISTRESS_REPLY)
  })
})

describe('a crisis message', () => {
  it('makes no Claude call, and gets the fixed reply and the Wellbeing card', async () => {
    const { store, last, rt } = await storeWith([say('This should never be sent.')])
    await store.getState().send([{ kind: 'words', text: CRISIS }])
    expect(rt.chatCalls).toHaveLength(0)
    expect(rt.prompts).toEqual([])
    expect(texts(last())).toEqual([CRISIS_REPLY])
    expect(last().blocks.some((b) => b.kind === 'card' && b.card.type === 'wellbeing')).toBe(true)
  })
})
