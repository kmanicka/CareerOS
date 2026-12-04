// A scheduled coach's runs (#538, PRD v2.5 9.3, 9.4): which runs left a briefing, which didn't, when From Claude says
// so (and stops after three in a row), and Since last time from the activity log.
import { describe, expect, it } from 'vitest'
import type { Activity, Coach } from '../model/types'
import { doubled, dueOnOpen, dueRows, missedToSay, periodBefore, runsOf, sinceLastTime } from './briefings'

// Local times: a Monday 9:00 schedule, set up the Sunday before Nov 9.
const at = (d: number, h = 9, m = 0) => new Date(2026, 10, d, h, m)
const iso = (d: number, h = 9, m = 0) => at(d, h, m).toISOString()
const COACH = {
  id: 'networking',
  enabled: true,
  schedule: { every: 'weekly' as const, day: 1, time: '09:00' },
  scheduledTaskId: 'careeros-networking',
  updatedAt: iso(8)
} satisfies Pick<Coach, 'id' | 'enabled' | 'schedule' | 'scheduledTaskId' | 'updatedAt'>
const brief = (d: number, h = 9, m = 4) => ({ at: iso(d, h, m), coach: 'networking' })

describe('a scheduled coach’s runs', () => {
  it('match each Monday to a briefing written after it and before the next', () => {
    // Nov 9, 16 and 23 are Mondays; the Nov 16 run happened at 14:30, when the desktop app opened.
    const r = runsOf(COACH, [brief(9), brief(16, 14, 30), brief(23)], {}, at(24))
    expect(r).toEqual({ last: iso(23, 9, 4), missed: [], streak: 0 })
  })

  it('a run with no briefing is missed only an hour after its time, and counts in a row', () => {
    expect(runsOf(COACH, [brief(9)], {}, at(16, 9, 30)).missed).toEqual([])
    const r = runsOf(COACH, [brief(9)], {}, at(23, 11))
    expect(r.missed).toEqual([at(16), at(23)])
    expect(r.streak).toBe(2)
    // One that came back resets the streak, and an earlier miss stays listed.
    expect(runsOf(COACH, [brief(23)], {}, at(24)).streak).toBe(0)
    expect(runsOf(COACH, [brief(23)], {}, at(24)).missed).toEqual([at(9), at(16)])
  })

  it('daily runs, and only those since the schedule was written back', () => {
    const daily = { ...COACH, schedule: { every: 'daily' as const, time: '07:00' }, updatedAt: iso(20, 12) }
    expect(runsOf(daily, [brief(21, 7)], {}, at(23, 10)).missed).toEqual([at(22, 7), at(23, 7)])
  })

  it('has none for a coach not scheduled by Claude, turned off, or on a break', () => {
    const now = at(30, 12)
    expect(runsOf({ ...COACH, scheduledTaskId: undefined }, [], {}, now).missed).toEqual([])
    expect(runsOf({ ...COACH, enabled: false }, [], {}, now).missed).toEqual([])
    expect(runsOf(COACH, [], { breakUntil: 'open' }, now).missed).toEqual([])
    // A run during a break that is over, or before the day the person came back, writes nothing: not missed.
    expect(runsOf(COACH, [], { breakUntil: '2026-11-20' }, now).missed).toEqual([at(23), at(30)])
    expect(runsOf(COACH, [], { backFrom: '2026-11-23' }, now).missed).toEqual([at(23), at(30)])
  })

  it('a briefing a few minutes early still counts; one from another coach doesn’t', () => {
    expect(runsOf(COACH, [brief(16, 8, 50)], {}, at(16, 12)).missed).toEqual([at(9)])
    expect(runsOf(COACH, [{ ...brief(16), coach: 'career' }], {}, at(16, 12)).missed).toEqual([at(9), at(16)])
  })
})

describe('what From Claude says about missed runs', () => {
  it('the newest, until Not now; a new miss after it shows again', () => {
    const r = runsOf(COACH, [brief(9)], {}, at(16, 12))
    expect(missedToSay(r, undefined)).toEqual(at(16))
    expect(missedToSay(r, iso(16, 12))).toBeNull()
    const later = runsOf(COACH, [brief(9)], {}, at(23, 12))
    expect(missedToSay(later, iso(16, 12))).toEqual(at(23))
  })

  it('after three in a row and Not now, nothing more until a run leaves a briefing', () => {
    const three = runsOf(COACH, [], {}, at(23, 12))
    expect(three.streak).toBe(3)
    expect(missedToSay(three, undefined)).toEqual(at(23))
    const four = runsOf(COACH, [], {}, at(30, 12))
    expect(missedToSay(four, iso(23, 12))).toBeNull()
    // Two misses seen, then a third: it is said once more.
    expect(missedToSay(three, iso(16, 12))).toEqual(at(23))
  })

  it('nothing once the latest run left a briefing', () => {
    expect(missedToSay(runsOf(COACH, [brief(23)], {}, at(24)), undefined)).toBeNull()
  })
})

describe('Since last time', () => {
  const e = (day: number, kind: Activity['kind'], id: string, extra: Partial<Activity> = {}): Activity => ({
    at: iso(day, 12),
    kind,
    ref: { collection: kind.startsWith('job') ? 'targets' : kind.startsWith('fact') ? 'records' : 'plans', id },
    ...extra
  })
  const log = [
    e(15, 'job-added', 't_old'),
    e(17, 'job-added', 't_1'),
    e(17, 'job-added', 't_2'),
    e(18, 'job-status', 't_1', { from: 'To apply', to: 'Applied' }),
    e(19, 'job-status', 't_1', { from: 'Applied', to: 'Interviewing' }),
    e(19, 'fact-confirmed', 'r_1'),
    e(20, 'fact-confirmed', 'r_1'),
    e(20, 'plan-step-done', 'p_1', { ref: { collection: 'plans', id: 'p_1', part: 'resume' } }),
    e(20, 'job-added', 't_seed', { seeded: true }),
    e(24, 'job-added', 't_after')
  ]

  it('counts what changed between two briefings, with each job’s stage now; ids and counts only', () => {
    const s = sinceLastTime(log, [{ addedAt: iso(18) }, { addedAt: iso(10) }], iso(16, 9, 4), iso(23, 9, 4))
    expect(s).toEqual({ saved: 2, moved: [{ id: 't_1', to: 'Interviewing' }], confirmed: 1, steps: 1, logged: 1 })
  })

  it('a first briefing looks one run back', () => {
    expect(periodBefore(COACH.schedule, iso(23))).toBe(iso(16))
    expect(periodBefore({ every: 'daily', time: '07:00' }, iso(23))).toBe(iso(22))
  })
})

describe('briefings on open (#539)', () => {
  const OWN = { ...COACH, scheduledTaskId: undefined }

  it('a schedule Claude hasn’t set up is due from its time, until a briefing comes for that run', () => {
    expect(dueOnOpen(OWN, [brief(9)], {}, at(16, 8, 59))).toBeNull()
    expect(dueOnOpen(OWN, [brief(9)], {}, at(16, 9, 0))).toEqual(at(16))
    // Only the latest run: Nov 16 and 23 left none, but one briefing is made, for Nov 23.
    expect(dueOnOpen(OWN, [brief(9)], {}, at(25))).toEqual(at(23))
    expect(dueOnOpen(OWN, [brief(23, 14)], {}, at(25))).toBeNull()
  })

  it('one Claude scheduled waits an hour for its own run first', () => {
    expect(dueOnOpen(COACH, [brief(9)], {}, at(16, 9, 30))).toBeNull()
    expect(dueOnOpen(COACH, [brief(9)], {}, at(16, 10, 1))).toEqual(at(16))
  })

  it('none for a coach that is off, unscheduled, on a break, or before its schedule was saved', () => {
    const now = at(30, 12)
    expect(dueOnOpen({ ...OWN, enabled: false }, [], {}, now)).toBeNull()
    expect(dueOnOpen({ ...OWN, schedule: undefined }, [], {}, now)).toBeNull()
    expect(dueOnOpen(OWN, [], { breakUntil: '2026-12-01' }, now)).toBeNull()
    expect(dueOnOpen({ ...OWN, updatedAt: iso(30, 10) }, [], {}, now)).toBeNull()
  })

  it('a briefing made on open and a scheduled one for the same run: one stays', () => {
    const made = { id: 'open-1', at: iso(23, 12), coach: 'networking', via: 'open' }
    const late = { id: 'sched-1', at: iso(24, 8), coach: 'networking', via: 'schedule' }
    const next = { id: 'sched-2', at: iso(30, 9, 4), coach: 'networking', via: 'schedule' }
    expect(doubled(COACH, [made, late, next])).toEqual(['open-1'])
    expect(doubled(COACH, [{ ...made, accepted: { at: iso(23, 13) } }, late])).toEqual(['sched-1'])
    expect(doubled(COACH, [made, next])).toEqual([])
    expect(doubled(COACH, [late, { ...late, id: 'sched-3' }])).toEqual([])
  })
})

describe('a briefing’s Due rows, by code', () => {
  const contacts = [
    { id: 'c_soon', nextStep: { text: 'Ask', due: '2026-11-25' } },
    { id: 'c_late', nextStep: { text: 'Ask', due: '2026-12-05' } },
    { id: 'c_past', nextStep: { text: 'Ask', due: '2026-11-20' } },
    { id: 'c_none' }
  ]
  const targets = [
    { id: 't_int', status: 'Interviewing' as const, dueOn: '2026-11-27' },
    { id: 't_offer', status: 'Offer' as const, dueOn: '2026-11-24' },
    { id: 't_applied', status: 'Applied' as const, dueOn: '2026-11-24' }
  ]

  it('follow-ups, interviews and offers’ deadlines in the next 7 days, soonest first, as far as the coach reads', () => {
    expect(dueRows(['network', 'jobs'], targets, contacts, '2026-11-23')).toEqual([
      { kind: 'deadline', targetId: 't_offer', date: '2026-11-24' },
      { kind: 'follow-up', contactId: 'c_soon', date: '2026-11-25' },
      { kind: 'interview', targetId: 't_int', date: '2026-11-27' }
    ])
    expect(dueRows(['network'], targets, contacts, '2026-11-23').map((r) => r.kind)).toEqual(['follow-up'])
    expect(dueRows(['profile'], targets, contacts, '2026-11-23')).toEqual([])
  })
})
