// Events and communities (#527, PRD v2.5 7.3, docs/design/2.5/network-import.html states 1, 2 and 8): the fifth view,
// adding and editing an event, who to follow up with from the contacts only, Remove with Undo, and This week.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Contact, NetworkEvent } from '../../model/types'
import { AT, aTarget, fakeRuntime, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { LayoutContext } from '../../ui/layout'
import { NetworkScreen } from './index'
import { resetView } from './NetworkScreen'

afterEach(() => {
  cleanup()
  resetView()
})

// Thursday, December 3, 2026.
const TODAY = new Date(2026, 11, 3, 15, 0)
const person = (id: string, name: string, company: string): Contact => ({
  id,
  name,
  company,
  role: 'Engineer',
  addedAt: AT,
  updatedAt: AT
})
const DANIEL = person('contact_daniel', 'Daniel Okafor', 'Lyft')
const LENA = person('contact_lena', 'Lena Ortiz', 'Figma')
const ev = (id: string, over: Partial<NetworkEvent>): NetworkEvent => ({
  id,
  name: id,
  kind: 'meetup',
  followUp: [],
  addedAt: AT,
  updatedAt: AT,
  ...over
})
const MEETUP = ev('event_meetup', {
  name: 'SF Platform Engineering meetup',
  date: '2026-12-10',
  time: '18:30',
  host: 'hosted by Datadog',
  going: 'going'
})
const SLACK = ev('event_slack', { name: 'Lyft alumni', kind: 'community', followUp: [DANIEL.id] })
const MIXER = ev('event_mixer', {
  name: 'Berkeley EECS alumni mixer',
  kind: 'alumni',
  date: '2026-11-20',
  going: 'went',
  followUp: [DANIEL.id, LENA.id]
})

async function open(events: NetworkEvent[], layout: 'wide' | 'narrow' = 'wide', targets = [aTarget()]) {
  const rt = fakeRuntime()
  const repo = await seededRepo(rt, { targets })
  for (const c of [DANIEL, LENA]) await repo.contacts.put(c)
  for (const e of events) await repo.events.put(e)
  const view = renderWithStore({ rt, repo }, ({ repo }) => (
    <LayoutContext.Provider value={layout}>
      <NetworkScreen repo={repo} today={() => TODAY} />
    </LayoutContext.Provider>
  ))
  fireEvent.click(await screen.findByRole('button', { name: 'Events' }))
  return { ...view, repo }
}

describe('the Events view', () => {
  it('lists coming up, communities and past, with who to follow up with as links to their pages', async () => {
    await open([MIXER, SLACK, MEETUP])
    const coming = screen.getByRole('table', { name: 'Events coming up' })
    const row = within(coming).getAllByRole('row')[1]
    expect(within(row).getByRole('rowheader').textContent).toContain(
      'SF Platform Engineering meetupMeetup · hosted by Datadog'
    )
    expect(
      within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent)
    ).toEqual(['Thu, Dec 10, 6:30 pm', 'Going', '—'])
    const community = within(screen.getByRole('table', { name: 'Communities' })).getAllByRole('row')[1]
    expect(within(community).getByRole('link', { name: 'Daniel Okafor' }).getAttribute('href')).toBe(
      '#/network/contact_daniel'
    )
    const past = within(screen.getByRole('table', { name: 'Past events' })).getAllByRole('row')[1]
    expect(
      within(past)
        .getAllByRole('cell')
        .map((c) => c.textContent)
    ).toEqual(['Fri, Nov 20', 'Went', 'Daniel Okafor, Lena Ortiz'])
  })

  it('is a list on a phone, never a table', async () => {
    await open([MIXER, MEETUP], 'narrow')
    expect(screen.queryByRole('table')).toBeNull()
    const past = screen.getByRole('list', { name: 'Past events' })
    expect(past.textContent).toContain('Fri, Nov 20 · Went · Follow up with Daniel Okafor, Lena Ortiz')
  })

  it('says how to start with no events', async () => {
    await open([])
    expect(screen.getByText(/No events yet/)).toBeTruthy()
  })
})

describe('Add an event', () => {
  it('says a link problem in place, then adds the event with the people picked from the contacts', async () => {
    const { repo } = await open([])
    fireEvent.click(screen.getByRole('button', { name: 'Add an event' }))
    const drawer = await screen.findByRole('dialog', { name: 'Add an event' })
    const d = within(drawer)
    fireEvent.change(d.getByLabelText('Name'), { target: { value: 'Berkeley EECS alumni mixer' } })
    fireEvent.change(d.getByLabelText('Kind'), { target: { value: 'Alumni event' } })
    fireEvent.change(d.getByLabelText('Date'), { target: { value: '2026-11-20' } })
    fireEvent.change(d.getByLabelText('Link (optional)'), { target: { value: 'alumni.berkeley.edu/events' } })
    fireEvent.click(d.getByRole('radio', { name: 'Went' }))
    const box = d.getByRole('combobox', { name: 'Follow up with' })
    fireEvent.change(box, { target: { value: 'lyft' } })
    const options = within(d.getByRole('listbox')).getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual(['Daniel Okafor Engineer at Lyft'])
    fireEvent.click(options[0])
    fireEvent.change(box, { target: { value: 'nobody' } })
    expect(d.getByRole('status').textContent).toContain('None of your contacts matches “nobody”.')
    fireEvent.change(box, { target: { value: 'le' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(d.getByRole('button', { name: 'Remove Lena Ortiz' })).toBeTruthy()
    fireEvent.click(d.getByRole('button', { name: 'Add event' }))
    const link = await waitFor(() => d.getByLabelText('Link (optional)'))
    await waitFor(() => expect(link.getAttribute('aria-invalid')).toBe('true'))
    expect(drawer.textContent).toContain('A link needs to start with https://')
    expect(await repo.events.all()).toEqual([])

    fireEvent.change(link, { target: { value: 'https://alumni.berkeley.edu/events' } })
    fireEvent.click(d.getByRole('button', { name: 'Add event' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const [saved] = await repo.events.all()
    expect(saved).toMatchObject({
      name: 'Berkeley EECS alumni mixer',
      kind: 'alumni',
      date: '2026-11-20',
      link: 'https://alumni.berkeley.edu/events',
      going: 'went',
      followUp: [DANIEL.id, LENA.id]
    })
    expect(screen.getByRole('table', { name: 'Past events' }).textContent).toContain('Daniel Okafor, Lena Ortiz')
  })

  it('needs a day for anything but a community', async () => {
    const { repo } = await open([])
    fireEvent.click(screen.getByRole('button', { name: 'Add an event' }))
    const d = within(await screen.findByRole('dialog'))
    fireEvent.change(d.getByLabelText('Name'), { target: { value: 'Rands Leadership Slack' } })
    fireEvent.click(d.getByRole('button', { name: 'Add event' }))
    await waitFor(() => expect(d.getByLabelText('Date').getAttribute('aria-invalid')).toBe('true'))
    fireEvent.change(d.getByLabelText('Kind'), { target: { value: 'Online community' } })
    fireEvent.click(d.getByRole('button', { name: 'Add event' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((await repo.events.all())[0]).toMatchObject({ name: 'Rands Leadership Slack', kind: 'community' })
  })
})

describe('an event, opened from its name', () => {
  it('edits it, and Remove takes it away with Undo', async () => {
    const { repo } = await open([MEETUP])
    fireEvent.click(screen.getByRole('button', { name: 'Edit SF Platform Engineering meetup' }))
    const d = within(await screen.findByRole('dialog', { name: 'Edit SF Platform Engineering meetup' }))
    expect((d.getByLabelText('Time (optional)') as HTMLInputElement).value).toBe('18:30')
    fireEvent.click(d.getByRole('radio', { name: 'Went' }))
    fireEvent.click(d.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((await repo.events.get(MEETUP.id))?.going).toBe('went')

    fireEvent.click(screen.getByRole('button', { name: 'Edit SF Platform Engineering meetup' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove event' }))
    await screen.findByText('Removed SF Platform Engineering meetup from your events')
    expect(await repo.events.all()).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(async () => expect((await repo.events.get(MEETUP.id))?.going).toBe('went'))
    await screen.findByRole('button', { name: 'Edit SF Platform Engineering meetup' })
  })
})

describe('This week', () => {
  it('asks to follow up with the people listed after an event, and suggests going to one a saved job’s company hosts', async () => {
    const maybe = { ...MEETUP, going: 'maybe' as const }
    await open([MIXER, maybe], 'wide', [aTarget({ id: 'tgt_dd', company: 'Datadog', status: 'Applied' })])
    fireEvent.click(screen.getByRole('button', { name: 'Due this week' }))
    const list = within(await screen.findByRole('list', { name: "This week's steps" }))
    expect(
      list.getByText('Follow up with Daniel Okafor at Lyft after Berkeley EECS alumni mixer on November 20.')
    ).toBeTruthy()
    expect(list.getByText(/Follow up with Lena Ortiz at Figma after Berkeley EECS alumni mixer/)).toBeTruthy()
    expect(
      list.getByText('SF Platform Engineering meetup, Thursday, December 10. You saved a job at Datadog.')
    ).toBeTruthy()
  })
})
