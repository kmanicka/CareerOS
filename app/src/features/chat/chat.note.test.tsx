// Draft on a This week step (#526): a new Networking coach conversation that drafts a note about the search to one
// contact, with the search note's template (#475).
import { cleanup, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import type { Contact } from '../../model/types'
import { AT, fakeRuntime, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { ChatScreen } from './index'

afterEach(cleanup)

const MARCUS: Contact = {
  id: 'contact_marcus',
  name: 'Marcus Chen',
  company: 'Datadog',
  note: 'ZEBRA-NOTE',
  addedAt: AT,
  updatedAt: AT
}

async function open(noteTo: string) {
  const rt = fakeRuntime()
  const repo = await seededRepo(rt, {})
  await repo.contacts.put(MARCUS)
  renderWithStore({ rt, repo }, (s) => (
    <ChatScreen repo={s.repo} rt={s.rt} id={null} coach="networking" noteTo={noteTo} />
  ))
  await screen.findByRole('log', { name: 'Conversation' })
  return repo
}

it('drafts a note about the search to the contact, and saves the conversation', async () => {
  const repo = await open(MARCUS.id)
  expect(await screen.findByText('To Marcus Chen at Datadog')).toBeTruthy()
  expect(document.querySelector('.chat-draft')!.textContent).not.toContain('ZEBRA-NOTE')
  await waitFor(async () => expect(await repo.chats.list()).toHaveLength(1))
})

it('drafts nothing for someone who is not a contact', async () => {
  const repo = await open('contact_gone')
  expect(screen.queryByText(/^To /)).toBeNull()
  expect(await repo.chats.list()).toHaveLength(0)
})
