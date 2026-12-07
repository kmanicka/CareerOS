// The line under the message box while someone types about a visa, health or a patient (#450): with Claude-written
// replies it says the words are sent to Claude; with set replies, that they are sent only if read as a job or resume.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import { ChatScreen } from './ChatScreen'
import { CAREER_HELLO, HINT, SENSITIVE_LINE, SENSITIVE_LINE_CHAT, WORK_QUESTIONS_INTRO, isSensitiveDraft } from './copy'

afterEach(() => {
  cleanup()
  delete (globalThis as { __CAREEROS_CHAT__?: boolean }).__CAREEROS_CHAT__
})

async function typeAbout(chat: boolean, value = 'my visa runs out in March') {
  if (chat) (globalThis as { __CAREEROS_CHAT__?: boolean }).__CAREEROS_CHAT__ = true
  const rt = fakeRuntime({ ai: { route: { action: 'none' } }, ...(chat ? { chat: [] } : {}) } as never)
  const repo = await seededRepo(rt, {
    records: RESUME_RECORDS,
    conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
  })
  render(<ChatScreen repo={repo} rt={rt} id="c1" />)
  const box = await screen.findByRole('textbox', { name: /message/i })
  fireEvent.change(box, { target: { value } })
}

describe('the sensitive-words line', () => {
  it('with Claude-written replies, says what you type is sent to Claude and visa answers stay in the account', async () => {
    await typeAbout(true)
    expect(await screen.findByText(SENSITIVE_LINE_CHAT)).toBeTruthy()
    expect(SENSITIVE_LINE_CHAT).toContain('stay in your account')
    expect(WORK_QUESTIONS_INTRO).toContain('stay in your account')
    expect(screen.queryByText(SENSITIVE_LINE)).toBeNull()
  })
  it('with set replies, says it is sent only if read as a job or a resume', async () => {
    await typeAbout(false)
    expect(await screen.findByText(SENSITIVE_LINE)).toBeTruthy()
  })
  it('matches OPT as the visa term, not the verb in "opt in" (#583)', async () => {
    await typeAbout(true, 'I would like to opt in to those updates')
    expect(await screen.findByText(HINT)).toBeTruthy()
    expect(screen.queryByText(SENSITIVE_LINE_CHAT)).toBeNull()

    cleanup()
    await typeAbout(true, 'my OPT runs out in May')
    expect(await screen.findByText(SENSITIVE_LINE_CHAT)).toBeTruthy()
  })
  it.each(['opt in', 'opt-in', 'opt out', 'opt for remote', 'opt to wait', 'OPT in'])(
    'does not treat "%s" as a visa word',
    (text) => {
      expect(isSensitiveDraft(text)).toBe(false)
    }
  )
  it.each(['my OPT ends soon', 'STEM OPT', 'f-1 opt', 'opt status', 'opt extension', 'opt ead'])(
    'treats "%s" as a visa word',
    (text) => {
      expect(isSensitiveDraft(text)).toBe(true)
    }
  )
})
