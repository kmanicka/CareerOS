import { firstWeekPlan, type FirstWeekPlan } from '../../domain/firstWeek'
import { firstNinetySteps, hasStarted, type NinetyStep } from '../../domain/firstNinety'
import { pathOfPlan } from '../../model/learning'
import type {
  ConversationHead,
  FirstWeekItem,
  FitRead,
  Id,
  LearningPath,
  Plan,
  Rec,
  Source,
  Target
} from '../../model/types'
import {
  FIRST_90_KIND,
  FIRST_90_STEPS,
  first90Title,
  month,
  FIRST_WEEK,
  FIRST_WEEK_KIND,
  FIRST_WEEK_TITLE,
  FIRST_WEEK_WHY,
  PLAN_KIND,
  planTitle,
  proudAt,
  proudDone,
  week
} from './copy'
import { meanwhileFor, planSteps } from './skill'

// The plans (the First-week plan and learning plans), each its own document that a card in a conversation points at,
// so Today shows the same steps and ticks as the conversation, and a tick in either place is the same saved change.

/**
 * A learning plan's companies and its weeks (3 unless the plan says 2 to 6), each with its search step from the
 * person's own jobs: learning never replaces the search (#341). A week Claude worded, and code checked, uses that
 * wording; the rest use the fixed steps.
 */
export function planWeeks(
  card: { gap: string; targetIds: Id[]; weeks?: number; wording?: (string | null)[] },
  targets: Target[]
) {
  const byId = new Map(targets.map((t) => [t.id, t]))
  const companies = card.targetIds.flatMap((id) => {
    const t = byId.get(id)
    return t ? [t.company] : []
  })
  const steps = planSteps(card.gap, companies, card.weeks ?? 3)
  // Once the person has started a job they accepted, the search steps stop (#361).
  const meanwhile = hasStarted(targets) ? [] : meanwhileFor(targets, steps.length)
  return {
    companies,
    weeks: steps.map((step, i): { step: string; meanwhile?: string } => ({
      step: week(i + 1, card.wording?.[i] ?? step),
      ...(meanwhile[i] ? { meanwhile: meanwhile[i] } : {})
    }))
  }
}

/**
 * The search step for each of `weeks` weeks (week n at n - 1), from the person's own jobs: learning never replaces the
 * search (#341). None once the person has started a job they accepted (#361).
 */
export const searchSteps = (targets: Target[], weeks: number): string[] =>
  hasStarted(targets) ? [] : meanwhileFor(targets, weeks)

/**
 * A learning path's steps (#530), or some of them, as a checklist: "Week <n>. <step>", the first step of each week
 * with that week's search step.
 */
export function pathItems(path: LearningPath, targets: Target[], steps = path.steps) {
  const search = searchSteps(targets, Math.max(0, ...path.steps.map((s) => s.week)))
  const seen = new Set<number>()
  return steps.map((s) => {
    const first = !seen.has(s.week)
    seen.add(s.week)
    const meanwhile = first ? search[s.week - 1] : undefined
    return { id: s.id, label: week(s.week, s.text), done: s.done, ...(meanwhile ? { meanwhile } : {}) }
  })
}

/** One First 90 days step in words: Claude's checked wording if it has one, else the fixed step. */
function ninetyWords(s: NinetyStep): string {
  const f = FIRST_90_STEPS
  switch (s.id) {
    case 'learn':
      return s.about ? f.learn(s.about) : f.learnAny
    case 'gap-who':
    case 'gap-do':
    case 'strength':
      return f[s.id](s.about ?? '')
    default:
      return f[s.id]
  }
}

/**
 * The First 90 days steps for one accepted job (#361), each "Month <n>. <step>", drawn live from the job, its latest
 * fit read and the records. Code picks the steps; a step Claude worded, and code checked, uses that wording.
 */
export function ninetyItems(
  target: Target,
  fit: FitRead | undefined,
  records: Rec[],
  wording?: Record<string, string>
): { id: string; label: string }[] {
  return firstNinetySteps(target, fit, records).map((s) => ({
    id: s.id,
    label: month(s.month, wording?.[s.id] ?? ninetyWords(s))
  }))
}

/** A plan holds only if every week has its search step (#341): learning never replaces the search. */
export const keepsSearching = (weeks: { meanwhile?: string }[]) =>
  weeks.length > 0 && weeks.every((w) => !!w.meanwhile?.trim())

/**
 * The First-week plan's items in words, as the card and Today show them: "proud" names the most recent employer, and
 * an item the data shows done says why ("Your resume is in your profile.").
 */
export function firstWeekItems(plan: FirstWeekPlan) {
  const org = plan.role?.organization
  return plan.steps.map((s) => ({
    id: s.id,
    done: s.done,
    label: s.id === 'proud' && org ? proudAt(org) : FIRST_WEEK[s.id],
    why: s.why === 'proud' && org ? proudDone(org) : s.why && s.why !== 'proud' ? FIRST_WEEK_WHY[s.why] : undefined
  }))
}

/** What the First-week plan reads from the person's data. */
export interface PlanData {
  records: Rec[]
  sources: Pick<Source, 'kind'>[]
  targets: Target[]
  /** Each job's latest fit read, for a First 90 days plan's steps. */
  fits?: Map<Id, FitRead>
  /** Learning paths: a learning plan that became one (format 4) is shown as its path, not here (#530). */
  paths?: LearningPath[]
}

/** One plan, as Today lists it. Item ids are a First-week item, or a week's place. */
export interface WeekPlan {
  plan: Plan
  /** The conversation it was made in, if it is still there; else its title then, as it was deleted. */
  conversationId: Id | null
  conversationTitle: string
  kind: string
  title: string
  /** `why` is set on a First-week item the person's data shows done; it can't be unticked. */
  items: { id: string; label: string; meanwhile?: string; why?: string; done: boolean }[]
}

/** Every plan the person has not removed, oldest first, with the conversation it was made in. */
export function weekPlans(plans: Plan[], heads: ConversationHead[], data: PlanData): WeekPlan[] {
  const { targets } = data
  const live = new Map(heads.map((h) => [h.id, h]))
  return (
    [...plans]
      .filter((p) => !p.removed)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : 1))
      // An outreach plan (#357) is one step at a time on its own card, never a list of weeks on Today.
      .flatMap((plan): WeekPlan[] => {
        const head = plan.madeIn ? live.get(plan.madeIn.id) : undefined
        const at = {
          plan,
          conversationId: head?.id ?? null,
          conversationTitle: head?.title ?? plan.madeIn?.title ?? ''
        }
        if (plan.kind === 'outreach') return []
        if (plan.kind === 'learning' && pathOfPlan(data.paths ?? [], plan.id)) return []
        if (plan.kind === 'first-90') {
          const t = targets.find((x) => x.id === plan.targetIds[0])
          if (!t) return []
          return [
            {
              ...at,
              kind: FIRST_90_KIND,
              title: first90Title(t.company),
              items: ninetyItems(t, data.fits?.get(t.id), data.records, plan.wording).map((it) => ({
                ...it,
                done: plan.done.includes(it.id)
              }))
            }
          ]
        }
        if (plan.kind === 'first-week')
          return [
            {
              ...at,
              kind: FIRST_WEEK_KIND,
              title: FIRST_WEEK_TITLE,
              items: firstWeekItems(firstWeekPlan({ ...data, done: plan.done }))
            }
          ]
        return [
          {
            ...at,
            kind: PLAN_KIND,
            title: planTitle(plan.gap, plan.weeks),
            items: planWeeks(plan, targets).weeks.map((w, i) => ({
              id: String(i),
              label: w.step,
              meanwhile: w.meanwhile,
              done: plan.done.includes(i)
            }))
          }
        ]
      })
  )
}

/** The plan with one item ticked or unticked, changed at `at`. */
export function tickPlan(plan: Plan, item: string, done: boolean, at: string): Plan {
  if (plan.kind === 'first-week') {
    const rest = plan.done.filter((d) => d !== item)
    return { ...plan, done: done ? [...rest, item as FirstWeekItem] : rest, updatedAt: at }
  }
  if (plan.kind === 'outreach' || plan.kind === 'first-90') {
    const rest = plan.done.filter((d) => d !== item)
    return { ...plan, done: done ? [...rest, item] : rest, updatedAt: at }
  }
  const step = Number(item)
  const rest = plan.done.filter((d) => d !== step)
  return { ...plan, done: done ? [...rest, step].sort() : rest, updatedAt: at }
}
