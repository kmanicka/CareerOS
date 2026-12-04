// Bridge wording from Claude (#336): the coach offers a Bridge card through proposeBridge, which carries only
// suggestions that passed the Bridge check. Nothing is saved until "Save as my words", through the 2.0a path.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AiError } from '../../ai/errors'
import type { Block, Message } from '../../model/types'
import { aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import type { MessageActions } from './actions'
import { createChatStore } from './chatStore'
import { IN_YOUR_WORDS, SUGGESTED_TAG } from './copy'
import { MessageView } from './MessageView'

afterEach(cleanup)

const FACT = 'rec_ach_conv'
const GOOD = 'Raised trial-to-active conversion from 31% to 37% across 14 experiments'
const INFLATED = 'Led 14 experiments that raised conversion from 31% to 37%'
const INVENTED = 'Raised conversion from 31% to 52% across 14 experiments'

async function bridgeTurn(suggest: unknown) {
  const rt = fakeRuntime({
    ai: { suggestBridge: suggest },
    chat: [
      [{ toolCall: { name: 'proposeBridge', input: { recordId: FACT } } }],
      [{ text: 'Here is a card to put that in product words.' }]
    ]
  } as never)
  const conv = aConversation({
    id: 'c1',
    title: 'Acme',
    topic: { kind: 'job', targetId: TARGET.id },
    messages: [aCoachMessage(['Hello.'], 'h')]
  })
  const repo = await seededRepo(rt, { records: RESUME_RECORDS, targets: [TARGET], conversations: [conv] })
  const store = createChatStore(repo, rt, { id: 'c1', coach: 'career', chat: true })
  await store.getState().load()
  await store.getState().send([{ kind: 'words', text: 'how would I say the onboarding work for an ops role' }])
  const last = store.getState().conv!.messages.at(-1)!
  const card = last.blocks.find((b): b is Block & { kind: 'card' } => b.kind === 'card')
  return { rt, repo, store, last, card }
}

describe('Bridge suggestions from Claude', () => {
  it('only checked wordings reach the card; an inflated verb or invented figure is dropped', async () => {
    const { card, rt } = await bridgeTurn({ wordings: [INFLATED, GOOD, INVENTED] })
    expect(card?.card).toEqual({ type: 'bridge', recordId: FACT, suggested: [GOOD] })
    // The fact is sent fenced; nothing private comes with it.
    expect(rt.asked.suggestBridge[0]).toContain('<<<')
  })

  it('shows them as "Suggested"; picking one fills the box and saves nothing', async () => {
    const { last, repo } = await bridgeTurn({ wordings: [GOOD] })
    const before = (await repo.records.all()).length
    let saved = 0
    render(
      <MessageView
        msg={last as Message}
        a={
          {
            records: RESUME_RECORDS,
            byId: new Map(RESUME_RECORDS.map((r) => [r.id, r])),
            sources: new Map(),
            busy: false,
            onSaveBridge: async () => {
              saved++
              return null
            },
            onDismissBridge: () => {}
          } as unknown as MessageActions
        }
      />
    )
    expect(screen.getByText(SUGGESTED_TAG)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: `Use this wording: ${GOOD}` }))
    expect((screen.getByLabelText(IN_YOUR_WORDS) as HTMLTextAreaElement).value).toBe(GOOD)
    expect(saved).toBe(0)
    expect((await repo.records.all()).length).toBe(before)
  })

  it('"Save as my words" saves the same "your words" record the 2.0a path saves', async () => {
    const { last, store, repo } = await bridgeTurn({ wordings: [GOOD] })
    expect(await store.getState().saveBridge(last.id, GOOD)).toBeNull()
    const mine = (await repo.records.all()).find((r) => r.kind === 'achievement' && r.bridgeOf === FACT)
    expect(mine).toMatchObject({ kind: 'achievement', text: GOOD, prov: { review: 'confirmed' } })
  })

  it('with Claude unavailable for suggestions, the card works as in 2.0a', async () => {
    const { card } = await bridgeTurn(new AiError('unavailable'))
    expect(card?.card).toEqual({ type: 'bridge', recordId: FACT })
  })
})
