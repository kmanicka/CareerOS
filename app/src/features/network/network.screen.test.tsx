// The Network tab (#524, docs/design/2.5/network.html): no one yet, Add a contact, and the four views.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Contact, Target } from '../../model/types'
import { MAX_CONTACTS } from '../../runtime/limits'
import { AT, aTarget, fakeRuntime, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { LayoutContext } from '../../ui/layout'
import { NetworkScreen } from './index'
import { resetView } from './NetworkScreen'

afterEach(() => {
  cleanup()
  resetView()
  location.hash = ''
})

// Thursday, December 3, 2026.
const TODAY = new Date(2026, 11, 3, 15, 0)

const person = (id: string, name: string, over: Partial<Contact> = {}): Contact => ({
  id,
  name,
  company: 'Stripe',
  addedAt: AT,
  updatedAt: AT,
  ...over
})
const PRIYA = person('contact_priya', 'Priya Shah', {
  role: 'Staff Engineer',
  relationship: 'former-colleague',
  warmth: 'know-well',
  lastContact: '2026-10-02',
  nextStep: { text: 'Ask about the Payments role', due: '2026-12-05' },
  tags: ['payments', 'ex-Lyft']
})
const LENA = person('contact_lena', 'Lena Ortiz', {
  company: 'Figma',
  role: 'Recruiter',
  relationship: 'recruiter',
  warmth: 'met-once',
  lastContact: '2026-11-30',
  nextStep: { text: 'Send the two case studies she asked for', due: '2026-12-03' }
})
const SOFIA = person('contact_sofia', 'Sofia Alvarez', {
  company: 'Datadog',
  role: 'Principal Engineer',
  relationship: 'manager',
  warmth: 'close',
  lastContact: '2026-08-30'
})

async function open(contacts: Contact[], targets: Target[] = [], layout: 'wide' | 'narrow' = 'wide') {
  const rt = fakeRuntime()
  const repo = await seededRepo(rt, { targets })
  for (const c of contacts) await repo.contacts.put(c)
  const view = renderWithStore({ rt, repo }, ({ repo }) => (
    <LayoutContext.Provider value={layout}>
      <NetworkScreen repo={repo} today={() => TODAY} />
    </LayoutContext.Provider>
  ))
  await screen.findByRole('heading', { level: 1, name: 'Network' })
  return view
}
const views = () => screen.getByRole('group', { name: 'Show' })
const count = () => document.querySelector('.net-count')?.textContent
const show = (name: string) => fireEvent.click(within(views()).getByRole('button', { name }))

describe('with no one yet', () => {
  it('has no views: Add a contact, and telling the Networking coach in your own words', async () => {
    await open([])
    expect(await screen.findByText('No one here yet')).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Show' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Add a contact' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'tell the Networking coach' }).getAttribute('href')).toBe(
      '#/c/new?coach=networking'
    )
  })
})

describe('Add a contact', () => {
  it('says what is missing in place, then saves every field and opens the new contact’s page', async () => {
    const { repo } = await open([], [aTarget({ id: 'tgt_sre', company: 'Stripe', role: 'Staff SRE' })])
    fireEvent.click(await screen.findByRole('button', { name: 'Add a contact' }))
    const form = screen.getByRole('dialog', { name: 'Add a contact' })
    expect(
      within(form).getByText(
        /Here, Claude never sees their name, role, tags or note\. When you ask Claude in your own chat to use CareerOS, or schedule a coach, it can read all but the note\./
      )
    ).toBeTruthy()
    expect(within(form).getByText('Add a company to link the saved jobs there.')).toBeTruthy()
    // The form starts at Name.
    await waitFor(() => expect(document.activeElement).toBe(within(form).getByLabelText('Name')))
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Ben Whitaker' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add contact' }))
    const company = within(form).getByLabelText('Company')
    await waitFor(() => expect(company.getAttribute('aria-invalid')).toBe('true'))
    expect(within(form).getByText('A contact needs a company. Add where Ben works.')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(company))

    fireEvent.change(company, { target: { value: 'Stripe' } })
    fireEvent.change(within(form).getByLabelText('Relationship'), { target: { value: 'Peer' } })
    fireEvent.click(within(form).getByRole('radio', { name: 'Met once' }))
    fireEvent.change(within(form).getByLabelText('Next step (optional)'), {
      target: { value: 'Ask about the SRE team' }
    })
    fireEvent.change(within(form).getByLabelText('By'), { target: { value: '2026-12-09' } })
    fireEvent.click(within(form).getByRole('checkbox', { name: 'Stripe · Staff SRE' }))
    const tag = within(form).getByLabelText('Tags (up to 5)')
    fireEvent.change(tag, { target: { value: 'KubeCon' } })
    fireEvent.keyDown(tag, { key: 'Enter' })
    expect(within(form).getByRole('button', { name: 'Remove the tag KubeCon' })).toBeTruthy()
    expect(within(form).getByText('1 / 5')).toBeTruthy()
    fireEvent.change(within(form).getByLabelText('Private note'), { target: { value: 'Met at KubeCon.' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add contact' }))

    await waitFor(() => expect(location.hash).toMatch(/^#\/network\/contact_/))
    const [saved] = await repo.contacts.all()
    expect(saved).toMatchObject({
      name: 'Ben Whitaker',
      company: 'Stripe',
      relationship: 'peer',
      warmth: 'met-once',
      nextStep: { text: 'Ask about the SRE team', due: '2026-12-09' },
      targetIds: ['tgt_sre'],
      tags: ['KubeCon'],
      note: 'Met at KubeCon.'
    })
    expect(location.hash).toBe(`#/network/${saved.id}`)
  })

  it('is off at the most CareerOS keeps, and says why', async () => {
    await open(Array.from({ length: MAX_CONTACTS }, (_, n) => person(`c${n}`, `Person ${n}`)))
    const add = (await screen.findByRole('button', { name: 'Add a contact' })) as HTMLButtonElement
    expect(add.disabled).toBe(true)
    const why = screen.getByText(
      `You have ${MAX_CONTACTS} contacts, the most CareerOS keeps. Remove someone to add another.`
    )
    expect(add.getAttribute('aria-describedby')).toBe(why.id)
  }, 20_000)
})

describe('the views', () => {
  it('opens on Due this week: the next steps due by Sunday, soonest first, each name a link', async () => {
    await open([PRIYA, LENA, SOFIA])
    const pressed = await within(await screen.findByRole('group', { name: 'Show' })).findByRole('button', {
      pressed: true
    })
    expect(pressed.textContent).toBe('Due this week')
    expect(
      within(views())
        .getAllByRole('button')
        .map((b) => b.textContent)
    ).toEqual(['Due this week', 'Warm', 'By company', 'All', 'Events'])
    const table = screen.getByRole('table', { name: 'Next steps due this week' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((r) => r.textContent)).toEqual([
      'Lena OrtizRecruiter at FigmaSend the two case studies she asked forTodayLog it',
      'Priya ShahStaff Engineer at StripeAsk about the Payments roleSat, Dec 5Log it'
    ])
    expect(within(table).getByRole('link', { name: 'Priya Shah' }).getAttribute('href')).toBe('#/network/contact_priya')
  })

  it('Warm lists close and know-well people, the longest since you were in touch first', async () => {
    await open([PRIYA, LENA, SOFIA])
    show('Warm')
    expect(
      screen.getByText("2 people you're close to or know well, longest since you were in touch first.")
    ).toBeTruthy()
    const rows = within(screen.getByRole('table', { name: 'Warm contacts' }))
      .getAllByRole('row')
      .slice(1)
    expect(rows.map((r) => r.textContent)).toEqual([
      'Sofia AlvarezPrincipal Engineer at DatadogManagerCloseAug 30—',
      'Priya ShahStaff Engineer at StripeFormer colleagueKnow wellOct 2Ask about the Payments role, by Dec 5'
    ])
  })

  it('By company shows the people and the saved jobs at each, then the jobs where you know no one', async () => {
    await open(
      [PRIYA, SOFIA],
      [
        aTarget({ id: 'tgt_pay', company: 'Stripe', role: 'Senior Software Engineer, Payments' }),
        aTarget({ id: 'tgt_snow', company: 'Snowflake', role: 'Staff Data Engineer' })
      ]
    )
    show('By company')
    const stripe = screen.getByRole('group', { name: 'Stripe' })
    expect(within(stripe).getByRole('link', { name: 'Priya Shah' })).toBeTruthy()
    expect(within(stripe).getByRole('link', { name: 'Senior Software Engineer, Payments' }).getAttribute('href')).toBe(
      '#/targets/tgt_pay'
    )
    const datadog = screen.getByRole('group', { name: 'Datadog' })
    expect(within(datadog).getByText('No saved jobs at Datadog.')).toBeTruthy()
    expect(screen.getByRole('heading', { name: "Saved jobs where you don't know anyone yet" })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Snowflake · Staff Data Engineer' })).toBeTruthy()
  })

  it('All searches on this device and sorts, and says how many match', async () => {
    await open([PRIYA, LENA, SOFIA])
    show('All')
    expect(count()).toBe('3 contacts')
    const names = () =>
      within(screen.getByRole('table'))
        .getAllByRole('rowheader')
        .map((h) => h.textContent)
    expect(names()).toEqual(['Lena Ortiz', 'Priya Shah', 'Sofia Alvarez'])
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'Company' } })
    expect(names()).toEqual(['Sofia Alvarez', 'Lena Ortiz', 'Priya Shah'])
    fireEvent.change(screen.getByLabelText('Search contacts'), { target: { value: 'payments' } })
    expect(count()).toBe('1 of 3 contacts match “payments”.')
    expect(screen.getByRole('table', { name: 'Contacts matching payments' })).toBeTruthy()
    expect(names()).toEqual(['Priya Shah'])
  })

  it('on a phone, lists contacts as links, not a table', async () => {
    await open([PRIYA, LENA, SOFIA], [], 'narrow')
    show('All')
    expect(screen.queryByRole('table')).toBeNull()
    const list = screen.getByRole('list', { name: 'Contacts' })
    const link = within(list).getByRole('link', { name: /^Priya Shah/ })
    expect(link.textContent).toBe('Priya ShahStripe · Staff Engineer Know well')
  })

  it('keeps the view picked when the page opens again', async () => {
    await open([PRIYA])
    show('Warm')
    cleanup()
    await open([PRIYA])
    expect(
      within(await screen.findByRole('group', { name: 'Show' })).getByRole('button', { pressed: true }).textContent
    ).toBe('Warm')
  })
})
