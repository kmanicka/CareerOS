// Log an interaction (#525, PRD v2.5 7.2, docs/design/2.5/network.html state 6): the drawer on a contact's page and on
// Due this week, the interactions log, Last contact, the next step, the private note and Undo.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Contact, Interaction } from '../../model/types'
import { MAX_INTERACTIONS } from '../../runtime/limits'
import { AT, fakeRuntime, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { ContactScreen, NetworkScreen } from './index'
import { resetView } from './NetworkScreen'

afterEach(() => {
  cleanup()
  resetView()
  location.hash = ''
})

// Thursday, December 3, 2026.
const TODAY = new Date(2026, 11, 3, 15, 0)
const PRIYA: Contact = {
  id: 'contact_priya',
  name: 'Priya Shah',
  company: 'Stripe',
  role: 'Staff Engineer',
  lastContact: '2026-10-02',
  nextStep: { text: 'Ask about the Payments role', due: '2026-12-05' },
  addedAt: AT,
  updatedAt: AT
}
const line = (id: string, date: string, over: Partial<Interaction> = {}): Interaction => ({
  id,
  contactId: PRIYA.id,
  kind: 'messaged',
  date,
  addedAt: AT,
  updatedAt: AT,
  ...over
})

async function openPage(lines: Interaction[] = []) {
  const rt = fakeRuntime()
  const repo = await seededRepo(rt, {})
  await repo.contacts.put(PRIYA)
  for (const l of lines) await repo.interactions.put(l)
  const view = renderWithStore({ rt, repo }, ({ repo }) => (
    <ContactScreen repo={repo} id={PRIYA.id} today={() => TODAY} />
  ))
  await screen.findByRole('heading', { level: 1, name: 'Priya Shah' })
  return { ...view, rt }
}
const drawer = () => screen.getByRole('dialog', { name: 'Log an interaction with Priya Shah' })
const about = (k: string) =>
  [...within(screen.getByRole('group', { name: 'About Priya' })).getAllByRole('term')].find(
    (dt) => dt.textContent === k
  )?.nextElementSibling?.textContent

describe('the interactions log', () => {
  it('lists what happened, newest first, with each note; or says nothing is logged yet', async () => {
    await openPage([
      line('i1', '2026-09-10', { note: 'Told her about the layoff.' }),
      line('i2', '2026-10-02', { kind: 'call', note: 'Coffee near the office.' }),
      line('i3', '2026-09-14', { kind: 'replied' })
    ])
    const log = screen.getByRole('group', { name: 'Interactions' })
    expect([...log.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'Oct 2Call or coffeeCoffee near the office.',
      'Sep 14They replied',
      'Sep 10MessagedTold her about the layoff.'
    ])
    expect(log.querySelector('time')?.getAttribute('datetime')).toBe('2026-10-02')
    expect(screen.getByText(/Never their name, company, role, tags or notes\./)).toBeTruthy()
    cleanup()
    await openPage()
    expect(
      within(screen.getByRole('group', { name: 'Interactions' })).getByText(
        'Nothing logged yet. Log an interaction after you message, call or meet them.'
      )
    ).toBeTruthy()
  })
})

describe('Log an interaction', () => {
  it('leads the page, starts at today and the next step, and saving logs it, sets Last contact and the step', async () => {
    const { repo, rt } = await openPage()
    const actions = screen.getByRole('button', { name: 'Log an interaction' })
    expect(actions.className).toContain('primary')
    fireEvent.click(actions)
    const d = drawer()
    expect(
      within(d)
        .getAllByRole('radio')
        .map((r) => r.closest('label')?.textContent)
    ).toEqual(['Messaged', 'They replied', 'Call or coffee', 'Intro made', 'Referral submitted', 'Thank-you sent'])
    expect((within(d).getByLabelText('When') as HTMLInputElement).value).toBe('2026-12-03')
    expect((within(d).getByLabelText('Next step (optional)') as HTMLInputElement).value).toBe(
      'Ask about the Payments role'
    )
    expect(within(d).getByText('Kept with the log. Never sent to Claude.')).toBeTruthy()
    expect(within(d).getByText("Saving sets Priya's last contact to December 3.")).toBeTruthy()
    fireEvent.click(within(d).getByRole('radio', { name: 'Call or coffee' }))
    fireEvent.change(within(d).getByLabelText('Short note (optional)'), {
      target: { value: "Video call. She'll ask her manager on Monday." }
    })
    fireEvent.change(within(d).getByLabelText('Next step (optional)'), {
      target: { value: 'Check in after she talks to her manager' }
    })
    fireEvent.change(within(d).getByLabelText('By'), { target: { value: '2026-12-09' } })
    fireEvent.click(within(d).getByRole('button', { name: 'Save to the log' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await screen.findByText('Logged for Priya Shah: Call or coffee, December 3')).toBeTruthy()
    expect(about('Last contact')).toBe('Thursday, December 3')
    expect(about('Next step')).toBe('Check in after she talks to her manager, by Wednesday, December 9')
    const log = screen.getByRole('group', { name: 'Interactions' })
    expect(log.querySelector('li')?.textContent).toBe(
      "Dec 3Call or coffeeVideo call. She'll ask her manager on Monday."
    )
    // The note is kept in private, never on the log line.
    const [saved] = await repo.interactions.all()
    expect(saved.note).toBe("Video call. She'll ask her manager on Monday.")
    expect(await rt.store.get('interactions', saved.id)).not.toHaveProperty('note')

    // Undo takes it back, with Last contact and the next step as they were.
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(about('Last contact')).toBe('Friday, October 2'))
    expect(about('Next step')).toBe('Ask about the Payments role, by Saturday, December 5')
    expect(await repo.interactions.all()).toEqual([])
  })

  it('says what is missing in place: what happened, and a day no later than today', async () => {
    const { repo } = await openPage()
    fireEvent.click(screen.getByRole('button', { name: 'Log an interaction' }))
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Save to the log' }))
    expect(await within(drawer()).findByText('Pick what happened.')).toBeTruthy()
    expect(within(drawer()).getByRole('radio', { name: 'Messaged' }).getAttribute('aria-invalid')).toBe('true')
    fireEvent.click(within(drawer()).getByRole('radio', { name: 'Messaged' }))
    fireEvent.change(within(drawer()).getByLabelText('When'), { target: { value: '2026-12-04' } })
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Save to the log' }))
    expect(await within(drawer()).findByText('Pick the day it happened: today or earlier.')).toBeTruthy()
    expect(await repo.interactions.all()).toEqual([])
  })

  it('logging a day before the last contact keeps Last contact, and says so', async () => {
    await openPage()
    fireEvent.click(screen.getByRole('button', { name: 'Log an interaction' }))
    fireEvent.click(within(drawer()).getByRole('radio', { name: 'Messaged' }))
    fireEvent.change(within(drawer()).getByLabelText('When'), { target: { value: '2026-09-10' } })
    expect(within(drawer()).getByText("Priya's last contact stays October 2.")).toBeTruthy()
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Save to the log' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(about('Last contact')).toBe('Friday, October 2')
  })

  it('at the most CareerOS keeps, says so in the drawer and saves nothing', async () => {
    const lines = Array.from({ length: MAX_INTERACTIONS }, (_, n) => line(`i${n}`, '2026-09-10'))
    const { repo } = await openPage(lines)
    fireEvent.click(screen.getByRole('button', { name: 'Log an interaction' }))
    fireEvent.click(within(drawer()).getByRole('radio', { name: 'Messaged' }))
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Save to the log' }))
    expect(await within(drawer()).findByRole('alert')).toBeTruthy()
    expect((await repo.interactions.all()).length).toBe(MAX_INTERACTIONS)
    expect(about('Last contact')).toBe('Friday, October 2')
  })
})

describe('Log it on Due this week', () => {
  it('opens the same drawer for that contact, and saving sets their last contact', async () => {
    const rt = fakeRuntime()
    const repo = await seededRepo(rt, {})
    await repo.contacts.put(PRIYA)
    renderWithStore({ rt, repo }, ({ repo }) => <NetworkScreen repo={repo} today={() => TODAY} />)
    const table = await screen.findByRole('table', { name: 'Next steps due this week' })
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent)
    ).toEqual(['Contact', 'Next step', 'By', 'Actions'])
    fireEvent.click(within(table).getByRole('button', { name: 'Log it for Priya Shah' }))
    fireEvent.click(within(drawer()).getByRole('radio', { name: 'Thank-you sent' }))
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Save to the log' }))
    await waitFor(async () => expect((await repo.contacts.get(PRIYA.id))?.lastContact).toBe('2026-12-03'))
    expect((await repo.interactions.all()).map((i) => i.kind)).toEqual(['thanks'])
  })
})
