// Working status, limits, Do this in Claude chat and the fallback (#517, PRD v2.5 sections 5.1, 5.2 and 5.4): the
// trail while Claude works, Continue at a limit, the copy-a-prompt card, the by-hand fallback's Claude chat step, and
// the reason when Claude goes away mid-conversation.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextStep } from '../../model/types'
import type { ChatStep, ChatTurn } from '../../runtime/local'
import { reasonWords } from '../messages'
import { aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import { openChat } from '../../test/screens/chat'
import { ClaudeChatCard } from './ClaudeChatCard'
import { createChatStore } from './chatStore'
import {
  ASK_IN_CHAT_WHY,
  BY_HAND,
  CAREER_HELLO,
  CONTINUE_WHY,
  COPIED_NOW,
  COPY_PROMPT,
  KEEP_GOING,
  LIMIT_REACHED,
  NEXT_LABEL,
  NOT_COPIED,
  PROMPT_IS_COPIED,
  THE_PROMPT,
  TRY_AGAIN,
  askInChat
} from './copy'
import { drawStep } from './nextSteps'

afterEach(cleanup)

async function storeWith(chat: ChatTurn[]) {
  const rt = fakeRuntime({ chat, ai: { secondOpinion: { verdicts: [] } } } as never)
  const repo = await seededRepo(rt, {
    records: RESUME_RECORDS,
    targets: [TARGET],
    conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
  })
  const store = createChatStore(repo, rt, { id: 'c1', coach: 'career', chat: true })
  await store.getState().load()
  return { store, last: () => store.getState().conv!.messages.at(-1)! }
}
const words = (text: string) => [{ kind: 'words' as const, text }]
const tool = (name: string, input: Record<string, unknown> = {}): ChatStep => ({ toolCall: { name, input } })
const PROMPT = 'Use CareerOS to find senior backend roles posted this week.'

describe('the reasons Claude may not be here', () => {
  it('not_granted and signed-out read in plain words', () => {
    expect(reasonWords('not_granted')).toBe('you haven’t allowed this page to use Claude')
    expect(reasonWords('signed-out')).toBe('you’re not signed in to Claude')
  })

  it('Claude gone mid-conversation: set replies answer, and the note gives the runtime’s reason', async () => {
    const { store, last } = await storeWith([[{ error: 'unavailable', reason: 'no-sample' }]])
    await store.getState().send(words('what now'))
    expect(store.getState()).toMatchObject({ mode: 'guided', modeNotice: true, modeWhy: 'no-sample' })
    expect(JSON.stringify(last())).toContain(BY_HAND)
  })

  it('a permission declined mid-conversation goes to set replies too, with not_granted', async () => {
    const { store } = await storeWith([[{ error: 'declined', reason: 'not_granted' }]])
    await store.getState().send(words('what now'))
    expect(store.getState()).toMatchObject({ mode: 'guided', modeNotice: true, modeWhy: 'not_granted' })
  })
})

describe('the by-hand fallback', () => {
  it('ends with Ask this in Claude chat, carrying the person’s own words as the prompt', async () => {
    const { store, last } = await storeWith([])
    store.setState({ mode: 'guided' })
    await store.getState().send(words('Who is hiring backend engineers in Seattle?'))
    const next = last().blocks.find((b) => b.kind === 'next')
    expect(next).toEqual({
      kind: 'next',
      steps: [
        {
          action: 'askInChat',
          why: { text: ASK_IN_CHAT_WHY, facts: [] },
          prompt: askInChat('Who is hiring backend engineers in Seattle?')
        }
      ]
    })
    expect(last().blocks.some((b) => b.kind === 'replies')).toBe(true)
  })
})

describe('while Claude works and at a limit', () => {
  it('each finished tool joins the trail, which empties when the reply is stored', async () => {
    const { store } = await storeWith([[tool('listFacts')], [{ delayMs: 20 }, { text: 'Here is where you stand. ' }]])
    const trails: string[][] = []
    const off = store.subscribe((s) => trails.push(s.trail))
    await store.getState().send(words('Where do I stand?'))
    off()
    expect(trails).toContainEqual(['Looked at your facts'])
    expect(store.getState().trail).toEqual([])
  })

  it('a reply that reached its limit says so and ends with Continue alone, which sends “Keep going”', async () => {
    const many = Array.from({ length: 13 }, (_, i) => tool('listFacts', { words: `w${i}` }))
    const { store, last } = await storeWith([
      [tool('suggestNext', { steps: [{ action: 'rolesFit', why: 'It helps.' }] }), ...many],
      [{ text: 'Here is what I found so far. ' }]
    ])
    await store.getState().send(words('Compare everything'))
    const blocks = last().blocks
    expect(blocks.slice(-2)).toEqual([
      { kind: 'note', text: LIMIT_REACHED },
      { kind: 'next', steps: [{ action: 'keepGoing', why: { text: CONTINUE_WHY, facts: [] } }] }
    ])
    expect(drawStep({ action: 'keepGoing' }, { targets: new Map(), byId: new Map() })).toEqual({
      label: NEXT_LABEL.keepGoing,
      effect: { do: 'say', words: KEEP_GOING }
    })
  })
})

describe('Do this in Claude chat', () => {
  const look = { targets: new Map(), byId: new Map() }

  it('a Claude chat step is drawn in code’s words and copies its prompt; with no prompt it isn’t drawn', () => {
    expect(drawStep({ action: 'inChat', prompt: PROMPT }, look)).toEqual({
      label: 'Do this in Claude chat',
      effect: { do: 'chat', prompt: PROMPT }
    })
    expect(drawStep({ action: 'askInChat', prompt: PROMPT }, look)?.label).toBe('Ask this in Claude chat')
    expect(drawStep({ action: 'inChat' }, look)).toBeNull()
  })

  it('Claude’s inChat step is stored with its prompt', async () => {
    const { store, last } = await storeWith([
      [
        { text: 'That needs a search I can’t do here. ' },
        tool('suggestNext', { steps: [{ action: 'inChat', why: 'It has web search.', prompt: PROMPT }] })
      ]
    ])
    await store.getState().send(words('Find me new postings'))
    expect(last().blocks.at(-1)).toEqual({
      kind: 'next',
      steps: [{ action: 'inChat', why: { text: 'It has web search.', facts: [] }, prompt: PROMPT }]
    })
  })

  describe('pressing the step', () => {
    beforeEach(() => {
      location.hash = '#/c/conv_n'
    })
    it('locks the steps and adds the card, drawn by code, with the prompt to copy', async () => {
      const steps: NextStep[] = [{ action: 'inChat', prompt: PROMPT }]
      const conv = aConversation({
        id: 'conv_n',
        messages: [
          {
            ...aCoachMessage(['Here.'], 'msg_n'),
            blocks: [...aCoachMessage(['Here.']).blocks, { kind: 'next', steps }]
          }
        ]
      })
      const { repo } = await openChat({ id: 'conv_n', data: { conversations: [conv] } })
      fireEvent.click(screen.getByRole('button', { name: 'Do this in Claude chat' }))
      await waitFor(async () => {
        const saved = await repo.chats.get('conv_n')
        expect(saved?.messages.at(-1)?.blocks).toEqual([
          { kind: 'card', card: { type: 'claude-chat', prompt: PROMPT } }
        ])
      })
      expect(await screen.findByRole('textbox', { name: THE_PROMPT })).toBeTruthy()
    })
  })

  describe('the card', () => {
    afterEach(() => vi.unstubAllGlobals())

    it('copies the prompt as edited, then says Copied and what to do now', async () => {
      const writeText = vi.fn(async () => {})
      vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
      render(<ClaudeChatCard prompt={PROMPT} />)
      expect(screen.getByRole('group', { name: 'Do this in Claude chat' })).toBeTruthy()
      fireEvent.change(screen.getByRole('textbox', { name: THE_PROMPT }), {
        target: { value: `${PROMPT} Remote only.` }
      })
      fireEvent.click(screen.getByRole('button', { name: COPY_PROMPT }))
      expect(await screen.findByText(COPIED_NOW)).toBeTruthy()
      expect(writeText).toHaveBeenCalledWith(`${PROMPT} Remote only.`)
      expect(screen.getByRole('button', { name: PROMPT_IS_COPIED })).toBeTruthy()
    })

    it('where the clipboard is blocked, says to copy it by hand and offers Try again', async () => {
      vi.stubGlobal('navigator', { ...navigator, clipboard: undefined })
      render(<ClaudeChatCard prompt={PROMPT} />)
      fireEvent.click(screen.getByRole('button', { name: COPY_PROMPT }))
      expect(await screen.findByText(NOT_COPIED)).toBeTruthy()
      expect(screen.getByRole('button', { name: TRY_AGAIN })).toBeTruthy()
    })
  })
})
