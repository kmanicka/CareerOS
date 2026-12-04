// The line under the message box while someone types about a visa, health or a patient (#450): with Claude-written
// replies it says the words are sent to Claude; with set replies, that they are sent only if read as a job or resume.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import { ChatScreen } from './ChatScreen'
import { CAREER_HELLO, SENSITIVE_LINE, SENSITIVE_LINE_CHAT } from './copy'

afterEach(() => {
  cleanup()
  delete (globalThis as { __CAREEROS_CHAT__?: boolean }).__CAREEROS_CHAT__
})

async function typeAbout(chat: boolean) {
  if (chat) (globalThis as { __CAREEROS_CHAT__?: boolean }).__CAREEROS_CHAT__ = true
  const rt = fakeRuntime({ ...(chat ? { chat: [] } : {}) } as never)
  const repo = await seededRepo(rt, {
    records: RESUME_RECORDS,
    conversations: [aConversation({ id: 'c1', messages: [aCoachMessage([CAREER_HELLO], 'h')] })]
  })
  render(<ChatScreen repo={repo} rt={rt} id="c1" />)
  const box = await screen.findByRole('textbox', { name: /message/i })
  fireEvent.change(box, { target: { value: 'my visa runs out in March' } })
}

describe('the sensitive-words line', () => {
  it('with Claude-written replies, says what you type is sent to Claude', async () => {
    await typeAbout(true)
    expect(await screen.findByText(SENSITIVE_LINE_CHAT)).toBeTruthy()
    expect(screen.queryByText(SENSITIVE_LINE)).toBeNull()
  })
  it('with set replies, says it is sent only if read as a job or a resume', async () => {
    await typeAbout(false)
    expect(await screen.findByText(SENSITIVE_LINE)).toBeTruthy()
  })
})
