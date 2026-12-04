import { LEARN_LIMITS } from '../runtime/limits'
import type { Id, LearningPath } from './types'

// A learning plan's fixed steps (#341). They live here, below the chat feature that shows them, because the format 4
// migration (migrations/learning.ts) writes them into the learning path each plan becomes (PRD v2.5 8.1, 11.2). The
// chat's copy and skill.ts re-export them, so there is one wording.

/** Companies as a short list: "Acme", "Acme and Globex", "Acme, Globex and Initech". */
export function listOf(names: string[]): string {
  const u = [...new Set(names)]
  if (u.length <= 1) return u[0] ?? ''
  return `${u.slice(0, -1).join(', ')} and ${u[u.length - 1]}`
}

export const planRead = (companies: string, one: boolean, gap: string) =>
  `Read how ${companies} ${one ? 'describes' : 'describe'} ${gap}, and write down the tasks it covers.`
export const THOSE_JOBS = 'the jobs that ask for it'
export const PLAN_DO =
  'Do one small piece of hands-on work that uses it, and note what you did and what got in the way.'
export const PLAN_DO_MORE = 'Take that work one step further, and note what you can do now that you couldn’t before.'
export const PLAN_WRITE =
  'Write down what you did in your own words, so you can add it to your profile and talk about it in an interview.'

/**
 * A learning plan's steps, by fixed templates: read the jobs' own words, do the work (one more week of it for each week
 * past three), then describe it. Two weeks folds the work and the writing into the last.
 */
export function planSteps(gap: string, companies: string[], weeks = 3): string[] {
  const names = [...new Set(companies)]
  const read = planRead(names.length ? listOf(names) : THOSE_JOBS, names.length === 1, gap)
  const n = Math.min(6, Math.max(2, Math.round(weeks)))
  if (n === 2) return [read, `${PLAN_DO} ${PLAN_WRITE}`]
  return [read, PLAN_DO, ...Array.from({ length: n - 3 }, () => PLAN_DO_MORE), PLAN_WRITE]
}

/** The hours a week, and each step's estimate, for a path made from a plan or a chat card. The person can change both. */
export const HOURS = 5

/** Clipped to `max` characters, at a space where there is one, with an ellipsis. */
function clip(text: string, max: number): string {
  const t = text.trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`
}

/** What a learning plan, or a chat card that offers one, holds: the gap, its jobs, its weeks and Claude's wording. */
export interface PathSeed {
  gap: string
  targetIds: Id[]
  weeks?: number
  wording?: (string | null)[]
  /** Weeks ticked, by their place. */
  done?: number[]
}

/**
 * The learning path a plan's seed becomes (PRD v2.5 8.1): one step a week, worded as the plan showed it (Claude's
 * checked wording where there is one, else the fixed step named for `companies`), HOURS hours a step and a week. Week 1
 * starts the day it was made. The format 4 migration and the chat's plan card both make paths this way.
 */
export function pathFrom(
  seed: PathSeed,
  companies: string[],
  at: { id: Id; at: string; updatedAt?: string; planId?: Id }
): LearningPath {
  const fixed = planSteps(seed.gap, companies, seed.weeks ?? 3)
  return {
    id: at.id,
    goal: clip(seed.gap, LEARN_LIMITS.goal),
    gap: clip(seed.gap, LEARN_LIMITS.gap),
    targetIds: seed.targetIds.slice(0, LEARN_LIMITS.linkedJobs),
    steps: fixed.map((step, i) => ({
      id: `s${i + 1}`,
      text: clip(seed.wording?.[i]?.trim() || step, LEARN_LIMITS.step),
      hours: HOURS,
      week: i + 1,
      done: !!seed.done?.includes(i)
    })),
    hoursPerWeek: HOURS,
    start: at.at.slice(0, 10),
    resources: [],
    ...(at.planId ? { planId: at.planId } : {}),
    addedAt: at.at,
    updatedAt: at.updatedAt ?? at.at
  }
}

/** The path with one step ticked or unticked, changed at `at`. */
export function tickStep(path: LearningPath, stepId: string, done: boolean, at: string): LearningPath {
  return { ...path, steps: path.steps.map((s) => (s.id === stepId ? { ...s, done } : s)), updatedAt: at }
}

/** The path made from this learning plan by the format 4 migration, if there is one: then the path is what counts. */
export const pathOfPlan = (paths: Iterable<LearningPath>, planId: Id): LearningPath | undefined => {
  for (const p of paths) if (p.planId === planId) return p
  return undefined
}
