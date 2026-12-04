// From Claude on Today (#534, PRD v2.5 5.3, docs/design/2.5/inbox.html): items grouped by kind, each with Accept, which
// runs the same code as the matching card, and Dismiss, which deletes it with Undo. Nothing is saved until Accept.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Contact, InboxItem } from '../../model/types'
import { AT, aPath, aRecord, fakeRuntime, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { FromClaude } from './index'

afterEach(cleanup)

const NOW = new Date(2026, 11, 4, 9)
const base = { at: '2026-12-02T09:00:00.000Z', via: 'chat' as const }
const ONCALL = aRecord('position', { id: 'rec_oncall', organization: 'Northwind', title: 'On-call lead, payments' })
const PRIYA: Contact = { id: 'contact_priya', name: 'Priya Shah', company: 'Stripe', addedAt: AT, updatedAt: AT }
const JOB: InboxItem = {
  ...base,
  id: 'job_1',
  kind: 'job',
  company: 'Stripe',
  role: 'Senior Backend Engineer',
  link: 'https://stripe.com/jobs/1',
  says: 'Experience running event pipelines.'
}
const STEP: InboxItem = { ...base, id: 'step_1', kind: 'contactStep', contactId: PRIYA.id, step: 'reconnect' }
const RES: InboxItem = { ...base, id: 'res_1', kind: 'resource', title: 'Patterns', link: 'https://example.com/p' }
const NOTE: InboxItem = {
  ...base,
  id: 'note_1',
  kind: 'note',
  coach: 'career',
  text: 'Lead with the on-call ownership you had at Northwind. [f:rec_oncall] You were the best engineer there.'
}
const EVENT: InboxItem = {
  ...base,
  id: 'ev_1',
  kind: 'event',
  name: 'Seattle Platform meetup',
  eventKind: 'meetup',
  date: '2026-12-10',
  place: 'Capitol Hill',
  link: 'https://example.com/m'
}

async function open(items: InboxItem[], paths = [aPath()]) {
  const rt = fakeRuntime()
  const repo = await seededRepo(rt, { records: [ONCALL], learningPaths: paths })
  await repo.contacts.put(PRIYA)
  for (const i of items) await repo.inbox.put(i)
  // A job with a link that isn't https:// is left out whole.
  await rt.store.put('inbox', 'bad', { ...JOB, id: 'bad', link: 'http://example.com' })
  const onChange = vi.fn()
  const view = renderWithStore({ rt, repo }, ({ repo, rt }) => (
    <FromClaude repo={repo} rt={rt} today={() => NOW} onChange={onChange} />
  ))
  return { ...view, onChange }
}
const card = () => screen.findByRole('region', { name: 'From Claude' })
const group = (name: string) => screen.getByRole('group', { name })
const accepted = async (repo: Awaited<ReturnType<typeof open>>['repo'], id: string) =>
  ((await repo.inbox.all()) as InboxItem[]).find((i) => i.id === id)?.accepted

describe('From Claude', () => {
  it('groups the items by kind in a fixed order, says what Accept does, and what was left out', async () => {
    await open([EVENT, NOTE, RES, STEP, JOB])
    const c = await card()
    const heads = within(c)
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent)
    expect(heads).toEqual(['Jobs found', 'Contact steps', 'Resources', 'Notes', 'Events'])
    expect(within(group('Jobs found')).getByText('Save to Jobs adds the job at To apply.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save to Jobs: Senior Backend Engineer · Stripe' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Dismiss: Senior Backend Engineer · Stripe' })).toBeTruthy()
    // Contact steps are code's words, from the contact; a note keeps its checked sentence and says what was left out.
    expect(within(group('Contact steps')).getByText('Reconnect with Priya Shah at Stripe')).toBeTruthy()
    const notes = group('Notes')
    expect(within(notes).getByText('A note from the Career coach')).toBeTruthy()
    expect(within(notes).getByText(/on-call ownership/)).toBeTruthy()
    expect(within(notes).queryByText(/best engineer/)).toBeNull()
    expect(within(notes).getByText('Part of this was left out. See why.')).toBeTruthy()
    expect(within(c).getByText('1 item from Claude was left out. See why.')).toBeTruthy()
  })

  it('Dismiss them deletes the items left out whole', async () => {
    const { repo } = await open([NOTE])
    const c = await card()
    fireEvent.click(within(c).getByRole('button', { name: 'Dismiss them' }))
    await waitFor(() => expect(within(c).queryByText(/left out whole|item from Claude was left out/)).toBeNull())
    expect(((await repo.inbox.all()) as InboxItem[]).map((i) => i.id)).toEqual(['note_1'])
  })

  it('says what From Claude is for until something arrives, then nothing when it is empty (#538)', async () => {
    const rt = fakeRuntime()
    const repo = await seededRepo(rt)
    const draw = () =>
      renderWithStore({ rt, repo }, ({ repo, rt }) => <FromClaude repo={repo} rt={rt} today={() => NOW} />)
    const first = draw()
    const empty = await screen.findByRole('region', { name: 'From Claude' })
    expect(within(empty).getByText('Nothing from Claude yet')).toBeTruthy()
    const write = vi.fn(async () => undefined)
    Object.assign(navigator, { clipboard: { writeText: write } })
    fireEvent.click(within(empty).getByRole('button', { name: 'Copy that prompt' }))
    await waitFor(() =>
      expect(write).toHaveBeenCalledWith('Use CareerOS to find jobs like the ones I saved, posted this week')
    )
    first.unmount()
    // Once an item has been here, an empty inbox shows nothing.
    await repo.inbox.put(NOTE)
    draw().unmount()
    await waitFor(async () => expect((await repo.prefs()).inboxUsed).toBe(true))
    await repo.inbox.remove(NOTE.id)
    const { container } = draw()
    await new Promise((r) => setTimeout(r, 20))
    expect(container.textContent).toBe('')
  })

  it('Save to Jobs adds the job as Jobs does, and the item becomes a line with a way to it', async () => {
    const { repo, rt, onChange } = await open([JOB])
    await card()
    fireEvent.click(screen.getByRole('button', { name: /^Save to Jobs/ }))
    const line = await screen.findByText('Saved to Jobs:')
    const [target] = await repo.targets.all()
    expect(target).toMatchObject({ company: 'Stripe', role: 'Senior Backend Engineer', status: 'To apply' })
    expect(rt.prompts).toEqual([])
    expect(await accepted(repo, 'job_1')).toEqual({ at: NOW.toISOString(), id: target.id })
    expect(within(line.closest('li')!).getByRole('link', { name: /^Open/ }).getAttribute('href')).toBe(
      `#/targets/${target.id}`
    )
    expect(await screen.findByText('Saved the Stripe job to Jobs. You can also remove it there.')).toBeTruthy()
    expect(onChange).toHaveBeenCalled()
  })

  it('Add to This week sets the contact’s next step', async () => {
    const { repo } = await open([STEP])
    await card()
    fireEvent.click(screen.getByRole('button', { name: 'Add to This week: Reconnect with Priya Shah at Stripe' }))
    await screen.findByText('Added to This week:')
    expect((await repo.contacts.get(PRIYA.id))?.nextStep).toEqual({
      text: 'Reconnect with Priya Shah at Stripe',
      due: '2026-12-04'
    })
    expect((await accepted(repo, 'step_1'))?.id).toBe(PRIYA.id)
  })

  it('Add to my path adds the link to the path picked', async () => {
    const { repo } = await open([RES], [aPath(), aPath({ id: 'path_2', goal: 'Kubernetes' })])
    await card()
    fireEvent.change(screen.getByLabelText('Add to the path'), { target: { value: 'Kubernetes' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add to my path: Patterns' }))
    await screen.findByText('Added to Kubernetes:')
    expect((await repo.learningPaths.get('path_2'))?.resources).toEqual([
      expect.objectContaining({ link: 'https://example.com/p', from: 'claude' })
    ])
    expect((await repo.learningPaths.get('path_1'))?.resources).toEqual([])
  })

  it('with no learning path, Add to my path is off and says why', async () => {
    await open([RES], [])
    await card()
    const add = screen.getByRole('button', { name: 'Add to my path: Patterns' })
    expect((add as HTMLButtonElement).disabled).toBe(true)
    expect(add.getAttribute('aria-describedby')).toBeTruthy()
    expect(screen.getByText('Start a learning path on Learn first, then add this to it.')).toBeTruthy()
  })

  it('Keep marks a note as read and saves nothing else', async () => {
    const { repo, rt } = await open([NOTE])
    await card()
    fireEvent.click(screen.getByRole('button', { name: 'Keep: A note from the Career coach' }))
    await screen.findByText('Kept:')
    expect(await accepted(repo, 'note_1')).toEqual({ at: NOW.toISOString() })
    expect(await repo.targets.all()).toEqual([])
    expect(rt.prompts).toEqual([])
  })

  it('Add to Network opens Add an event filled in; saving it adds the event', async () => {
    const { repo } = await open([EVENT])
    await card()
    fireEvent.click(screen.getByRole('button', { name: 'Add to Network: Seattle Platform meetup' }))
    const form = await screen.findByRole('dialog', { name: 'Add an event' })
    expect((within(form).getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe(
      'Seattle Platform meetup'
    )
    // Nothing is saved until the person saves the form.
    expect(await accepted(repo, 'ev_1')).toBeUndefined()
    fireEvent.click(within(form).getByRole('button', { name: 'Add event' }))
    await screen.findByText('Added to Network:')
    const [event] = await repo.events.all()
    expect(event).toMatchObject({ name: 'Seattle Platform meetup', date: '2026-12-10', host: 'Capitol Hill' })
    expect((await accepted(repo, 'ev_1'))?.id).toBe(event.id)
  })

  it('Dismiss deletes the item, and Undo puts it back', async () => {
    const { repo } = await open([JOB, NOTE])
    await card()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss: Senior Backend Engineer · Stripe' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Save to Jobs/ })).toBeNull())
    expect(((await repo.inbox.all()) as InboxItem[]).map((i) => i.id).sort()).toEqual(['bad', 'note_1'])
    expect(await repo.targets.all()).toEqual([])
    expect(screen.getByText('Dismissed Senior Backend Engineer · Stripe.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    const back = await screen.findByRole('button', { name: /^Save to Jobs/ })
    expect(((await repo.inbox.all()) as InboxItem[]).map((i) => i.id).sort()).toEqual(['bad', 'job_1', 'note_1'])
    await waitFor(() => expect(document.activeElement).toBe(back))
  })
})
