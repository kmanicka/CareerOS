import { MAX_LEARNING_PATHS } from '../../runtime/limits'
import { pathFrom } from '../learning'
import type { Repo } from '../repo'
import type { LearningPath, Plan } from '../types'

// Migration step `4-learning-paths` (docs/specs/model.md "Learning", PRD v2.5 8.1, 11.2): each learning plan becomes a
// learning path. A plan had one step a week and no hours, so each week becomes one step of HOURS hours, at HOURS a week.
// The plan is kept as it was: steps add and never destroy.

export { HOURS } from '../learning'

type LearningPlan = Extract<Plan, { kind: 'learning' }>

/** The id of the path a plan becomes: the same on every run, so a run that stops partway and runs again ends the same. */
const pathIdOf = (planId: string) => `path_${planId}`

/**
 * The path a learning plan becomes. Its weeks are its steps, worded as the plan showed them: Claude's checked wording
 * where the plan has one, else the fixed step named for `companies` (the companies of its jobs, as the plan drew them).
 * Ticked weeks stay ticked. Week 1 starts the day the plan was made.
 */
export const pathFromPlan = (plan: LearningPlan, companies: string[]): LearningPath =>
  pathFrom(plan, companies, { id: pathIdOf(plan.id), at: plan.createdAt, updatedAt: plan.updatedAt, planId: plan.id })

/**
 * The step. Every learning plan the person hasn't removed, oldest first, becomes a path, unless its path is there
 * already; past MAX_LEARNING_PATHS the newest wait as plans.
 */
export async function plansToPaths(repo: Repo): Promise<void> {
  const plans = (await repo.plans.all())
    .filter((p): p is LearningPlan => p.kind === 'learning' && !p.removed && !!p.gap.trim())
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : 1))
  if (!plans.length) return
  const have = new Set((await repo.learningPaths.all()).map((p) => p.id))
  const room = MAX_LEARNING_PATHS - have.size
  const todo = plans.filter((p) => !have.has(pathIdOf(p.id))).slice(0, Math.max(0, room))
  if (!todo.length) return
  const company = new Map((await repo.targets.all()).map((t) => [t.id, t.company]))
  for (const plan of todo) {
    const companies = plan.targetIds.flatMap((id) => company.get(id) ?? [])
    await repo.learningPaths.put(pathFromPlan(plan, companies))
  }
}
