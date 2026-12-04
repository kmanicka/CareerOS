// The coach editor (#521, PRD v2.5 6.2 and 9.1; docs/design/2.5/coach-editor.html): templates, the form and its
// checks, the 10-coach limit, Reset to default, Delete, and the schedule's request to give Claude.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Coach, InboxItem } from '../../model/types'
import { MAX_OWN_COACHES } from '../../runtime/limits'
import { fakeRuntime, failPuts, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { BUILT_IN } from './coaches'
import { CoachEditorScreen } from './CoachEditorScreen'
import { coachesStore } from './coachesStore'
import { OWN_FULL_HOW, TEMPLATE_TEXT } from './copy'

afterEach(() => {
  cleanup()
  coachesStore.setState({ stored: [] })
  vi.unstubAllGlobals()
  location.hash = ''
})

const AT = '2026-12-03T10:00:00.000Z'
const own = (n: number, over: Partial<Coach> = {}): Coach => ({
  id: `coach_${n}`,
  name: `Own coach ${n}`,
  purpose: 'Practices system design at senior level.',
  voice: { preset: 'direct' },
  charter: '',
  toolGroups: ['interview', 'jobs'],
  reads: ['profile', 'jobs'],
  enabled: true,
  updatedAt: AT,
  ...over
})

async function open(id: string | null, coaches: Coach[] = [], inbox: InboxItem[] = []) {
  const rt = fakeRuntime()
  const repo = await seededRepo(rt)
  for (const c of coaches) await repo.coaches.put(c)
  for (const i of inbox) await repo.inbox.put(i)
  const s = renderWithStore({ rt, repo }, ({ repo }) => <CoachEditorScreen repo={repo} id={id} />)
  await screen.findByRole('heading', { level: 1 })
  return s
}
const field = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } })
const box = (group: string, name: string) =>
  within(screen.getByRole('group', { name: group })).getByRole('checkbox', { name: new RegExp(`^${name}`) })
const ownStored = async (repo: Awaited<ReturnType<typeof open>>['repo']) =>
  (await repo.coaches.all()).filter((c) => !c.builtIn)

describe('New coach', () => {
  it('offers four templates and Blank as radio cards, and starts from the one picked', async () => {
    await open(null)
    const picker = screen.getByRole('group', { name: 'Start from' })
    const radios = within(picker).getAllByRole('radio') as HTMLInputElement[]
    expect(radios.map((r) => r.closest('label')?.querySelector('.template-card-title')?.textContent)).toEqual([
      'System design prep',
      'Coding interview prep',
      'Comp and levels',
      'Recruiter screen',
      'Blank'
    ])
    expect(radios[0].checked).toBe(true)
    expect(
      within(picker).getByText('Tools: interview prep, learning, jobs. Reads: profile, jobs, learning.')
    ).toBeTruthy()
    expect(screen.getByText(`You have 0 of ${MAX_OWN_COACHES} coaches of your own.`)).toBeTruthy()
    fireEvent.click(radios[2])
    fireEvent.click(screen.getByRole('button', { name: 'Start from Comp and levels' }))
    expect(screen.getByText('From the Comp and levels template.')).toBeTruthy()
    expect(field('Name').value).toBe('Comp and levels')
    expect(field('Charter').value).toBe(TEMPLATE_TEXT.comp.charter)
    expect((box('Tools it may use', 'Offers') as HTMLInputElement).checked).toBe(true)
    expect((box('Tools it may use', 'Profile') as HTMLInputElement).checked).toBe(false)
    expect((box('What it may read', 'Offers') as HTMLInputElement).checked).toBe(true)
  })

  it('saves a new coach and opens its page', async () => {
    const { repo } = await open(null)
    fireEvent.click(screen.getByRole('button', { name: 'Start from System design prep' }))
    type('Name', 'Senior system design')
    fireEvent.click(screen.getByRole('button', { name: 'Direct' }))
    type('In your own words (optional)', 'No pep talks.')
    fireEvent.click(box('Tools it may use', 'Browser'))
    fireEvent.click(screen.getByRole('button', { name: 'Save coach' }))
    await waitFor(async () => expect(await ownStored(repo)).toHaveLength(1))
    const [c] = await ownStored(repo)
    expect(c).toMatchObject({
      name: 'Senior system design',
      voice: { preset: 'direct', words: 'No pep talks.' },
      toolGroups: ['jobs', 'interview', 'learn', 'browser'],
      reads: ['profile', 'jobs', 'learning'],
      enabled: true
    })
    expect(c.schedule).toBeUndefined()
    await waitFor(() => expect(location.hash).toBe(`#/coaches/${c.id}`))
  })

  it('says what to fix, with a summary that links to each field, and saves nothing until it is fixed', async () => {
    const { repo } = await open(null, [own(1, { name: 'Comp and levels' })])
    fireEvent.click(screen.getByRole('radio', { name: /^Blank/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Start blank' }))
    type('Name', 'comp and levels')
    type("What it's for", 'x'.repeat(121))
    fireEvent.click(screen.getByRole('button', { name: 'Save coach' }))
    const summary = await screen.findByRole('alert')
    expect(summary.textContent).toContain('Fix 3 things before saving:')
    expect(
      within(summary)
        .getAllByRole('link')
        .map((a) => a.textContent)
    ).toEqual([
      'Name: you already have a coach called that',
      "What it's for: over one line or 120 characters",
      'Tools it may use: none picked'
    ])
    await waitFor(() => expect(document.activeElement).toBe(summary))
    const name = field('Name')
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(name.getAttribute('aria-describedby')!.split(' ')[0])?.textContent).toBe(
      'You already have a coach called that. Pick another name.'
    )
    fireEvent.click(within(summary).getByRole('link', { name: /^Tools/ }))
    await waitFor(() => expect(document.activeElement).toBe(box('Tools it may use', 'Profile')))
    expect(await ownStored(repo)).toHaveLength(1)
    // Fixing each field clears its line, and then it saves.
    type('Name', 'Recruiter practice')
    type("What it's for", 'Practices recruiter calls.')
    fireEvent.click(box('Tools it may use', 'Interview'))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(field('Name').getAttribute('aria-invalid')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Save coach' }))
    await waitFor(async () => expect(await ownStored(repo)).toHaveLength(2))
  })

  it('at 10 coaches of the person’s own, says why it can’t make one and how to make room', async () => {
    await open(
      null,
      Array.from({ length: MAX_OWN_COACHES }, (_, n) => own(n))
    )
    expect(screen.getByText(OWN_FULL_HOW(MAX_OWN_COACHES))).toBeTruthy()
    for (const r of screen.getAllByRole('radio')) expect((r as HTMLInputElement).disabled).toBe(true)
    const start = screen.getByRole('button', { name: 'Start from a template' })
    expect(start.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(start)
    expect(screen.queryByRole('textbox', { name: 'Name' })).toBeNull()
  })
})

describe('a coach of the person’s own', () => {
  it('edits and saves it, then deletes it after an in-page confirm', async () => {
    const { repo } = await open('coach_1', [own(1)])
    expect(screen.getByRole('heading', { level: 1, name: 'Own coach 1' })).toBeTruthy()
    expect(screen.getByText('Saved Thu, Dec 3.')).toBeTruthy()
    type('Charter', 'Ask for scale first.')
    fireEvent.click(screen.getByRole('button', { name: 'Save coach' }))
    await waitFor(async () => expect((await repo.coaches.get('coach_1'))?.charter).toBe('Ask for scale first.'))
    await waitFor(() => expect(location.hash).toBe('#/coaches/coach_1'))

    const del = screen.getByRole('button', { name: 'Delete coach' })
    fireEvent.click(del)
    expect(del.getAttribute('aria-expanded')).toBe('true')
    const keep = screen.getByRole('button', { name: 'Keep it' })
    await waitFor(() => expect(document.activeElement).toBe(keep))
    fireEvent.click(keep)
    expect(await repo.coaches.get('coach_1')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Delete coach' }))
    const confirm = screen.getByRole('group', { name: /^Delete Own coach 1\?/ })
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete coach' }))
    await waitFor(async () => expect(await repo.coaches.get('coach_1')).toBeNull())
    await waitFor(() => expect(location.hash).toBe('#/coaches'))
  })

  it('says when a save fails, and keeps what was typed', async () => {
    const { rt } = await open('coach_1', [own(1)])
    failPuts(rt, 'coaches')
    type('Name', 'Kept name')
    fireEvent.click(screen.getByRole('button', { name: 'Save coach' }))
    expect(await screen.findByText("That didn't save. Check your connection and try again.")).toBeTruthy()
    expect(field('Name').value).toBe('Kept name')
  })

  it('says when the coach is gone', async () => {
    await open('coach_gone')
    expect(screen.getByRole('heading', { level: 1, name: 'This coach is no longer here' })).toBeTruthy()
  })
})

describe('a built-in coach', () => {
  it('marks a changed field with Undo edit, and has no Delete', async () => {
    await open('networking')
    expect(screen.getByRole('heading', { level: 1, name: 'Networking coach Built-in' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Delete coach' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Undo edit' })).toBeNull()
    type("What it's for", 'Referrals first')
    fireEvent.click(screen.getByRole('button', { name: 'Undo edit' }))
    expect(field("What it's for").value).toBe(BUILT_IN.networking.purpose)
  })

  it('resets to default after an in-page confirm, keeping on/off and the schedule', async () => {
    const edited: Coach = {
      ...BUILT_IN.networking,
      name: 'My networking',
      charter: 'Mine.',
      enabled: false,
      schedule: { every: 'weekly', day: 1, time: '09:00' },
      scheduledTaskId: 'task_1',
      updatedAt: AT
    }
    const { repo } = await open('networking', [edited])
    const reset = screen.getByRole('button', { name: 'Reset to default' })
    fireEvent.click(reset)
    expect(reset.getAttribute('aria-expanded')).toBe('true')
    const confirm = screen.getByRole('group', { name: /^Reset the My networking/ })
    await waitFor(() =>
      expect(document.activeElement).toBe(within(confirm).getByRole('button', { name: 'Keep my changes' }))
    )
    fireEvent.click(within(confirm).getByRole('button', { name: 'Reset to default' }))
    await waitFor(async () => expect((await repo.coaches.get('networking'))?.name).toBe('Networking coach'))
    expect(await repo.coaches.get('networking')).toMatchObject({
      charter: '',
      enabled: false,
      scheduledTaskId: 'task_1',
      schedule: edited.schedule
    })
    expect(field('Name').value).toBe('Networking coach')
    expect(field('Charter').value).toBe('')
  })
})

describe('Schedule', () => {
  it('is off until picked; weekly gives the request to give Claude, which follows the day and time', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    const { repo } = await open('networking')
    const card = screen.getByRole('group', { name: 'Schedule' })
    expect(within(card).getByText('Not scheduled.')).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: 'Weekly' }))
    const request = within(card).getByRole('group', { name: 'Request to give Claude' })
    expect(request.textContent).toContain('“Schedule my CareerOS Networking coach every Monday at 9:00 AM”')
    expect(request.textContent).toContain('Save this coach, so Claude can find it.')
    fireEvent.change(within(card).getByRole('combobox', { name: 'Day' }), { target: { value: 'Thursday' } })
    fireEvent.change(within(card).getByRole('combobox', { name: 'Time' }), { target: { value: '8:00 AM' } })
    const now = within(card).getByRole('group', { name: 'Request to give Claude' })
    expect(now.textContent).toContain('“Schedule my CareerOS Networking coach every Thursday at 8:00 AM”')
    fireEvent.click(within(now).getByRole('button', { name: 'Copy' }))
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith('Schedule my CareerOS Networking coach every Thursday at 8:00 AM')
    )
    expect(await within(card).findByRole('status')).toHaveProperty(
      'textContent',
      'Copied. Waiting for Claude to set it up…'
    )
    expect(within(card).getByRole('button', { name: 'Copied' })).toBeTruthy()
    // Saved, the schedule is kept as asked for, with no task id: it is not scheduled until Claude sets it up.
    fireEvent.click(screen.getByRole('button', { name: 'Save coach' }))
    await waitFor(async () =>
      expect((await repo.coaches.get('networking'))?.schedule).toEqual({ every: 'weekly', day: 4, time: '08:00' })
    )
    expect((await repo.coaches.get('networking'))?.scheduledTaskId).toBeUndefined()
  })

  it('Keep it off goes back to Off; a copy that fails says to copy it by hand', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined })
    await open('coach_1', [own(1, { schedule: { every: 'daily', time: '07:00' } })])
    const card = screen.getByRole('group', { name: 'Schedule' })
    const request = within(card).getByRole('group', { name: 'Request to give Claude' })
    expect(request.textContent).toContain('“Schedule my CareerOS Own coach 1 coach every day at 7:00 AM”')
    expect(request.textContent).not.toContain('Save this coach')
    fireEvent.click(within(request).getByRole('button', { name: 'Copy' }))
    expect(await within(card).findByText("Couldn't copy. Select the request and copy it yourself.")).toBeTruthy()
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    fireEvent.click(within(request).getByRole('button', { name: 'Copy' }))
    fireEvent.click(await within(card).findByRole('button', { name: 'Keep it off' }))
    expect(within(card).getByText('Not scheduled.')).toBeTruthy()
  })

  it('a saved schedule Claude hasn’t set up runs when CareerOS opens, and still offers the request (#539)', async () => {
    const at = new Date(2026, 10, 30, 11, 42).toISOString()
    await open(
      'coach_1',
      [own(1, { schedule: { every: 'weekly', day: 1, time: '09:00' } })],
      [{ id: 'b_1', at, via: 'open', coach: 'coach_1', kind: 'briefing', due: [], next: [], found: [] }]
    )
    const card = screen.getByRole('group', { name: 'Schedule' })
    expect(card.textContent).toContain('Runs when you open CareerOS Mondays 9:00 AM')
    expect(
      within(card).getByText(
        'Until Claude sets it up, this coach writes its briefing the first time you open CareerOS after 9:00 AM on Monday.'
      )
    ).toBeTruthy()
    expect(await within(card).findByText('Last briefing: Mon, Nov 30, 11:42 AM')).toBeTruthy()
    expect(within(card).getByRole('group', { name: 'Request to give Claude' })).toBeTruthy()
    // Changed and not saved yet: only the request.
    fireEvent.click(within(card).getByRole('button', { name: 'Daily' }))
    expect(within(card).queryByText('Runs when you open CareerOS')).toBeNull()
  })

  it('once Claude has set it up, says Scheduled with the next run, and Stop schedule gives a request too', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 3, 10, 0))
    try {
      await open('coach_1', [
        own(1, { schedule: { every: 'weekly', day: 1, time: '09:00' }, scheduledTaskId: 'task_1' })
      ])
      const card = screen.getByRole('group', { name: 'Schedule' })
      expect(card.textContent).toContain('Scheduled Mondays 9:00 AM')
      expect(within(card).getByText('Next: Mon, Dec 7, 9:00 AM')).toBeTruthy()
      expect(within(card).getByText('No briefings yet')).toBeTruthy()
      expect(within(card).queryByRole('button', { name: 'Weekly' })).toBeNull()
      fireEvent.click(within(card).getByRole('button', { name: 'Stop schedule' }))
      const request = within(card).getByRole('group', { name: 'Request to give Claude' })
      expect(request.textContent).toContain('“Stop my CareerOS Own coach 1 coach schedule”')
      fireEvent.click(within(card).getByRole('button', { name: 'Keep the schedule' }))
      expect(within(card).getByRole('button', { name: 'Stop schedule' })).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('says when the last briefing came (#538)', async () => {
    const at = new Date(2026, 10, 30, 9, 4).toISOString()
    await open(
      'coach_1',
      [own(1, { schedule: { every: 'weekly', day: 1, time: '09:00' }, scheduledTaskId: 'task_1' })],
      [{ id: 'b_1', at, via: 'schedule', coach: 'coach_1', kind: 'briefing', due: [], next: [], found: [] }]
    )
    const card = screen.getByRole('group', { name: 'Schedule' })
    expect(await within(card).findByText('Last briefing: Mon, Nov 30, 9:04 AM')).toBeTruthy()
  })
})
