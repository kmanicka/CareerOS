import { HOURS } from '../model/learning'
import type { FitRead, Id, LearningPath, Status, Target } from '../model/types'
import { gapKey, needsRole, type Gap } from './gaps'
import { pathDone, pathFigures } from './paths'

// What to learn next (PRD v2.5 8.3, #532). Code ranks the topics from the gaps across the person's saved jobs
// (domain/gaps.ts) by how many open jobs ask for each, weighted by stage; how big the gap is in their fit reads; and how
// long it takes at the person's hours a week. Claude only puts the top three in plain words (ai/tasks/explainTopics.ts).
// Topics only: nothing here names a course, a provider or a link.

/** A job at these stages counts twice: it is the nearest. Closed jobs don't count. */
const NEAR: ReadonlySet<Status> = new Set(['Recruiter screen', 'Interviewing', 'Offer'])
const CLOSED: ReadonlySet<Status> = new Set(['Accepted', 'Declined', 'Rejected', 'Withdrawn', 'Skipped'])

/** One job that asks for a topic, as code read it. */
interface Asker {
  targetId: Id
  must: boolean
  /** The fit read found it new to the person (else partly met). */
  fresh: boolean
  near: boolean
}

export interface Topic {
  key: string
  /** The requirement's words, from the first job that asked. */
  text: string
  askers: Asker[]
  /** Open saved jobs with a fit read: "of <n>". */
  of: number
  /** Hours to learn it: the path's hours left, or the hours of the path Make a path would make. */
  hours: number
  /** Weeks at the person's hours a week. */
  weeks: number
  /** The plan's weeks for Make a path (2 when every read found it partly met, else 3). */
  planWeeks: number
  /** The path in progress for it. */
  pathId?: Id
  score: number
}

export interface LearnNextInput {
  gaps: Gap[]
  targets: Target[]
  fits: Map<Id, FitRead>
  paths: LearningPath[]
  hoursPerWeek: number
  today: string
}

/** The person's hours a week: the newest path in progress's, else the newest path's, else the default. */
export function hoursPerWeekOf(paths: LearningPath[]): number {
  const newest = [...paths].sort((a, b) => b.addedAt.localeCompare(a.addedAt))
  return (newest.find((p) => !pathDone(p)) ?? newest[0])?.hoursPerWeek ?? HOURS
}

/** How one open job asks for the gap: as a must-have or not, and whether its read found it new or partly met. */
function askerOf(t: Target, fit: FitRead | undefined, key: string): Asker | null {
  if (!fit || CLOSED.has(t.status)) return null
  const reqs = new Map(t.requirements.filter((r) => gapKey(r.text) === key).map((r) => [r.id, r]))
  const items = fit.items.filter((i) => reqs.has(i.requirementId) && (i.result === 'new' || i.result === 'partly'))
  if (!items.length) return null
  return {
    targetId: t.id,
    must: items.some((i) => reqs.get(i.requirementId)!.tier !== 'listed'),
    fresh: items.some((i) => i.result === 'new'),
    near: NEAR.has(t.status)
  }
}

/**
 * The topics worth learning, best first. A candidate is a gap learnable in weeks, or one with related work that needs
 * no time in a role, or one with a path in progress; a gap whose path is done is left out. Its score is the jobs asking
 * (a must-have counts 2, a nice-to-have 1, twice at a near stage) times the gap's size (new 2, partly met 1, averaged)
 * over the weeks it takes. Ties keep the gaps' order.
 */
export function learnNext({ gaps, targets, fits, paths, hoursPerWeek, today }: LearnNextInput): Topic[] {
  const byId = new Map(targets.map((t) => [t.id, t]))
  const of = targets.filter((t) => !CLOSED.has(t.status) && fits.has(t.id)).length
  const perWeek = Math.max(1, hoursPerWeek)
  const out: (Topic & { i: number })[] = []
  gaps.forEach((g, i) => {
    const mine = paths.filter((p) => !!p.gap && gapKey(p.gap) === g.key)
    const path = mine.find((p) => !pathDone(p))
    if (!path && mine.length) return
    if (!path && g.kind !== 'learnable' && !(g.kind === 'related' && !needsRole(g.text))) return
    const askers = g.targetIds.flatMap((id) => {
      const t = byId.get(id)
      return (t && askerOf(t, fits.get(id), g.key)) || []
    })
    if (!askers.length) return
    const planWeeks = askers.some((a) => a.fresh) ? 3 : 2
    const hours = path ? pathFigures(path, today).hoursLeft : planWeeks * HOURS
    const weeks = Math.max(1, Math.ceil(hours / perWeek))
    const ask = askers.reduce((n, a) => n + (a.must ? 2 : 1) * (a.near ? 2 : 1), 0)
    const size = askers.reduce((n, a) => n + (a.fresh ? 2 : 1), 0) / askers.length
    out.push({
      key: g.key,
      text: g.text,
      askers,
      of,
      hours,
      weeks,
      planWeeks,
      ...(path ? { pathId: path.id } : {}),
      score: (ask * size) / weeks,
      i
    })
  })
  return out.sort((a, b) => b.score - a.score || a.i - b.i).map(({ i: _i, ...t }) => (void _i, t))
}

/** A topic as Claude is given it: its words (the postings'), the jobs asking by company and stage, and code's figures. */
export interface TopicSeen {
  key: string
  topic: string
  jobs: { company: string; stage: Status; must: boolean; fresh: boolean }[]
  of: number
  hours: number
  weeks: number
  hoursPerWeek: number
  pathInProgress: boolean
}

export function topicsSeen(topics: Topic[], targets: Target[], hoursPerWeek: number): TopicSeen[] {
  const byId = new Map(targets.map((t) => [t.id, t]))
  return topics.map((t) => ({
    key: t.key,
    topic: t.text,
    jobs: t.askers.flatMap((a) => {
      const job = byId.get(a.targetId)
      return job ? [{ company: job.company, stage: job.status, must: a.must, fresh: a.fresh }] : []
    }),
    of: t.of,
    hours: t.hours,
    weeks: t.weeks,
    hoursPerWeek,
    pathInProgress: !!t.pathId
  }))
}
