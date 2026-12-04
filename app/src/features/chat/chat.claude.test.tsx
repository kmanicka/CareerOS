// The Claude path (#335): a free question the guided engine and the router can't place gets a Claude-written reply,
// checked sentence by sentence, with no real Claude call (the local runtime plays scripted turns).
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { ChatTurn } from '../../runtime/local'
import type { Block, Message } from '../../model/types'
import { aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { JORDAN_CHAT } from '../../test/fixtures/chat/jordan'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import type { MessageActions } from './actions'
import { createChatStore } from './chatStore'
import { BY_CLAUDE, CAREER_HELLO, BY_HAND, RATE_LIMITED, RETRY_WORDS, RULE_WORDS, TRY_AGAIN } from './copy'
import { MessageView } from './MessageView'

afterEach(cleanup)

const QUESTION = 'what should I lead with when I talk about pricing'

async function storeWith(chat: ChatTurn[] | null, opts: { flag?: boolean; route?: unknown } = {}) {
  const rt = fakeRuntime({ ai: { route: opts.route ?? { action: 'none' } }, ...(chat ? { chat } : {}) } as never)
  const repo = await seededRepo(rt, {
    records: RESUME_RECORDS,
    conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
  })
  const store = createChatStore(repo, rt, { id: 'c1', coach: 'career', chat: opts.flag ?? true })
  await store.getState().load()
  const last = () => store.getState().conv!.messages.at(-1)!
  const sentences = () => last().blocks.find((b): b is Block & { kind: 'sentences' } => b.kind === 'sentences')
  return { rt, repo, store, last, sentences }
}

const ask = (store: Awaited<ReturnType<typeof storeWith>>['store'], text = QUESTION) =>
  store.getState().send([{ kind: 'words', text }])

describe('a free question, with chat on', () => {
  it('gets a Claude-written reply, its sentences checked and marked as Claude’s', async () => {
    const { rt, store, sentences } = await storeWith(JORDAN_CHAT.cited)
    expect(await ask(store)).toBe(true)
    expect(rt.chatCalls).toHaveLength(1)
    const s = sentences()!
    expect(s.by).toBe('claude')
    expect(s.items.map((i) => i.text)).toEqual([
      'You led the migration to usage-based pricing.',
      'It added $2.4M ARR in two quarters with under 1% churn.',
      'You shipped self-serve dashboards and cut analyst ticket volume by 40%.',
      'You list SQL as a skill.'
    ])
    expect(s.items[0].facts).toEqual(['rec_ach_pricing'])
    expect(JSON.stringify(store.getState().conv)).not.toContain(BY_HAND)
    // The coach is sent the Career coach definition and the person's question.
    expect(rt.chatCalls[0].system).toContain('You are the Career coach.')
    expect(JSON.stringify(rt.chatCalls[0].messages)).toContain(QUESTION)
  })

  it('a failing sentence never reaches the store: only its rule does', async () => {
    const { store, sentences } = await storeWith(JORDAN_CHAT.inflated)
    await ask(store)
    const s = sentences()!
    expect(s.items.map((i) => i.text)).not.toContain('You led the self-serve onboarding redesign.')
    expect(s.leftOut).toHaveLength(1)
    expect(JSON.stringify(store.getState().conv)).not.toContain('self-serve onboarding redesign')
  })

  it('a sentence that calls a fact confirmed, verified or checked is left out', async () => {
    const { store, sentences } = await storeWith([
      [
        { text: 'You list SQL as a skill [f:rec_skill_sql]. ' },
        { text: 'Your pricing work is verified [f:rec_ach_pricing].' }
      ]
    ])
    await ask(store)
    const s = sentences()!
    expect(s.items.map((i) => i.text)).toEqual(['You list SQL as a skill.'])
    expect(s.leftOut).toEqual([{ rule: 'claims-confirmed' }])
  })

  it('a link the person never typed or pasted is dropped; one they typed stays', async () => {
    const { store, sentences } = await storeWith([
      [{ text: 'Read https://example.com/guide before you apply. ' }, { text: 'Then look at https://jobs.acme.test.' }]
    ])
    await ask(store, 'I found https://jobs.acme.test, what next')
    const s = sentences()!
    expect(s.items.map((i) => i.text)).toEqual(['Then look at https://jobs.acme.test.'])
    expect(s.leftOut).toEqual([{ rule: 'link' }])
  })

  it('an error is a card in place, and Try again answers the same message', async () => {
    const { store, last, rt } = await storeWith([[{ error: 'failed' }], ...JORDAN_CHAT.cited])
    await ask(store)
    expect(last().blocks).toEqual([{ kind: 'card', card: { type: 'retry', code: 'failed' } }])
    await store.getState().retry(last().id)
    expect(rt.chatCalls).toHaveLength(2)
    const msgs = store.getState().conv!.messages
    expect(msgs.filter((m) => m.from === 'person')).toHaveLength(1)
    expect(JSON.stringify(msgs)).not.toContain('"retry"')
    expect(JSON.stringify(last())).toContain('usage-based pricing')
  })

  it('a rate limit takes the message back out, so it stays in the box', async () => {
    const { store } = await storeWith(JORDAN_CHAT.rateLimited)
    expect(await ask(store)).toBe(false)
    expect(store.getState().notice).toBe(RATE_LIMITED)
    expect(JSON.stringify(store.getState().conv)).not.toContain(QUESTION)
  })

  it('a cut-off answer becomes the narrower-question fallback', async () => {
    const { store, last } = await storeWith(JORDAN_CHAT.truncated)
    await ask(store)
    expect(last().blocks.some((b) => b.kind === 'replies')).toBe(true)
  })

  it('Stop keeps what was shown and adds no error card', async () => {
    const { store } = await storeWith([[{ text: 'You list SQL as a skill [f:rec_skill_sql]. ' }, { delayMs: 200 }]])
    const sent = ask(store)
    await new Promise((r) => setTimeout(r, 20))
    expect(store.getState().stoppable).toBe(true)
    store.getState().stop()
    await sent
    expect(JSON.stringify(store.getState().conv)).not.toContain('"retry"')
  })

  it('a card comes only from a tool result, drawn by code', async () => {
    const { store, last } = await storeWith([
      [{ text: 'Here is a card to note a break. ' }, { toolCall: { name: 'privacyFacts', input: {} } }],
      [{ text: 'A break is yours to describe.' }]
    ])
    await ask(store)
    // privacyFacts reads; it returns no card, so none is drawn, whatever the text says.
    expect(last().blocks.some((b) => b.kind === 'card')).toBe(false)
  })
})

describe('with the flag off, or no chat here', () => {
  it('the guided engine answers, and Claude is never called', async () => {
    const { rt, store, last } = await storeWith(JORDAN_CHAT.cited, { flag: false })
    await ask(store)
    expect(rt.chatCalls).toHaveLength(0)
    expect(JSON.stringify(last())).toContain(BY_HAND)
  })

  it('no chat on this surface: guided', async () => {
    const { rt, store, last } = await storeWith(null)
    await ask(store)
    expect(rt.chatCalls).toHaveLength(0)
    expect(JSON.stringify(last())).toContain(BY_HAND)
  })
})

describe('how a Claude-written message is drawn', () => {
  const actions = (over: Partial<MessageActions> = {}) =>
    ({
      records: RESUME_RECORDS,
      byId: new Map(RESUME_RECORDS.map((r) => [r.id, r])),
      sources: new Map(),
      onRetry: () => {},
      ...over
    }) as unknown as MessageActions
  const msg = (blocks: Block[]): Message => ({ id: 'm1', at: '', from: 'coach', coach: 'career', blocks })

  it('says Claude wrote it, and the left-out line names the rule, never the sentence', () => {
    render(
      <MessageView
        msg={msg([
          {
            kind: 'sentences',
            items: [{ text: 'You list SQL as a skill.', facts: ['rec_skill_sql'] }],
            leftOut: [{ rule: 'claims-confirmed' }],
            checkedAgainst: ['rec_skill_sql'],
            by: 'claude'
          }
        ])}
        a={actions()}
      />
    )
    expect(screen.getByText(BY_CLAUDE)).toBeTruthy()
    expect(screen.getByText(RULE_WORDS['claims-confirmed'])).toBeTruthy()
  })

  it('a fact rejected since moves its sentence into the left-out line', () => {
    const records = RESUME_RECORDS.map((r) =>
      r.id === 'rec_skill_sql' ? { ...r, prov: { ...r.prov, review: 'rejected' as const } } : r
    )
    render(
      <MessageView
        msg={msg([
          {
            kind: 'sentences',
            items: [{ text: 'You list SQL as a skill.', facts: ['rec_skill_sql'] }],
            leftOut: [],
            checkedAgainst: ['rec_skill_sql'],
            by: 'claude'
          }
        ])}
        a={actions({ records, byId: new Map(records.map((r) => [r.id, r])) })}
      />
    )
    expect(screen.queryByText(/You list SQL/)).toBeNull()
    expect(screen.getByText(RULE_WORDS['rejected-record'])).toBeTruthy()
  })

  it('bold and list items are text, and markup shows as the characters it is', () => {
    const { container } = render(
      <MessageView
        msg={msg([
          {
            kind: 'sentences',
            items: [
              { text: 'Lead with **pricing**.', facts: [] },
              { text: '- Keep it <b>short</b>.', facts: [] }
            ],
            leftOut: [],
            checkedAgainst: [],
            by: 'claude'
          }
        ])}
        a={actions()}
      />
    )
    expect(container.querySelector('strong')?.textContent).toBe('pricing')
    expect(container.querySelector('b')).toBeNull()
    expect(container.querySelector('.chat-li')?.textContent).toBe('Keep it <b>short</b>.')
  })

  it('an error card offers Try again', () => {
    render(<MessageView msg={msg([{ kind: 'card', card: { type: 'retry', code: 'unavailable' } }])} a={actions()} />)
    expect(screen.getByText(RETRY_WORDS.unavailable)).toBeTruthy()
    expect(screen.getByRole('button', { name: TRY_AGAIN })).toBeTruthy()
  })
})
