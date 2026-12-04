// The Coaches tab (#520, PRD v2.5 6.1): the list, a coach's page, on and off with Undo, and the empty and error states.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Coach, InboxItem } from '../../model/types'
import { MAX_OWN_COACHES } from '../../runtime/limits'
import { aConversation, fakeRuntime, failPuts, seededRepo } from '../../test/builders'
import { renderWithStore } from '../../test/render'
import { BUILT_IN } from './coaches'
import { CoachScreen } from './CoachScreen'
import { CoachesScreen } from './CoachesScreen'
import { coachesStore, storedCoaches } from './coachesStore'
import {
  ALWAYS_ON,
  CAREER_STAYS_ON,
  COACHES_FAILED,
  COACH_GONE,
  NOT_SCHEDULED,
  NO_CONVERSATIONS,
  NO_OWN,
  OFF_NOTE,
  OWN_FULL,
  TURN_ON_TO_TALK,
  turnedOff
} from './copy'

afterEach(() => {
  cleanup()
  coachesStore.setState({ stored: [] })
})

const AT = '2026-12-03T10:00:00.000Z'
const own = (n: number, over: Partial<Coach> = {}): Coach => ({
  id: `coach_${n}`,
  name: `Own coach ${n}`,
  purpose: 'Practises system design at senior level.',
  voice: { preset: 'direct' },
  charter: '',
  toolGroups: ['interview', 'jobs'],
  reads: ['profile', 'jobs'],
  enabled: true,
  updatedAt: AT,
  ...over
})

async function setup(coaches: Coach[] = [], conversations = [aConversation()], inbox: InboxItem[] = []) {
  const rt = fakeRuntime()
  const repo = await seededRepo(rt, { conversations })
  for (const c of coaches) await repo.coaches.put(c)
  for (const i of inbox) await repo.inbox.put(i)
  return { rt, repo }
}

// #538: a scheduled coach's briefings. Mondays at 9:00 AM since Nov 20; one briefing on Nov 30, none on Nov 23.
const SCHEDULED = own(1, {
  schedule: { every: 'weekly', day: 1, time: '09:00' },
  scheduledTaskId: 'task_1',
  updatedAt: new Date(2026, 10, 20, 12).toISOString()
})
const BRIEFED: InboxItem = {
  id: 'sched-20261130-0900-briefing-1',
  at: new Date(2026, 10, 30, 9, 4).toISOString(),
  via: 'schedule',
  coach: 'coach_1',
  kind: 'briefing',
  due: [],
  next: [{ action: 'reviewFacts', why: 'A few facts wait for your OK.' }],
  found: []
}
/** Runs the test on Friday, Dec 4, 2026, at 10:00 AM local. */
async function onDec4(run: () => Promise<void>) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 4, 10))
  try {
    await run()
  } finally {
    vi.useRealTimers()
  }
}

const list = async (coaches: Coach[] = []) => {
  const s = renderWithStore(await setup(coaches), ({ repo }) => <CoachesScreen repo={repo} />)
  await screen.findByRole('heading', { level: 2, name: 'Built-in coaches' })
  return s
}
const row = (name: string) => screen.getByRole('link', { name }).closest('li') as HTMLElement

describe('the Coaches list', () => {
  it('lists the five built-in coaches with what each is for, its schedule and briefing, and links to its page', async () => {
    await list()
    const rows = within(screen.getAllByRole('list')[0]).getAllByRole('listitem')
    expect(rows.map((r) => within(r).getAllByRole('link')[0].textContent)).toEqual([
      'Career coach',
      'Skill coach',
      'Interview coach',
      'Networking coach',
      'Offer coach'
    ])
    const net = row('Networking coach')
    expect(within(net).getByRole('link', { name: 'Networking coach' }).getAttribute('href')).toBe(
      '#/coaches/networking'
    )
    expect(within(net).getByText(BUILT_IN.networking.purpose)).toBeTruthy()
    expect(within(net).getByText(NOT_SCHEDULED)).toBeTruthy()
    expect(within(net).getByText('No briefings yet')).toBeTruthy()
    expect(net.getAttribute('data-coach')).toBe('networking')
  })

  it('shows the Career coach as always on, with why, and no switch', async () => {
    await list()
    const career = row('Career coach')
    expect(within(career).getByText(ALWAYS_ON)).toBeTruthy()
    expect(within(career).getByText(CAREER_STAYS_ON)).toBeTruthy()
    expect(within(career).queryByRole('switch')).toBeNull()
    expect(screen.getAllByRole('switch')).toHaveLength(4)
  })

  it('turns a coach off, saves it, says so with Undo, and Undo turns it back on', async () => {
    const { repo } = await list()
    const sw = screen.getByRole('switch', { name: 'Offer coach' }) as HTMLInputElement
    expect(sw.checked).toBe(true)
    fireEvent.click(sw)
    await screen.findByText(turnedOff('Offer coach'))
    await waitFor(() => expect(within(row('Offer coach')).getByText(OFF_NOTE)).toBeTruthy())
    expect((screen.getByRole('switch', { name: 'Offer coach' }) as HTMLInputElement).checked).toBe(false)
    expect(await repo.coaches.get('offer')).toMatchObject({ id: 'offer', builtIn: true, enabled: false })
    // The chat's list of coaches follows, so the picker no longer offers it.
    expect(storedCoaches().find((c) => c.id === 'offer')?.enabled).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(async () => expect((await repo.coaches.get('offer'))?.enabled).toBe(true))
    await waitFor(() => expect(within(row('Offer coach')).queryByText(OFF_NOTE)).toBeNull())
  })

  it('says when turning a coach off did not save', async () => {
    const { rt } = await list()
    failPuts(rt, 'coaches')
    fireEvent.click(screen.getByRole('switch', { name: 'Skill coach' }))
    expect(await screen.findByText("That didn't save. Check your connection and try again.")).toBeTruthy()
    expect((screen.getByRole('switch', { name: 'Skill coach' }) as HTMLInputElement).checked).toBe(true)
  })

  it('shows the schedule Claude set up, and one only asked for as running when CareerOS opens (#521, #539)', async () => {
    const weekly = { every: 'weekly', day: 5, time: '09:00' } as const
    await list([
      { ...BUILT_IN.skill, schedule: weekly, scheduledTaskId: 'task_1', updatedAt: AT },
      { ...BUILT_IN.offer, schedule: weekly, updatedAt: AT }
    ])
    expect(within(row('Skill coach')).getByText('Fridays 9:00 AM')).toBeTruthy()
    expect(within(row('Offer coach')).getByText('Fridays 9:00 AM, when you open CareerOS')).toBeTruthy()
  })

  it('shows a scheduled coach’s last briefing, and that a break pauses its briefings (#538)', () =>
    onDec4(async () => {
      renderWithStore(await setup([SCHEDULED], [], [BRIEFED]), ({ repo }) => <CoachesScreen repo={repo} />)
      await screen.findByRole('heading', { level: 2, name: 'Built-in coaches' })
      expect(within(row('Own coach 1')).getByText('Last briefing Mon, Nov 30')).toBeTruthy()
      cleanup()
      const { repo, rt } = await setup([SCHEDULED], [], [BRIEFED])
      await repo.setPrefs({ breakUntil: 'open' })
      renderWithStore({ repo, rt }, ({ repo }) => <CoachesScreen repo={repo} />)
      await screen.findByRole('heading', { level: 2, name: 'Built-in coaches' })
      expect(within(row('Own coach 1')).getByText('Briefings paused while you take a break')).toBeTruthy()
    }))

  it('has an empty state for the person’s own coaches, with New coach', async () => {
    await list()
    const yours = screen.getByRole('region', { name: 'Your coaches' })
    expect(within(yours).getByText(NO_OWN)).toBeTruthy()
    expect(within(yours).getByRole('link', { name: 'New coach' }).getAttribute('href')).toBe('#/coaches/new')
  })

  it('lists the person’s own coaches by name, with how many of the most, and stops New coach at the limit', async () => {
    await list([own(2, { name: 'Zed prep' }), own(1, { name: 'Comp and levels', enabled: false })])
    const yours = screen.getByRole('region', { name: 'Your coaches' })
    expect(within(yours).getByText(`2 of ${MAX_OWN_COACHES}`)).toBeTruthy()
    expect(
      within(yours)
        .getAllByRole('listitem')
        .map((r) => within(r).getAllByRole('link')[0].textContent)
    ).toEqual(['Comp and levels', 'Zed prep'])
    expect(within(row('Comp and levels')).getByText(OFF_NOTE)).toBeTruthy()
    cleanup()
    await list(Array.from({ length: MAX_OWN_COACHES }, (_, n) => own(n)))
    const full = screen.getByRole('region', { name: 'Your coaches' })
    expect(within(full).queryByRole('link', { name: 'New coach' })).toBeNull()
    expect(within(full).getByText(OWN_FULL(MAX_OWN_COACHES))).toBeTruthy()
  })

  it('says it is reading, then, when the coaches can’t be read, says so with Try again', async () => {
    const { repo } = await setup()
    let fail = true
    const flaky = {
      ...repo,
      coaches: { ...repo.coaches, all: () => (fail ? Promise.reject(new Error('offline')) : repo.coaches.all()) }
    }
    renderWithStore({ rt: fakeRuntime(), repo: flaky }, ({ repo }) => <CoachesScreen repo={repo} />)
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining(COACHES_FAILED))
    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Built-in coaches' })).toBeTruthy()
  })
})

describe('a coach’s page', () => {
  const page = async (id: string, coaches: Coach[] = [], conversations = [aConversation()]) => {
    const s = renderWithStore(await setup(coaches, conversations), ({ repo }) => <CoachScreen repo={repo} id={id} />)
    await screen.findByRole('heading', { level: 2, name: 'Briefings' })
    return s
  }

  it('shows the coach, Start a conversation, Edit, what it uses and reads, and its conversations', async () => {
    await page(
      'networking',
      [],
      [
        aConversation({
          id: 'c1',
          title: 'Referral at Stripe',
          coach: 'networking',
          updatedAt: '2026-12-01T12:00:00Z'
        }),
        aConversation({ id: 'c2', title: 'Who do I know?', coach: 'networking', updatedAt: '2026-11-20T12:00:00Z' }),
        aConversation({ id: 'c3', title: 'Getting started', coach: 'career' })
      ]
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Networking coach' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'All coaches' }).getAttribute('href')).toBe('#/coaches')
    expect(screen.getByRole('link', { name: 'Start a conversation' }).getAttribute('href')).toBe(
      '#/c/new?coach=networking'
    )
    expect(screen.getByRole('link', { name: 'Edit' }).getAttribute('href')).toBe('#/coaches/networking/edit')
    const facts = document.querySelector('.coach-facts') as HTMLElement
    expect(within(facts).getByText('Profile, jobs, network, drafts')).toBeTruthy()
    expect(within(facts).getByText('Profile, jobs, network')).toBeTruthy()
    expect(within(facts).getByText(NOT_SCHEDULED)).toBeTruthy()
    const convs = screen.getByRole('region', { name: 'Conversations' })
    expect(
      within(convs)
        .getAllByRole('link')
        .map((l) => [l.textContent, l.getAttribute('href')])
    ).toEqual([
      ['Referral at Stripe', '#/c/c1'],
      ['Who do I know?', '#/c/c2']
    ])
    expect(within(convs).getByText('Last message Tue, Dec 1')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Set a schedule' }).getAttribute('href')).toBe('#/coaches/networking/edit')
  })

  it('says when there are no conversations, and shows the Career coach as always on', async () => {
    await page('career', [], [])
    expect(screen.getByText(NO_CONVERSATIONS)).toBeTruthy()
    expect(screen.getByText(ALWAYS_ON)).toBeTruthy()
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('turns the coach off from its page, and then offers no conversation with it', async () => {
    await page('interview')
    fireEvent.click(screen.getByRole('switch', { name: 'Interview coach' }))
    expect(await screen.findByText(TURN_ON_TO_TALK)).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Start a conversation' })).toBeNull()
  })

  it('opens a coach of the person’s own, with a schedule', async () => {
    await page('coach_1', [own(1, { schedule: { every: 'daily', time: '08:30' }, scheduledTaskId: 'task_1' })])
    expect(screen.getByRole('heading', { level: 1, name: 'Own coach 1' })).toBeTruthy()
    expect(screen.getByText('Every day 8:30 AM')).toBeTruthy()
    expect(screen.getByText('Interview prep, jobs')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Set a schedule' })).toBeNull()
  })

  it('says a schedule only asked for runs when CareerOS opens (#539)', async () => {
    await page('coach_1', [own(1, { schedule: { every: 'weekly', day: 1, time: '09:00' } })])
    expect(screen.getByText('Runs when you open CareerOS')).toBeTruthy()
    expect(screen.getByText('Mondays 9:00 AM')).toBeTruthy()
  })

  it('lists its briefings and the runs that left none, newest first, with no reason guessed (#538)', () =>
    onDec4(async () => {
      renderWithStore(await setup([SCHEDULED], [], [BRIEFED]), ({ repo }) => <CoachScreen repo={repo} id="coach_1" />)
      const section = await screen.findByRole('region', { name: 'Briefings' })
      const rows = [...section.querySelectorAll<HTMLElement>('.entry')]
      expect(rows.map((r) => r.textContent)).toEqual([
        expect.stringContaining('Mon, Nov 30'),
        expect.stringContaining('Mon, Nov 23')
      ])
      expect(within(rows[0]).getByText('New')).toBeTruthy()
      expect(within(rows[0]).getByText('1 next step')).toBeTruthy()
      expect(within(rows[1]).getByText('Didn’t run. It didn’t leave a reason.')).toBeTruthy()
      expect(within(section).queryByText(/No briefings yet/)).toBeNull()
    }))

  it('says when the coach is gone', async () => {
    renderWithStore(await setup(), ({ repo }) => <CoachScreen repo={repo} id="coach_gone" />)
    expect(await screen.findByRole('heading', { level: 1, name: COACH_GONE })).toBeTruthy()
  })
})
