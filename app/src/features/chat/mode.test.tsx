// Chat or set replies, and why (#334, #512): chosen at load from the flag and what the runtime reports.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { localRuntime } from '../../runtime/local'
import type { Runtime } from '../../runtime/types'
import { aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { ChatScreen } from './ChatScreen'
import { AiError } from '../../runtime/types'
import { CAREER_HELLO, GUIDED_NOTE, SEE_DIAGNOSTICS, guidedWhy } from './copy'
import { coachMode, coachState } from './mode'

afterEach(() => {
  cleanup()
  delete (globalThis as { __CAREEROS_CHAT__?: boolean }).__CAREEROS_CHAT__
})

/** A runtime whose Claude answers as given. */
const withAi = (ai: Partial<Runtime['ai']>): Runtime => {
  const rt = localRuntime()
  return { ...rt, ai: { ...rt.ai, ...ai } }
}

describe('coachState', () => {
  it('flag off: set replies, because chat is off in this build', async () => {
    expect(await coachState(localRuntime({ chat: [] }), false)).toEqual({ mode: 'guided', why: 'chat-off' })
  })
  it('flag on and chat here: Claude-written replies, with no reason', async () => {
    expect(await coachState(localRuntime({ chat: [] }), true)).toEqual({ mode: 'chat' })
    expect(await coachMode(localRuntime({ chat: [] }), true)).toBe('chat')
  })
  it('flag on, sample here but no chat: no-chat', async () => {
    expect(await coachState(localRuntime(), true)).toEqual({ mode: 'guided', why: 'no-chat' })
  })
  it('flag on, no sample at all: no-sample', async () => {
    const rt = withAi({ available: async () => false, chatAvailable: async () => false })
    expect(await coachState(rt, true)).toEqual({ mode: 'guided', why: 'no-sample' })
  })
  it('a runtime that throws while asked: set replies, no-chat', async () => {
    const rt = withAi({
      chatAvailable: async () => {
        throw new Error('boom')
      }
    })
    expect(await coachState(rt, true)).toEqual({ mode: 'guided', why: 'no-chat' })
  })
  it('a runtime that gives its reason: that reason, such as not_granted or signed-out (#517)', async () => {
    for (const why of ['not_granted', 'signed-out'] as const) {
      const rt = withAi({
        chatAvailable: async () => {
          throw new AiError('unavailable', undefined, why)
        }
      })
      expect(await coachState(rt, true)).toEqual({ mode: 'guided', why })
    }
  })
})

describe('the set-replies notice', () => {
  it('says why, in the diagnostics’ words', async () => {
    ;(globalThis as { __CAREEROS_CHAT__?: boolean }).__CAREEROS_CHAT__ = true
    const rt = fakeRuntime()
    const repo = await seededRepo(rt, {
      conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
    })
    render(<ChatScreen repo={repo} rt={rt} id="c1" />)
    // The note opens the log: what is off, why, and a link to Diagnostics (#517).
    const note = await screen.findByRole('note')
    expect(note.textContent).toBe(`${GUIDED_NOTE} ${guidedWhy('no-chat')} ${SEE_DIAGNOSTICS}`)
    expect(note.textContent).toContain('Why: Claude here cannot write coach replies.')
    expect(screen.getByRole('link', { name: SEE_DIAGNOSTICS }).getAttribute('href')).toBe('#/settings?diagnostics')
    expect(screen.getByRole('log').firstElementChild?.querySelector('[role="note"]')).toBe(note)
  })
})
