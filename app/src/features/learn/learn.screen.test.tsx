// Learn and a learning path's page (#530, docs/design/2.5/learn.html frames 1, 2, 4, 5 and 8): paths in progress with
// this week's search step, the empty state, and a path's figures, weeks, ticks, hours a week, links and Remove.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { FitRead, LearningPath, Target } from '../../model/types'
import { AT, aPath, aTarget, fakeRuntime, seededRepo, type StoreData } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { LearnScreen, PathScreen } from './index'

afterEach(() => {
  cleanup()
  location.hash = ''
})

const TODAY = new Date(2026, 11, 3, 15, 0)
const STRIPE = aTarget({ id: 'tgt_stripe', company: 'Stripe', status: 'Interviewing', contact: 'Priya Shah' })
const DATADOG = aTarget({
  id: 'tgt_dd',
  company: 'Datadog',
  role: 'Staff Engineer',
  addedAt: '2026-11-02T00:00:00.000Z'
})
const step = (id: string, week: number, hours: number, done = false, text = `Step ${id}.`) => ({
  id,
  text,
  hours,
  week,
  done
})
const DESIGN: LearningPath = aPath({
  id: 'path_design',
  goal: 'System design at staff level',
  gap: 'Lead the design of large-scale distributed systems',
  targetIds: [STRIPE.id, DATADOG.id],
  start: '2026-11-23',
  hoursPerWeek: 5,
  steps: [
    step('s1', 1, 5, true, 'Read how Stripe describes it.'),
    step('s2', 2, 5, false, 'Design a rate limiter for a multi-region API.'),
    step('s3', 3, 5)
  ]
})

async function open(data: StoreData, at: 'home' | string = 'home') {
  const rt = fakeRuntime()
  const repo = await seededRepo(rt, data)
  const view = renderWithStore({ rt, repo }, ({ repo }) =>
    at === 'home' ? (
      <LearnScreen repo={repo} today={() => TODAY} />
    ) : (
      <PathScreen repo={repo} id={at} today={() => TODAY} />
    )
  )
  await screen.findByRole('heading', { level: 1 })
  return view
}
const JOBS: Target[] = [STRIPE, DATADOG]

describe('Learn', () => {
  it('lists each path in progress: its jobs, hours a week, target date, progress in words and this week’s search step', async () => {
    const done = aPath({ id: 'path_done', goal: 'SQL', steps: [step('s1', 1, 2, true)] })
    await open({ targets: JOBS, learningPaths: [DESIGN, done] })
    const paths = await screen.findByRole('group', { name: 'Paths in progress' })
    const item = within(paths).getByRole('listitem')
    expect(within(item).getByRole('link', { name: DESIGN.goal }).getAttribute('href')).toBe('#/learn/path_design')
    expect(item.textContent).toContain('For Stripe and Datadog')
    expect(item.textContent).toContain('5 hours a week')
    // 10 hours left at 5 a week: two weeks from today.
    expect(item.textContent).toContain('Target Dec 17')
    expect(within(item).getByRole('progressbar', { name: 'Hours done' }).getAttribute('aria-valuenow')).toBe('5')
    expect(within(item).getByText('5 of 15 hours · 1 of 3 steps done')).toBeTruthy()
    // Week 2 this week: its search step, from the person's own jobs. Learning never replaces the search.
    expect(item.textContent).toContain('Search step this week: apply to Datadog')
    const finished = screen.getByRole('group', { name: 'Paths you finished' })
    expect(within(finished).getByRole('link', { name: 'SQL' })).toBeTruthy()
    expect(finished.textContent).toContain('Done')
    expect(finished.textContent).not.toContain('Search step')
  })

  it('with no fit read and no path, has one next step: Open Jobs', async () => {
    await open({})
    expect(await screen.findByText('Learning starts from your jobs')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open Jobs' }).getAttribute('href')).toBe('#/targets')
  })

  it('with fit reads but no path, points at the Skill coach', async () => {
    const fit: FitRead = {
      id: 'fit_1',
      targetId: STRIPE.id,
      createdAt: AT,
      items: [],
      gaps: [],
      verdict: 'apply',
      reason: 'r'
    }
    await open({ targets: JOBS, fitReads: [fit] })
    expect(await screen.findByText('No learning paths yet')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ask the Skill coach' }).getAttribute('href')).toBe('#/c/new?coach=skill')
  })
})

describe('a learning path’s page', () => {
  it('shows where it stands, this week and the next with their search steps, what it’s for and its resources', async () => {
    await open({ targets: JOBS, learningPaths: [DESIGN] }, DESIGN.id)
    expect(screen.getByRole('heading', { level: 1, name: DESIGN.goal })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Learn' }).getAttribute('href')).toBe('#/learn')
    expect(
      screen.getByText(
        'Toward “Lead the design of large-scale distributed systems”, asked for by 2 of your 2 saved jobs.'
      )
    ).toBeTruthy()
    const where = screen.getByRole('group', { name: 'Done so far' })
    expect(where.textContent).toContain('5 of 15 hours · 1 of 3 steps')
    expect(where.textContent).toContain('Target dateDec 17')
    expect(where.textContent).toContain('10 hours left at 5 a week')

    const steps = screen.getByRole('group', { name: 'Steps, week by week' })
    const week2 = within(steps).getByRole('region', { name: 'Week 2, this week' })
    expect(week2.textContent).toContain('Nov 30 to Dec 6 · 5 hours')
    expect(within(week2).getByRole('checkbox', { name: /Design a rate limiter/ })).toBeTruthy()
    expect(within(week2).getByText('Search step')).toBeTruthy()
    expect(week2.textContent).toContain('Apply to Datadog')
    expect(within(steps).getByRole('region', { name: 'Week 3' }).textContent).toContain('Search step')
    // Week 1 is folded away, and opens.
    expect(within(steps).queryByRole('region', { name: 'Week 1' })).toBeNull()
    fireEvent.click(within(steps).getByText('Week 1 (done)'))
    const week1 = await within(steps).findByRole('region', { name: 'Week 1' })
    expect(week1.textContent).toContain('Ask Priya Shah, the contact you added, about Stripe.')

    const forIt = screen.getByRole('group', { name: 'What it’s for' })
    expect(within(forIt).getByText('“Lead the design of large-scale distributed systems”')).toBeTruthy()
    const jobs = within(forIt).getByRole('list', { name: 'The jobs that ask for it' })
    expect(within(jobs).getByRole('link', { name: 'Stripe Interviewing' }).getAttribute('href')).toBe(
      '#/targets/tgt_stripe'
    )
    expect(screen.getByText(/No links yet/)).toBeTruthy()
  })

  it('a tick is saved on the path and logged, and the progress follows', async () => {
    const { repo } = await open({ targets: JOBS, learningPaths: [DESIGN] }, DESIGN.id)
    fireEvent.click(screen.getByRole('checkbox', { name: /Design a rate limiter/ }))
    await waitFor(async () => expect((await repo.learningPaths.get(DESIGN.id))?.steps[1].done).toBe(true))
    expect(screen.getByRole('group', { name: 'Done so far' }).textContent).toContain('10 of 15 hours · 2 of 3 steps')
    const log = await repo.activity.since()
    expect(log.at(-1)).toMatchObject({
      kind: 'plan-step-done',
      ref: { collection: 'learningPaths', id: DESIGN.id, part: 's2' }
    })
  })

  it('Change hours a week checks what was typed, saves it, and the target date follows', async () => {
    const { repo } = await open({ targets: JOBS, learningPaths: [DESIGN] }, DESIGN.id)
    fireEvent.click(screen.getByRole('button', { name: 'Change hours a week' }))
    const box = screen.getByRole('textbox', { name: 'Hours a week' })
    fireEvent.change(box, { target: { value: '0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Enter a whole number of hours from 1 to 60.')).toBeTruthy()
    expect(box.getAttribute('aria-invalid')).toBe('true')
    fireEvent.change(box, { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.getByRole('group', { name: 'Done so far' }).textContent).toContain('Dec 10'))
    expect((await repo.learningPaths.get(DESIGN.id))?.hoursPerWeek).toBe(10)
  })

  it('Add a link takes an https:// address, says what’s wrong in place, and shows it as added by you', async () => {
    const { repo } = await open({ targets: JOBS, learningPaths: [DESIGN] }, DESIGN.id)
    fireEvent.click(screen.getByRole('button', { name: 'Add a link' }))
    const form = screen.getByRole('form', { name: 'Add a link' })
    fireEvent.change(within(form).getByLabelText('Link'), { target: { value: 'example.com/notes' } })
    fireEvent.change(within(form).getByLabelText('Title (optional)'), { target: { value: 'My notes' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add the link' }))
    expect(await within(form).findByText(/Use a full address that starts with https:\/\//)).toBeTruthy()
    // Nothing typed is lost.
    expect((within(form).getByLabelText('Title (optional)') as HTMLInputElement).value).toBe('My notes')
    fireEvent.change(within(form).getByLabelText('Link'), { target: { value: 'https://example.com/notes' } })
    fireEvent.click(within(form).getByRole('button', { name: 'Add the link' }))
    const link = await screen.findByRole('link', { name: 'My notes (opens a new tab)' })
    expect(link.getAttribute('href')).toBe('https://example.com/notes')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(screen.getByText(/^Added by you, /)).toBeTruthy()
    expect((await repo.learningPaths.get(DESIGN.id))?.resources).toMatchObject([
      { id: 'r1', link: 'https://example.com/notes', title: 'My notes', from: 'you' }
    ])
  })

  it('shows a link from Claude chat with the page’s own words, never a rating', async () => {
    const withLink = aPath({
      ...DESIGN,
      resources: [
        {
          id: 'r1',
          link: 'https://notes.dev/rate-limits',
          title: 'Rate limiting across regions',
          says: 'Token-bucket and sliding-window limiters.',
          from: 'claude',
          added: '2026-12-01'
        }
      ]
    })
    await open({ targets: JOBS, learningPaths: [withLink] }, DESIGN.id)
    const res = screen.getByRole('group', { name: 'Resources' })
    expect(res.textContent).toContain('The page says“Token-bucket and sliding-window limiters.”')
    expect(res.textContent).toContain('From Claude chat, Dec 1')
    expect(res.textContent).toContain('https://notes.dev/rate-limits')
  })

  it('Remove takes the path away, and Undo puts it back', async () => {
    const { repo } = await open({ targets: JOBS, learningPaths: [DESIGN] }, DESIGN.id)
    fireEvent.click(screen.getByRole('button', { name: `More for ${DESIGN.goal}` }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove this path' }))
    await waitFor(() => expect(location.hash).toBe('#/learn'))
    expect(await screen.findByText(`Removed the path ${DESIGN.goal}.`)).toBeTruthy()
    expect(await repo.learningPaths.get(DESIGN.id)).toBeFalsy()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByRole('heading', { level: 1, name: DESIGN.goal })).toBeTruthy()
    expect(await repo.learningPaths.get(DESIGN.id)).toMatchObject({ goal: DESIGN.goal })
  })

  it('says so when there is no such path', async () => {
    await open({}, 'path_none')
    expect(screen.getByRole('heading', { level: 1, name: 'This path isn’t here' })).toBeTruthy()
  })

  it('once the person has started a job they accepted, the weeks say the search steps stop', async () => {
    await open({ targets: [{ ...STRIPE, status: 'Accepted' }], learningPaths: [DESIGN] }, DESIGN.id)
    const week2 = screen.getByRole('region', { name: 'Week 2, this week' })
    expect(week2.textContent).toContain('You’ve started a job you accepted, so the search steps stop.')
  })
})
