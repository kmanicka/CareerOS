import type { Activity, Coach, Contact, Id, InboxItem, Interaction, Prefs, Status, Target } from '../model/types'
import { INBOX_LIMITS } from '../runtime/limits'
import { daysBetween, localDay } from './days'
import { onBreak } from './pace'

// A scheduled coach's runs (PRD v2.5 9.3, 9.4, #538): which runs left a briefing, which didn't, and what changed since
// the last one, from the activity log. The app can't see a scheduled task's output, so a run that left no briefing is
// all it knows: no reason is ever guessed.

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
/** A run counts as missed this long after its time: runs start a few minutes late. */
const MISSED_AFTER = 60 * MINUTE
/** Runs are checked this far back: the inbox clears briefings no one accepted after 30 days. */
const LOOK_BACK = 28 * DAY
/** A briefing up to this long before its run's time still counts for it, as clocks differ. */
const EARLY = 15 * MINUTE
/** After this many missed runs in a row, From Claude stops saying so until a run leaves a briefing (PRD v2.5 9.4). */
export const MISSED_IN_A_ROW = 3

type Schedule = NonNullable<Coach['schedule']>

/** The run after `t`: a day or a week later, in local time. */
const after = (s: Schedule, t: Date) => {
  const d = new Date(t)
  d.setDate(d.getDate() + (s.every === 'daily' ? 1 : 7))
  return d
}

/** A schedule's run times after `from` and up to `to`, in local time, oldest first. */
function runsBetween(s: Schedule, from: Date, to: Date): Date[] {
  const [h, m] = s.time.split(':').map(Number)
  const at = new Date(from)
  at.setHours(h, m, 0, 0)
  const out: Date[] = []
  for (; at <= to; at.setDate(at.getDate() + 1))
    if (at > from && (s.every === 'daily' || at.getDay() === s.day)) out.push(new Date(at))
  return out
}

/** Local midnight after a 'YYYY-MM-DD' day, or 0. */
const dayAfter = (day: string | undefined) => {
  const t = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T00:00:00`) : null
  if (!t || Number.isNaN(t.getTime())) return 0
  t.setDate(t.getDate() + 1)
  return t.getTime()
}

/** When a coach's briefings came, in ms, oldest first. */
const timesOf = (id: string, briefings: readonly { at: string; coach?: string }[]) =>
  briefings
    .filter((b) => b.coach === id)
    .map((b) => Date.parse(b.at))
    .filter(Number.isFinite)
    .sort((a, b) => a - b)

/** Whether a briefing at one of `times` (ms) is the run at `t`'s: written after it, and before the next run. */
const meets = (s: Schedule, t: Date, times: readonly number[]) =>
  times.some((b) => b >= t.getTime() - EARLY && b < after(s, t).getTime() - EARLY)

/** Runs count from the latest of: the schedule written (`updatedAt`), LOOK_BACK, the day before coming back, a break's end. */
const firstFrom = (coach: Pick<Coach, 'updatedAt'>, prefs: Pick<Prefs, 'breakUntil' | 'backFrom'>, now: Date) =>
  new Date(
    Math.max(
      Date.parse(coach.updatedAt) || 0,
      now.getTime() - LOOK_BACK,
      dayAfter(prefs.backFrom) - DAY,
      prefs.breakUntil === 'open' ? 0 : dayAfter(prefs.breakUntil)
    )
  )

export interface Runs {
  /** When the coach's newest briefing came, ISO. */
  last?: string
  /** Its runs that left no briefing, oldest first. */
  missed: Date[]
  /** How many of its latest runs in a row left none. */
  streak: number
}

/**
 * A coach's briefings and runs. Only a coach Claude scheduled (schedule and task id) and that is on has runs; none
 * count before the schedule was written back (its `updatedAt`), on a break, or before the day the person came back.
 */
export function runsOf(
  coach: Pick<Coach, 'id' | 'schedule' | 'scheduledTaskId' | 'enabled' | 'updatedAt'>,
  briefings: readonly { at: string; coach?: string }[],
  prefs: Pick<Prefs, 'breakUntil' | 'backFrom'>,
  now: Date
): Runs {
  const mine = timesOf(coach.id, briefings)
  const last = mine.length ? new Date(mine[mine.length - 1]).toISOString() : undefined
  const s = coach.schedule
  if (!s || !coach.scheduledTaskId || !coach.enabled || onBreak(prefs, localDay(now)))
    return { last, missed: [], streak: 0 }
  const runs = runsBetween(s, firstFrom(coach, prefs, now), new Date(now.getTime() - MISSED_AFTER))
  const met = runs.map((t) => meets(s, t, mine))
  let streak = 0
  while (streak < met.length && !met[met.length - 1 - streak]) streak++
  return { last, missed: runs.filter((_, i) => !met[i]), streak }
}

/**
 * The missed run From Claude says something about, or null: the newest one, unless the person said Not now after it
 * (`seen`, ISO). After MISSED_IN_A_ROW in a row, once seen, nothing more is said until a run leaves a briefing.
 */
export function missedToSay(runs: Runs, seen: string | undefined): Date | null {
  const newest = runs.missed[runs.missed.length - 1]
  if (!newest || runs.streak === 0) return null
  const ack = seen ? Date.parse(seen) : 0
  if (
    runs.streak >= MISSED_IN_A_ROW &&
    ack >= runs.missed[runs.missed.length - runs.streak + MISSED_IN_A_ROW - 1].getTime()
  )
    return null
  return newest.getTime() > ack ? newest : null
}

/** What changed between two briefings, from the activity log and the interactions log: counts and ids only. */
export interface Since {
  saved: number
  /** Each job whose stage moved, by id, with the stage it is at now. */
  moved: { id: Id; to: Status }[]
  confirmed: number
  steps: number
  logged: number
}

/** What changed after `from` and up to `to` (ISO), for a briefing's Since last time. Seeded entries don't count. */
export function sinceLastTime(
  log: readonly Activity[],
  interactions: readonly Pick<Interaction, 'addedAt'>[],
  from: string,
  to: string
): Since {
  const within = (at: string) => at > from && at <= to
  const moved = new Map<Id, Status>()
  const facts = new Set<Id>()
  let saved = 0
  let steps = 0
  for (const e of log) {
    if (e.seeded || !within(e.at)) continue
    if (e.kind === 'job-added') saved++
    else if (e.kind === 'job-status' && e.to) moved.set(e.ref.id, e.to as Status)
    else if (e.kind === 'fact-confirmed') facts.add(e.ref.id)
    else if (e.kind === 'plan-step-done') steps++
  }
  return {
    saved,
    moved: [...moved].map(([id, to]) => ({ id, to })),
    confirmed: facts.size,
    steps,
    logged: interactions.filter((i) => within(i.addedAt)).length
  }
}

/** When the run before a briefing was due: a day or a week before it, for a coach's first briefing. */
export function periodBefore(s: Schedule | undefined, at: string): string {
  const d = new Date(at)
  d.setDate(d.getDate() - (s?.every === 'daily' ? 1 : 7))
  return d.toISOString()
}

/**
 * The run CareerOS makes a briefing for when it opens (PRD v2.5 9.5, #539), or null: the coach's latest run that has
 * come and left no briefing. A schedule Claude hasn't set up (no task id) runs only this way, from its time; one Claude
 * scheduled gets MISSED_AFTER first, for its own run. None for a coach that is off, or on a break.
 */
export function dueOnOpen(
  coach: Pick<Coach, 'id' | 'schedule' | 'scheduledTaskId' | 'enabled' | 'updatedAt'>,
  briefings: readonly { at: string; coach?: string }[],
  prefs: Pick<Prefs, 'breakUntil' | 'backFrom'>,
  now: Date
): Date | null {
  const s = coach.schedule
  if (!s || !coach.enabled || onBreak(prefs, localDay(now))) return null
  const wait = coach.scheduledTaskId ? MISSED_AFTER : 0
  const t = runsBetween(s, firstFrom(coach, prefs, now), new Date(now.getTime() - wait)).at(-1)
  return t && !meets(s, t, timesOf(coach.id, briefings)) ? t : null
}

/**
 * Briefings that double up on one run (#539): CareerOS made one on open, and the coach's own scheduled run wrote one
 * later. One stays: the one made on open if the person marked it Done, else the scheduled one. Gives the ids to delete.
 */
export function doubled(
  coach: Pick<Coach, 'id' | 'schedule'>,
  briefings: readonly { id: Id; at: string; coach?: string; via: string; accepted?: unknown }[]
): Id[] {
  const s = coach.schedule
  if (!s) return []
  const runs = new Map<number, typeof briefings>()
  for (const b of briefings) {
    const at = Date.parse(b.at)
    if (b.coach !== coach.id || !Number.isFinite(at)) continue
    const t =
      runsBetween(s, new Date(at - 8 * DAY), new Date(at + EARLY))
        .at(-1)
        ?.getTime() ?? 0
    runs.set(t, [...(runs.get(t) ?? []), b])
  }
  return [...runs.values()].flatMap((run) => {
    if (run.length < 2 || !run.some((b) => b.via === 'open')) return []
    const keep = run.find((b) => b.via === 'open' && b.accepted) ?? run.find((b) => b.via !== 'open') ?? run[0]
    return run.filter((b) => b !== keep && (b.via === 'open' || keep.via === 'open')).map((b) => b.id)
  })
}

type Due = Extract<InboxItem, { kind: 'briefing' }>['due'][number]
/** How far ahead a briefing's Due looks (PRD v2.5 9.3). */
const DUE_DAYS = 7
/** The stages whose day (`dueOn`) is an interview. */
const INTERVIEWS: readonly Status[] = ['Recruiter screen', 'Interviewing']

/**
 * A briefing's Due rows, by code (#539): contacts' follow-ups (when the coach reads network), and saved jobs' interview
 * days and offers' decide-by days (when it reads jobs), from today to DUE_DAYS ahead, soonest first.
 */
export function dueRows(
  reads: readonly string[],
  targets: readonly Pick<Target, 'id' | 'status' | 'dueOn'>[],
  contacts: readonly Pick<Contact, 'id' | 'nextStep'>[],
  today: string
): Due[] {
  const soon = (day: string | undefined): day is string => {
    const n = day ? daysBetween(today, day) : undefined
    return n !== undefined && n >= 0 && n <= DUE_DAYS
  }
  const rows: Due[] = []
  if (reads.includes('network'))
    for (const c of contacts) {
      const date = c.nextStep?.due
      if (soon(date)) rows.push({ kind: 'follow-up', contactId: c.id, date })
    }
  if (reads.includes('jobs'))
    for (const t of targets) {
      const kind = t.status === 'Offer' ? 'deadline' : INTERVIEWS.includes(t.status) ? 'interview' : null
      const date = t.dueOn
      if (kind && soon(date)) rows.push({ kind, targetId: t.id, date })
    }
  return rows.sort((a, b) => a.date.localeCompare(b.date)).slice(0, INBOX_LIMITS.rows)
}
