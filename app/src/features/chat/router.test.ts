// The quick-tier router (#333): free text the guided engine can't understand, mapped to an action it can.
import { describe, expect, it } from 'vitest'
import type { Message } from '../../model/types'
import { aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { AiError } from '../../ai/errors'
import { createChatStore } from './chatStore'
import { CAREER_HELLO, BY_HAND, PASTE_A_JOB, ROUTE_OFFER } from './copy'
import { guidedEngine } from './engine'
import { notUnderstood, routed } from './router'

const ctx = { coach: 'career' as const, records: [], conv: aConversation({ id: 'c1' }) }
const typed = (text: string): Message => ({ id: 'm', at: '', from: 'person', blocks: [{ kind: 'words', text }] })
const texts = (blocks: unknown) => JSON.stringify(blocks)

async function storeWith(route: unknown, chat = true, chatTurns: unknown[] | null = []) {
  // A runtime with chat turns reports chat available; one without them is a surface with no chat (#334).
  const rt = fakeRuntime({ ai: { route }, ...(chatTurns ? { chat: chatTurns } : {}) } as never)
  const repo = await seededRepo(rt, {
    conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
  })
  const store = createChatStore(repo, rt, { id: 'c1', coach: 'career', chat })
  await store.getState().load()
  return { rt, store, said: () => texts(store.getState().conv?.messages.at(-1)?.blocks) }
}

describe('the router, with a scripted answer', () => {
  it('"can you read this job for me" gives the "Look at a job" step, in the engine’s own words', async () => {
    const rt = fakeRuntime({ ai: { route: { action: 'look-at-job' } } })
    const fixed = guidedEngine.answer(typed('can you read this job for me'), ctx)
    expect(notUnderstood(fixed)).toBe(true)
    const { turn } = await routed(rt, typed('can you read this job for me'), fixed, ctx)
    expect(turn).toEqual(guidedEngine.pick('look-at-job', undefined, ctx))
    expect(texts(turn)).toContain(PASTE_A_JOB)
    // Only the person's words and the offered actions are in the prompt.
    expect(rt.asked.route[0]).toContain('can you read this job for me')
    expect(rt.asked.route[0]).toContain('look-at-job: Look at a job')
  })

  it('an action not in the offered list is treated as none: the fixed reply', async () => {
    const rt = fakeRuntime({ ai: { route: { action: 'delete-everything' } } })
    const fixed = guidedEngine.answer(typed('wipe it all'), ctx)
    expect((await routed(rt, typed('wipe it all'), fixed, ctx)).turn).toBe(fixed)
  })

  it('an action that reads or calls Claude is offered as its button, not run', async () => {
    const rt = fakeRuntime({ ai: { route: { action: 'add-resume' } } })
    const { turn } = await routed(rt, typed('here is my cv'), guidedEngine.answer(typed('here is my cv'), ctx), ctx)
    expect(turn).toMatchObject({
      kind: 'say',
      blocks: [{ items: [{ text: ROUTE_OFFER }] }, { kind: 'replies', options: ['add-resume'] }]
    })
  })

  it('an error gives the fixed reply', async () => {
    const rt = fakeRuntime()
    const fixed = guidedEngine.answer(typed('what now'), ctx)
    expect(await routed(rt, typed('what now'), fixed, ctx)).toEqual({ turn: fixed, unavailable: true })
  })
})

describe('guided where chat can’t run (#334)', () => {
  it('flag on with no chat here: the guided engine, and the notice', async () => {
    const { rt, store, said } = await storeWith({ action: 'look-at-job' }, true, null)
    expect(store.getState()).toMatchObject({ mode: 'guided', modeNotice: true, modeWhy: 'no-chat' })
    await store.getState().send([{ kind: 'words', text: 'can you read this job for me' }])
    expect(rt.asked.route).toHaveLength(0)
    expect(said()).toContain(BY_HAND)
  })

  it('flag on with chat here: the chat engine, and no notice', async () => {
    const { store } = await storeWith({ action: 'look-at-job' })
    expect(store.getState()).toMatchObject({ mode: 'chat', modeNotice: false })
  })

  it('unavailable mid-turn: the guided answer, the message kept, and the notice', async () => {
    const { store, said } = await storeWith(new AiError('unavailable'))
    await store.getState().send([{ kind: 'words', text: 'can you read this job for me' }])
    const msgs = store.getState().conv!.messages
    expect(JSON.stringify(msgs.at(-2))).toContain('can you read this job for me')
    expect(said()).toContain(BY_HAND)
    expect(store.getState()).toMatchObject({ mode: 'guided', modeNotice: true })
  })

  it('with the flag off: guided, and no notice', async () => {
    const { store } = await storeWith({ action: 'look-at-job' }, false)
    expect(store.getState()).toMatchObject({ mode: 'guided', modeNotice: false })
  })
})

describe('the router in a conversation', () => {
  it('routes free text the engine can’t understand, with the flag on', async () => {
    const { rt, store, said } = await storeWith({ action: 'look-at-job' })
    await store.getState().send([{ kind: 'words', text: 'can you read this job for me' }])
    expect(rt.asked.route).toHaveLength(1)
    expect(said()).toContain(PASTE_A_JOB)
  })

  it('a crisis message makes no call', async () => {
    const { rt, store } = await storeWith({ action: 'look-at-job' })
    await store.getState().send([{ kind: 'words', text: "I don't want to be alive anymore" }])
    expect(rt.asked.route).toHaveLength(0)
  })

  it('a pasted posting is not sent to the router', async () => {
    const { rt, store } = await storeWith({ action: 'look-at-job' })
    await store.getState().send([{ kind: 'pasted', as: 'text', text: 'Senior PM at Acme. Requirements: 5 years.' }])
    expect(rt.asked.route).toHaveLength(0)
  })

  it('with the flag off, behaviour is exactly as today', async () => {
    const { rt, store, said } = await storeWith({ action: 'look-at-job' }, false)
    await store.getState().send([{ kind: 'words', text: 'can you read this job for me' }])
    expect(rt.asked.route).toHaveLength(0)
    expect(said()).toContain(BY_HAND)
  })
})
