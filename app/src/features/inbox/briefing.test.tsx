// A coach's briefing on Today and a run that left none (#538, PRD v2.5 9.3, 9.4, docs/design/2.5/inbox.html):
// Since last time is code's, from the activity log; Due rows and next steps are drawn by code from what the person
// has; Done keeps it for the coach's page; a missed run is a note with no guessed reason, quiet after three in a row.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Coach, Contact, InboxItem } from '../../model/types'
import { AT, aTarget, failPuts, fakeRuntime, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { runNow } from './copy'
import { FromClaude } from './index'

afterEach(cleanup)

// Friday, Dec 4, 2026, 10:00 local; the Networking coach runs on Mondays at 9:00 and was scheduled on Nov 20.
const NOW = new Date(2026, 11, 4, 10)
const iso = (d: number, h = 9, m = 4, mo = 11) => new Date(2026, mo, d, h, m).toISOString()
const DATADOG = aTarget({
  id: 'tgt_dd',
  company: 'Datadog',
  role: 'Platform Engineer',
  status: 'Interviewing',
  dueOn: '2026-12-10'
})
const SAM: Contact = {
  id: 'contact_sam',
  name: 'Sam Patel',
  company: 'Datadog',
  nextStep: { text: 'Follow up', due: '2026-12-07' },
  addedAt: AT,
  updatedAt: AT
}
const COACH: Coach = {
  id: 'networking',
  builtIn: true,
  name: 'Networking coach',
  purpose: 'Outreach',
  voice: { preset: 'warm' },
  charter: '',
  toolGroups: ['network'],
  reads: ['network', 'jobs'],
  enabled: true,
  schedule: { every: 'weekly', day: 1, time: '09:00' },
  scheduledTaskId: 'careeros-networking',
  updatedAt: iso(20, 12, 0, 10)
}
const BRIEF: InboxItem = {
  id: 'sched-20261130-0900-briefing-1',
  at: iso(30, 9, 4, 10),
  via: 'schedule',
  coach: 'networking',
  kind: 'briefing',
  since: 'You led 40 engineers.',
  due: [
    { kind: 'follow-up', contactId: SAM.id, date: '2026-12-07' },
    { kind: 'interview', targetId: DATADOG.id, date: '2026-12-10', time: '10:00' },
    { kind: 'follow-up', contactId: 'contact_ghost', date: '2026-12-07' }
  ],
  next: [{ action: 'draftFollowUp', target: DATADOG.id, why: 'A short note keeps the Datadog interview moving.' }],
  found: ['sched-20261130-0900-job-1']
}
const FOUND: InboxItem = {
  id: 'sched-20261130-0900-job-1',
  at: iso(30, 9, 3, 10),
  via: 'schedule',
  coach: 'networking',
  kind: 'job',
  company: 'Stripe',
  role: 'Backend Engineer',
  link: 'https://stripe.com/jobs/2'
}

/** `made: false`: the briefing CareerOS makes on open (#539) can't be written, so the missed run stays. */
async function open(items: InboxItem[], coach: Coach = COACH, prefs: object = {}, made = true) {
  const rt = fakeRuntime()
  const repo = await seededRepo(rt, { targets: [DATADOG] })
  await repo.contacts.put(SAM)
  await repo.coaches.put(coach)
  if (Object.keys(prefs).length) await repo.setPrefs(prefs)
  // Since Nov 23 (one run back): a job saved and Datadog moved on; a job saved before doesn't count.
  await repo.activity.append({ at: iso(20, 12, 0, 10), kind: 'job-added', ref: { collection: 'targets', id: 'x' } })
  await repo.activity.append({ at: iso(25, 12, 0, 10), kind: 'job-added', ref: { collection: 'targets', id: 'y' } })
  await repo.activity.append({
    at: iso(26, 12, 0, 10),
    kind: 'job-status',
    ref: { collection: 'targets', id: DATADOG.id },
    from: 'Applied',
    to: 'Interviewing'
  })
  for (const i of items) await repo.inbox.put(i)
  if (!made) failPuts(rt, 'inbox')
  renderWithStore({ rt, repo }, ({ repo, rt }) => <FromClaude repo={repo} rt={rt} today={() => NOW} />)
  return repo
}

describe('a briefing on Today', () => {
  it('shows who left it and when, code’s Since last time, Due rows by date, next steps and what it found', async () => {
    await open([BRIEF, FOUND])
    const card = await screen.findByRole('region', { name: 'Your Monday briefing' })
    expect(within(card).getByText('Networking coach')).toBeTruthy()
    expect(
      within(card).getByText(/Monday, Nov 30 at 9:04 AM · on its schedule|Monday, Nov 30, 9:04 AM · on its schedule/)
    ).toBeTruthy()
    // Claude's own since never shows: CareerOS writes it from the activity log.
    expect(within(card).getByText('You saved 1 job and moved Datadog to Interviewing.')).toBeTruthy()
    expect(within(card).queryByText(/40 engineers/)).toBeNull()
    // Due is code's (#541): dates, never a count of days, from the job's day and the contact's next step; Claude's rows,
    // such as one for a contact the person doesn't have, never show.
    const due = within(card).getByRole('list', { name: 'Due' })
    expect(within(due).getAllByRole('listitem')).toHaveLength(2)
    expect(within(due).getByRole('link', { name: 'Follow up with Sam Patel at Datadog' })).toBeTruthy()
    expect(within(due).getByText('Due Monday, Dec 7')).toBeTruthy()
    expect(within(due).getByRole('link', { name: 'Prepare for Platform Engineer · Datadog' })).toBeTruthy()
    expect(within(due).queryByText(/days/)).toBeNull()
    expect(within(card).getByRole('button', { name: 'Draft a follow-up to Datadog' })).toBeTruthy()
    expect(within(card).getByText('A short note keeps the Datadog interview moving.')).toBeTruthy()
    expect(within(card).getByText('1 posting, each waiting under From Claude.')).toBeTruthy()
    // The job it found waits under From Claude, as any item does.
    expect(
      within(screen.getByRole('region', { name: 'From Claude' })).getByText('Backend Engineer · Stripe')
    ).toBeTruthy()
  })

  it('Done marks it accepted: it leaves Today and stays for the coach’s page', async () => {
    const repo = await open([BRIEF])
    const card = await screen.findByRole('region', { name: 'Your Monday briefing' })
    fireEvent.click(within(card).getByRole('button', { name: 'Done with this briefing' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Your Monday briefing' })).toBeNull())
    const stored = ((await repo.inbox.all()) as InboxItem[]).find((i) => i.id === BRIEF.id)
    expect(stored?.accepted?.at).toBe(NOW.toISOString())
    expect(screen.getByText('Done. The briefing stays on the Networking coach’s page.')).toBeTruthy()
  })
})

describe('a run that left no briefing', () => {
  it('says so as a note with no guessed reason, offers a prompt to run it now, and Not now keeps it quiet', async () => {
    // The Nov 23 run left a briefing (done since); nothing came for the latest, Monday Nov 30.
    const repo = await open(
      [{ ...BRIEF, at: iso(23, 9, 4, 10), accepted: { at: iso(23, 10, 0, 10) } }],
      { ...COACH, updatedAt: iso(16, 12, 0, 10) },
      {},
      false
    )
    expect(await screen.findByText('Your Monday briefing from the Networking coach didn’t run.')).toBeTruthy()
    const note = screen.getByRole('note')
    expect(within(note).getByText(/It didn’t leave a reason\./)).toBeTruthy()
    expect(within(note).getByText(/Claude desktop app is open/)).toBeTruthy()
    const write = vi.fn(async () => undefined)
    Object.assign(navigator, { clipboard: { writeText: write } })
    fireEvent.click(within(note).getByRole('button', { name: 'Copy a prompt to run it now' }))
    await waitFor(() => expect(write).toHaveBeenCalledWith('Run my CareerOS Networking coach schedule now'))
    fireEvent.click(within(note).getByRole('button', { name: 'Not now' }))
    await waitFor(() => expect(screen.queryByRole('note')).toBeNull())
    expect((await repo.prefs()).missedSeen).toBe(NOW.toISOString())
  })

  it('after three in a row, says so once with a way to the schedule', async () => {
    await open([], { ...COACH, updatedAt: iso(1, 12, 0, 10) }, {}, false)
    expect(await screen.findByText('The Networking coach’s briefing hasn’t run three times in a row.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Check the schedule' }).getAttribute('href')).toBe(
      '#/coaches/networking/edit'
    )
  })

  it('CareerOS makes the briefing on open instead, so nothing says the run was missed (#539)', async () => {
    const repo = await open([], { ...COACH, updatedAt: iso(16, 12, 0, 10) })
    const card = await screen.findByRole('region', { name: /Your Friday briefing/ })
    expect(within(card).getByText(/· when you opened CareerOS$/)).toBeTruthy()
    expect(within(card).getByText(/CareerOS made this when you opened it/)).toBeTruthy()
    expect(screen.queryByRole('note')).toBeNull()
    const made = ((await repo.inbox.all()) as InboxItem[]).find((i) => i.via === 'open')
    expect(made).toMatchObject({ kind: 'briefing', coach: 'networking', at: NOW.toISOString() })
  })

  it('says nothing on a break, or for a coach Claude hasn’t scheduled', async () => {
    await open([], { ...COACH, updatedAt: iso(1, 12, 0, 10) }, { breakUntil: 'open' })
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByRole('note')).toBeNull()
    cleanup()
    await open([], { ...COACH, scheduledTaskId: undefined, updatedAt: iso(1, 12, 0, 10) }, {}, false)
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByRole('note')).toBeNull()
  })
})

describe('the prompt to run it now', () => {
  it('is one the skill’s schedule.md answers', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const md = readFileSync(join(__dirname, '../../../../plugin/careeros/skills/careeros/schedule.md'), 'utf8')
    expect(md).toContain(`"${runNow('Networking coach')}"`)
    expect(md).toContain('`run_scheduled_task`')
  })
})
