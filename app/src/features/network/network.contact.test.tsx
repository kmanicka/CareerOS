// A contact's page (#524, docs/design/2.5/network.html state 5): what's known, the private note, the saved jobs,
// Draft a note, Edit, and Remove with Undo (which takes the contact's log lines and event follow-ups with it).
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Contact, Interaction, NetworkEvent, Target } from '../../model/types'
import { AT, aTarget, fakeRuntime, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { ContactScreen } from './index'

afterEach(() => {
  cleanup()
  location.hash = ''
})

const TODAY = new Date(2026, 11, 3, 15, 0)
const PRIYA: Contact = {
  id: 'contact_priya',
  name: 'Priya Shah',
  company: 'Stripe',
  role: 'Staff Engineer',
  how: 'Worked together',
  relationship: 'former-colleague',
  warmth: 'know-well',
  lastContact: '2026-10-02',
  nextStep: { text: 'Ask about the Payments role', due: '2026-12-05' },
  tags: ['payments', 'ex-Lyft'],
  note: 'Prefers email to LinkedIn messages.',
  addedAt: AT,
  updatedAt: AT
}

async function open(c: Contact | null, targets: Target[] = [], id = c?.id ?? 'contact_none') {
  const rt = fakeRuntime()
  const repo = await seededRepo(rt, { targets })
  if (c) await repo.contacts.put(c)
  const view = renderWithStore({ rt, repo }, ({ repo }) => <ContactScreen repo={repo} id={id} today={() => TODAY} />)
  await screen.findByRole('heading', { level: 1 })
  return view
}

describe('a contact’s page', () => {
  it('says who they are, what the person set, the private note marked, and the saved jobs at their company', async () => {
    await open(PRIYA, [
      aTarget({ id: 'tgt_pay', company: 'Stripe', role: 'Senior Software Engineer, Payments' }),
      aTarget({ id: 'tgt_other', company: 'Globex' })
    ])
    expect(screen.getByRole('heading', { level: 1, name: 'Priya Shah' })).toBeTruthy()
    expect(screen.getByText('Staff Engineer at Stripe')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Network' }).getAttribute('href')).toBe('#/network')
    const about = screen.getByRole('group', { name: 'About Priya' })
    const facts = [...about.querySelectorAll('dt')].map(
      (dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`
    )
    expect(facts).toEqual([
      'How you know them: Worked together',
      'Relationship: Former colleague',
      'Warmth: Know well',
      'Last contact: Friday, October 2',
      'Next step: Ask about the Payments role, by Saturday, December 5',
      'Tags: paymentsex-Lyft'
    ])
    const note = within(about).getByRole('group', { name: 'Private note' })
    expect(within(note).getByText('Never sent to Claude, and never put in a draft.')).toBeTruthy()
    expect(within(note).getByText('Prefers email to LinkedIn messages.')).toBeTruthy()
    const jobs = screen.getByRole('group', { name: 'Saved jobs at Stripe' })
    expect(
      within(jobs)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href'))
    ).toEqual(['#/targets/tgt_pay'])
    expect(
      screen.getByText(
        /Here, Claude sees Priya only as a contact number, with relationship, warmth, dates and which saved jobs they're at\./
      )
    ).toBeTruthy()
  })

  it('Draft a note opens the job’s conversation to draft the referral ask', async () => {
    await open(PRIYA, [aTarget({ id: 'tgt_pay', company: 'Stripe', role: 'Engineer' })])
    const link = screen.getByRole('link', { name: 'Draft a note to Priya Shah about the Engineer role at Stripe' })
    expect(link.getAttribute('href')).toBe('#/c/new?job=tgt_pay&then=referral')
  })

  it('with no saved job at their company, Draft a note is off and says why', async () => {
    await open({ ...PRIYA, note: undefined }, [aTarget({ company: 'Globex' })])
    const button = screen.getByRole('button', { name: 'Draft a note' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    const why = screen.getByText('Add a job at Stripe to draft a note to Priya.')
    expect(button.getAttribute('aria-describedby')).toBe(why.id)
    expect(screen.getByText('No saved jobs at Stripe.')).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Private note' })).toBeNull()
  })

  it('Edit changes the fields, and clearing one takes it off', async () => {
    const { repo } = await open(PRIYA)
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    const form = screen.getByRole('dialog', { name: 'Edit Priya Shah' })
    expect((within(form).getByRole('radio', { name: 'Know well' }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(within(form).getByRole('radio', { name: 'Close' }))
    fireEvent.click(within(form).getByRole('button', { name: 'Remove the tag ex-Lyft' }))
    fireEvent.change(within(form).getByLabelText('Next step (optional)'), { target: { value: '' } })
    fireEvent.change(within(form).getByLabelText('By'), { target: { value: '' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const saved = await repo.contacts.get(PRIYA.id)
    expect(saved).toMatchObject({ warmth: 'close', tags: ['payments'], note: PRIYA.note })
    expect(saved).not.toHaveProperty('nextStep')
    expect(within(screen.getByRole('group', { name: 'About Priya' })).getByText('Close')).toBeTruthy()
  })

  it('Remove takes the contact’s log lines and follow-ups with it, and Undo puts all of it back', async () => {
    const rt = fakeRuntime()
    const repo = await seededRepo(rt, {})
    await repo.contacts.put(PRIYA)
    const line: Interaction = {
      id: 'int_1',
      contactId: PRIYA.id,
      kind: 'call',
      date: '2026-10-02',
      addedAt: AT,
      updatedAt: AT
    }
    const meetup: NetworkEvent = {
      id: 'evt_1',
      name: 'Meetup',
      kind: 'meetup',
      followUp: [PRIYA.id],
      addedAt: AT,
      updatedAt: AT
    }
    await repo.interactions.put(line)
    await repo.events.put(meetup)
    renderWithStore({ rt, repo }, ({ repo }) => <ContactScreen repo={repo} id={PRIYA.id} today={() => TODAY} />)
    fireEvent.click(await screen.findByRole('button', { name: 'More for Priya Shah' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove from contacts' }))
    await waitFor(() => expect(location.hash).toBe('#/network'))
    expect(await screen.findByText('Removed Priya Shah from your contacts')).toBeTruthy()
    expect(await repo.contacts.get(PRIYA.id)).toBeFalsy()
    expect(await repo.interactions.all()).toEqual([])
    expect((await repo.events.get('evt_1'))?.followUp).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Priya Shah' })).toBeTruthy()
    expect(await repo.contacts.get(PRIYA.id)).toMatchObject({ name: 'Priya Shah', note: PRIYA.note })
    expect((await repo.interactions.all()).map((i) => i.id)).toEqual(['int_1'])
    expect((await repo.events.get('evt_1'))?.followUp).toEqual([PRIYA.id])
  })

  it('says so when there is no such contact', async () => {
    await open(null)
    expect(screen.getByRole('heading', { level: 1, name: 'Contact not found' })).toBeTruthy()
  })
})
