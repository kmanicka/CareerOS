// Import LinkedIn connections (#528, PRD v2.5 7.4, docs/design/2.5/network-import.html states 3 to 8): the file read on
// this device, nothing picked to start, the saved-jobs filter, people already kept, the 500-contact limit and the result.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Contact } from '../../model/types'
import { AT, aTarget, fakeRuntime, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { LayoutContext } from '../../ui/layout'
import { ImportScreen, NetworkScreen } from './index'

afterEach(cleanup)

const CSV = [
  'Notes:',
  '"When exporting your connection data, you may notice that some of the email addresses are missing."',
  '',
  'First Name,Last Name,URL,Email Address,Company,Position,Connected On',
  'Ana,Ruiz,https://www.linkedin.com/in/ana,ana@example.com,Airbnb,Senior Backend Engineer,15 Jul 2024',
  'Ben,Whitaker,https://www.linkedin.com/in/ben,,Stripe,Staff SRE,02 Nov 2026',
  'Chloe,Nguyen,https://www.linkedin.com/in/chloe,,Datadog,Technical Recruiter,12 Sep 2026',
  'Grace,Liu,https://www.linkedin.com/in/grace,,Stripe,"Engineering Manager, Payments",04 Apr 2022',
  'No,Company,https://www.linkedin.com/in/no,,,Founder,01 Jan 2020'
].join('\n')
const BEN: Contact = { id: 'contact_ben', name: 'Ben Whitaker', company: 'Stripe', addedAt: AT, updatedAt: AT }

async function open({ layout = 'wide', contacts = [BEN] }: { layout?: 'wide' | 'narrow'; contacts?: Contact[] } = {}) {
  const rt = fakeRuntime()
  const repo = await seededRepo(rt, {
    targets: [aTarget({ company: 'Stripe' }), aTarget({ id: 't2', company: 'Datadog' })]
  })
  for (const c of contacts) await repo.contacts.put(c)
  renderWithStore({ rt, repo }, ({ repo }) => (
    <LayoutContext.Provider value={layout}>
      <ImportScreen repo={repo} />
    </LayoutContext.Provider>
  ))
  await screen.findByRole('heading', { level: 1, name: 'Import LinkedIn connections' })
  return { repo, rt }
}
const choose = (text: string, name = 'Connections.csv') =>
  fireEvent.change(screen.getByLabelText('Connections file'), {
    target: { files: [new File([text], name, { type: 'text/csv' })] }
  })
const importButton = () => within(screen.getByRole('region', { name: 'Import' })).getAllByRole('button')[0]

describe('choosing the file', () => {
  it('says the file is read on this device, with the steps to get it from LinkedIn', async () => {
    await open()
    expect(screen.getByText(/The file isn't uploaded anywhere, and nothing in it is sent to Claude/)).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Get the file from LinkedIn' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Choose the file' })).toBeTruthy()
  })
  it('says in words when the file is not the connections file, and offers another', async () => {
    await open()
    choose('From,To,Date,Content\nme,you,today,hi', 'Messages.csv')
    expect((await screen.findByRole('alert')).textContent).toBe(
      "Messages.csv isn't LinkedIn's connections file. CareerOS looks for the columns First Name, Last Name, Company and Position. In the LinkedIn download, it's the file named Connections.csv."
    )
    expect(screen.getByRole('button', { name: 'Choose another file' })).toBeTruthy()
  })
  it('lets the person stop while the file is read', async () => {
    await open()
    choose(CSV)
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    await screen.findByRole('button', { name: 'Choose the file' })
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByRole('heading', { name: 'Pick who to import' })).toBeNull()
  })
  it('the Network page links to it', async () => {
    const rt = fakeRuntime()
    const repo = await seededRepo(rt)
    renderWithStore({ rt, repo }, ({ repo }) => <NetworkScreen repo={repo} />)
    expect((await screen.findByRole('link', { name: 'Import from LinkedIn' })).getAttribute('href')).toBe(
      '#/network/import'
    )
  })
})

describe('picking who to import', () => {
  it('lists everyone with a company, none picked, and someone already a contact marked and not pickable', async () => {
    await open()
    choose(CSV)
    await screen.findByRole('heading', { level: 1, name: 'Pick who to import' })
    expect(
      screen.getByText(
        "From Connections.csv: 4 connections. Pick only the people you'd be glad to hear from. 1 without a company aren't listed: a contact needs one."
      )
    ).toBeTruthy()
    const table = screen.getByRole('table', { name: 'Connections in the file' })
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((h) => h.textContent)
    ).toEqual(['Ana Ruiz', 'Ben Whitaker', 'Chloe Nguyen', 'Grace Liu'])
    expect(within(table).queryByText(/example\.com/)).toBeNull()
    const ben = within(table).getByRole('checkbox', { name: 'Ben Whitaker, Stripe, already a contact' })
    expect((ben as HTMLInputElement).disabled).toBe(true)
    expect(within(table).getAllByText('Already a contact')).toHaveLength(1)
    expect(
      within(table)
        .getAllByRole('checkbox')
        .filter((b) => (b as HTMLInputElement).checked)
    ).toHaveLength(0)
    expect(screen.getByText('None picked')).toBeTruthy()
    const go = importButton()
    expect(go.textContent).toBe('Import')
    expect(go.getAttribute('aria-disabled')).toBe('true')
    expect(document.getElementById(go.getAttribute('aria-describedby')!)?.textContent).toBe(
      'Pick people above to import them.'
    )
  })
  it('filters to companies of saved jobs and searches, keeping what was picked', async () => {
    await open()
    choose(CSV)
    await screen.findByRole('heading', { name: 'Pick who to import' })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick Ana Ruiz, Airbnb' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Only companies of my saved jobs' }))
    expect(screen.getByText('3 of 4 work at Stripe or Datadog.')).toBeTruthy()
    const table = screen.getByRole('table', { name: 'Connections at companies of your saved jobs' })
    expect(within(table).queryByText('Ana Ruiz')).toBeNull()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'recruiter' } })
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((h) => h.textContent)
    ).toEqual(['Chloe Nguyen'])
    expect(screen.getByText('1 picked')).toBeTruthy()
  })
  it('imports the picked people with name, company and position, and shows them as links', async () => {
    const { repo } = await open()
    choose(CSV)
    await screen.findByRole('heading', { name: 'Pick who to import' })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick Chloe Nguyen, Datadog' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick Grace Liu, Stripe' }))
    expect(screen.getByText('2 picked')).toBeTruthy()
    expect(screen.getByText('Set how you know each one afterwards, when you have a minute.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Import 2 people' }))
    const done = await screen.findByRole('heading', { level: 1, name: 'Added 2 people to your network' })
    await waitFor(() => expect(document.activeElement).toBe(done))
    const card = screen.getByRole('group', { name: 'Added 2 people to your network' })
    expect(within(card).getByText('Engineering Manager, Payments at Stripe')).toBeTruthy()
    expect(within(card).getByText("Connections.csv was read on this device and isn't kept.")).toBeTruthy()
    const saved = (await repo.contacts.all()).filter((c) => c.id !== BEN.id)
    expect(saved.map(({ name, company, role }) => ({ name, company, role }))).toEqual([
      { name: 'Chloe Nguyen', company: 'Datadog', role: 'Technical Recruiter' },
      { name: 'Grace Liu', company: 'Stripe', role: 'Engineering Manager, Payments' }
    ])
    expect(saved.every((c) => !c.relationship && !c.warmth && !c.note)).toBe(true)
    const grace = saved.find((c) => c.name === 'Grace Liu')!
    expect(within(card).getByRole('link', { name: 'Grace Liu' }).getAttribute('href')).toBe(`#/network/${grace.id}`)
    expect(within(card).getByRole('link', { name: 'Open Chloe Nguyen' })).toBeTruthy()
    expect(within(card).getByRole('link', { name: 'See all contacts' }).getAttribute('href')).toBe('#/network')
  })
  it('over the 500-contact limit, says how many fit and how many to unpick, and adds no one', async () => {
    const many = Array.from({ length: 499 }, (_, i) => ({ ...BEN, id: `contact_${i}`, name: `Person ${i}` }))
    const { repo } = await open({ contacts: many })
    choose(CSV)
    await screen.findByRole('heading', { name: 'Pick who to import' })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick Ana Ruiz, Airbnb' }))
    expect(importButton().getAttribute('aria-disabled')).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick Ben Whitaker, Stripe' }))
    const go = importButton()
    expect(go.getAttribute('aria-disabled')).toBe('true')
    expect(document.getElementById(go.getAttribute('aria-describedby')!)?.textContent).toBe(
      'You have 499 contacts, and CareerOS keeps up to 500, so 1 more fit. Unpick 1 to import.'
    )
    fireEvent.click(go)
    await new Promise((r) => setTimeout(r, 20))
    expect(await repo.contacts.all()).toHaveLength(499)
  })
  it('shows fifty at a time, with Show more', async () => {
    await open()
    const rows = Array.from({ length: 60 }, (_, i) => `P,${String(i).padStart(2, '0')},,,Acme,PM,`)
    choose(['First Name,Last Name,URL,Email Address,Company,Position,Connected On', ...rows].join('\n'))
    await screen.findByRole('heading', { name: 'Pick who to import' })
    expect(screen.getAllByRole('rowheader')).toHaveLength(50)
    expect(screen.getByText('Showing 50 of 60.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show 10 more' }))
    expect(screen.getAllByRole('rowheader')).toHaveLength(60)
    expect(screen.queryByRole('button', { name: /^Show \d+ more$/ })).toBeNull()
  })
  it('on a phone, is a list of labelled checkboxes, not a table', async () => {
    await open({ layout: 'narrow' })
    choose(CSV)
    await screen.findByRole('heading', { name: 'Pick who to import' })
    expect(screen.queryByRole('table')).toBeNull()
    const list = screen.getByRole('list', { name: 'Connections in the file' })
    const ana = within(list).getByRole('checkbox', { name: 'Pick Ana Ruiz, Airbnb' })
    fireEvent.click(ana)
    expect(ana.closest('li')?.className).toBe('is-picked')
    expect(screen.getByRole('button', { name: 'Import 1 person' })).toBeTruthy()
  })
})
