// Next steps (#516): Claude's suggestNext steps, stored after the turn, drawn by code in its own words, locked once
// picked, and run by code.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ChatTurn } from '../../runtime/local'
import type { Block, Message, NextStep } from '../../model/types'
import { aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import { openChat } from '../../test/screens/chat'
import type { MessageActions } from './actions'
import { createChatStore } from './chatStore'
import { CAREER_HELLO, NEXT_LABEL, NEXT_PICKED, NEXT_TITLE, REPLY_WORDS } from './copy'
import { MessageView } from './MessageView'
import { drawStep } from './nextSteps'

afterEach(cleanup)
beforeEach(() => {
  location.hash = '#/c/conv_n'
})

const ACH = 'rec_ach_pricing'
const look = { targets: new Map([[TARGET.id, TARGET]]), byId: new Map(RESUME_RECORDS.map((r) => [r.id, r])) }

describe('what each step says and does', () => {
  it('a job’s step is named from the saved job, never by Claude', () => {
    expect(drawStep({ action: 'readFit', target: TARGET.id }, look)).toEqual({
      label: 'Read your fit for the Senior Product Manager, Payments job at Acme',
      effect: { do: 'read-fit', targetId: TARGET.id }
    })
    expect(drawStep({ action: 'draftFollowUp', target: TARGET.id }, look)).toEqual({
      label: 'Draft a follow-up to Acme',
      effect: { do: 'say', words: 'Draft a follow-up about the Senior Product Manager, Payments job at Acme.' }
    })
  })

  it('a step whose record is gone or rejected since isn’t drawn', () => {
    expect(drawStep({ action: 'openJob', target: 'tgt_gone' }, look)).toBeNull()
    expect(drawStep({ action: 'confirmFact', target: 'rec_rejected' }, look)).toBeNull()
    expect(drawStep({ action: 'confirmFact', target: ACH }, look)?.effect).toEqual({ do: 'fact', id: ACH })
  })

  it('a step with no record asks what a quick reply would, or takes a break', () => {
    expect(drawStep({ action: 'rolesFit' }, look)?.effect).toEqual({ do: 'ask', reply: 'roles-fit' })
    expect(drawStep({ action: 'takeBreak' }, look)?.effect).toEqual({ do: 'break' })
  })
})

describe('a Claude turn that ends with next steps', () => {
  async function storeWith(chat: ChatTurn[]) {
    const rt = fakeRuntime({ chat } as never)
    const repo = await seededRepo(rt, {
      records: RESUME_RECORDS,
      targets: [TARGET],
      conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
    })
    const store = createChatStore(repo, rt, { id: 'c1', coach: 'career', chat: true })
    await store.getState().load()
    return { store, last: () => store.getState().conv!.messages.at(-1)! }
  }
  const suggest = (steps: Record<string, unknown>[]) => ({ toolCall: { name: 'suggestNext', input: { steps } } })

  it('stores the kept steps last, after the sentences, with only their kind, record and checked why', async () => {
    const { store, last } = await storeWith([
      [
        { text: 'Start with your direction. ' },
        suggest([
          { action: 'rolesFit', why: 'It helps to know what you want next.' },
          { action: 'openJob', target: 'tgt_made_up', why: 'It fits.' },
          { action: 'readFit', target: TARGET.id, why: 'You saved it.' }
        ])
      ]
    ])
    await store.getState().send([{ kind: 'words', text: 'Where do I start?' }])
    const blocks = last().blocks
    expect(blocks.map((b) => b.kind)).toEqual(['sentences', 'next'])
    expect(blocks.at(-1)).toEqual({
      kind: 'next',
      steps: [
        { action: 'rolesFit', why: { text: 'It helps to know what you want next.', facts: [] } },
        { action: 'readFit', target: TARGET.id, why: { text: 'You saved it.', facts: [] } }
      ]
    })
  })

  it('a reply that fell back to the narrower questions has no next steps', async () => {
    const { store, last } = await storeWith([
      [
        { text: 'You led 400 engineers. You ran a $90M budget. ' },
        suggest([{ action: 'rolesFit', why: 'Aim higher.' }])
      ]
    ])
    await store.getState().send([{ kind: 'words', text: 'How senior am I?' }])
    expect(last().blocks.some((b) => b.kind === 'next')).toBe(false)
    expect(last().blocks.some((b) => b.kind === 'replies')).toBe(true)
  })

  it('a pick locks the list once and gives the step back; another pick does nothing', async () => {
    const { store, last } = await storeWith([
      [
        { text: 'Here is a start. ' },
        suggest([
          { action: 'rolesFit', why: 'It helps.' },
          { action: 'shortlist', why: 'Focus.' }
        ])
      ]
    ])
    await store.getState().send([{ kind: 'words', text: 'Help' }])
    const id = last().id
    expect(await store.getState().pickNext(id, 1)).toEqual({ action: 'shortlist', why: { text: 'Focus.', facts: [] } })
    expect(last().blocks.find((b) => b.kind === 'next')).toMatchObject({ picked: 1 })
    expect(await store.getState().pickNext(id, 0)).toBeNull()
  })
})

describe('how next steps are drawn', () => {
  const actions = (over: Partial<MessageActions> = {}) =>
    ({
      records: RESUME_RECORDS,
      byId: look.byId,
      targets: look.targets,
      sources: new Map(),
      lastMessage: 'm1',
      onNext: () => {},
      onFact: () => {},
      ...over
    }) as unknown as MessageActions
  const msg = (steps: NextStep[], picked?: number): Message => ({
    id: 'm1',
    at: '',
    from: 'coach',
    coach: 'career',
    blocks: [{ kind: 'next', steps, ...(picked === undefined ? {} : { picked }) } as Block]
  })
  const steps: NextStep[] = [
    { action: 'confirmFact', target: ACH, why: { text: 'Your resume will lean on it.', facts: [ACH] } },
    { action: 'openJob', target: 'tgt_gone', why: { text: 'It fits.', facts: [] } },
    { action: 'rolesFit' }
  ]

  it('shows code’s words, the first filled, each why beside its button with its fact tag, and no step for a missing job', () => {
    render(<MessageView msg={msg(steps)} a={actions()} />)
    const list = screen.getByRole('region', { name: NEXT_TITLE })
    const buttons = within(list).getAllByRole('button', { name: /^(Confirm|See|Open)/ })
    expect(buttons.map((b) => b.textContent)).toEqual([
      'Confirm Led the migration to usage-based pricing: added $2.4M ARR i…',
      NEXT_LABEL.rolesFit
    ])
    expect(buttons[0].className).toContain('primary')
    expect(buttons[0].getAttribute('aria-describedby')).toBeTruthy()
    expect(within(list).getByText(/Your resume will lean on it\./)).toBeTruthy()
    expect(within(list).queryByText('It fits.')).toBeNull()
  })

  it('after a pick the steps lock: still readable, the chosen one marked in words', () => {
    let pressed = 0
    render(<MessageView msg={msg(steps, 2)} a={actions({ onNext: () => pressed++ })} />)
    const chosen = screen.getByRole('button', { name: NEXT_LABEL.rolesFit })
    expect(chosen.getAttribute('aria-pressed')).toBe('true')
    expect(chosen.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText(NEXT_PICKED)).toBeTruthy()
    fireEvent.click(chosen)
    expect(pressed).toBe(0)
  })

  it('steps in an older message can’t be picked; quieter mode shows only the first', () => {
    const { unmount } = render(<MessageView msg={msg(steps)} a={actions({ lastMessage: 'm2' })} />)
    expect(screen.getByRole('button', { name: NEXT_LABEL.rolesFit }).getAttribute('aria-disabled')).toBe('true')
    unmount()
    render(<MessageView msg={msg(steps)} a={actions({ quiet: true })} />)
    expect(screen.queryByRole('button', { name: NEXT_LABEL.rolesFit })).toBeNull()
  })
})

describe('pressing a step on the screen', () => {
  const conv = (steps: NextStep[]) =>
    aConversation({
      id: 'conv_n',
      messages: [
        {
          ...aCoachMessage(['Here is a start.'], 'msg_n'),
          blocks: [...aCoachMessage(['Here is a start.']).blocks, { kind: 'next', steps }]
        }
      ]
    })
  const data = (steps: NextStep[]) => ({ records: RESUME_RECORDS, targets: [TARGET], conversations: [conv(steps)] })

  it('a step with no record sends its quick reply, and the list locks', async () => {
    const { repo } = await openChat({ id: 'conv_n', data: data([{ action: 'rolesFit' }, { action: 'shortlist' }]) })
    fireEvent.click(screen.getByRole('button', { name: NEXT_LABEL.rolesFit }))
    await waitFor(async () => {
      const saved = await repo.chats.get('conv_n')
      expect(saved?.messages.some((m) => JSON.stringify(m).includes(REPLY_WORDS['roles-fit']))).toBe(true)
    })
    const saved = await repo.chats.get('conv_n')
    expect(saved?.messages[0].blocks.at(-1)).toMatchObject({ kind: 'next', picked: 0 })
  })

  it('opening a fact or a job opens it beside the conversation', async () => {
    const { opened } = await openChat({ id: 'conv_n', data: data([{ action: 'confirmFact', target: ACH }]) })
    fireEvent.click(screen.getByRole('button', { name: /^Confirm Led the migration/ }))
    await waitFor(() => expect(opened).toContainEqual({ kind: 'fact', id: ACH }))
    cleanup()
    const job = await openChat({ id: 'conv_n', data: data([{ action: 'openJob', target: TARGET.id }]) })
    fireEvent.click(screen.getByRole('button', { name: 'Open the Senior Product Manager, Payments job at Acme' }))
    await waitFor(() =>
      expect(job.opened).toContainEqual(
        expect.objectContaining({ kind: 'panel', title: 'Acme · Senior Product Manager, Payments' })
      )
    )
  })

  it('a job step done in the conversation is sent as the person’s words, made by code', async () => {
    const { repo } = await openChat({ id: 'conv_n', data: data([{ action: 'prepInterview', target: TARGET.id }]) })
    fireEvent.click(screen.getByRole('button', { name: 'Prepare for the Acme interview' }))
    await waitFor(async () => {
      const saved = await repo.chats.get('conv_n')
      expect(saved?.messages[1]).toMatchObject({
        from: 'person',
        blocks: [
          {
            kind: 'words',
            text: 'Help me prepare for the interview for the Senior Product Manager, Payments job at Acme.'
          }
        ]
      })
    })
  })
})
