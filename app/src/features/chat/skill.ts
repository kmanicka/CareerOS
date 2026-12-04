import { CAPABILITIES } from '../../workflows/capabilities'
import type { GapsView } from '../../domain/gaps'
import { titleOf } from '../../domain/targets'
import type { Direction, EligibilityAnswer, FitRead, Id, Rec, Target } from '../../model/types'
import {
  MEANWHILE_FOLLOW,
  MEANWHILE_LOOK,
  MEANWHILE_WHO,
  meanwhileApply,
  meanwhileContact,
  meanwhileFollow,
  meanwhileWho
} from './copy'

// The Skill coach's ground (docs/specs/skills.md): gaps across every saved job, what kind each gap is, and learning
// plans that keep the search going. The gaps themselves are the gapsAcrossJobs capability (ai/capabilities.ts, over
// domain/gaps.ts). None of it asks Claude, and nothing here names a course, a provider or a link.

export type { Gap } from '../../domain/gaps'

/** Gaps across jobs, through the gapsAcrossJobs capability. */
export const gapsAcross = (
  targets: Target[],
  fits: Map<Id, FitRead>,
  records: Rec[],
  answers: EligibilityAnswer[],
  direction?: Direction | null
): GapsView => CAPABILITIES.gapsAcrossJobs.run({ targets, fits, records, answers, direction })

// The plan's fixed steps live in model/learning.ts, which the format 4 migration also reads.
export { listOf, planSteps } from '../../model/learning'

const CLOSED = new Set(['Accepted', 'Declined', 'Rejected', 'Withdrawn', 'Skipped'])

/**
 * The search step for each week of a plan, from the person's own jobs: apply to one, ask who people know at one (the
 * contact the person added, if any), and follow up on one applied to. With no such job, a fixed step of the same kind.
 */
export function meanwhileSteps(targets: Target[]): [string, string, string] {
  return meanwhileFor(targets, 3) as [string, string, string]
}

/** The search step for each of `n` weeks: who you know, apply, follow up, then apply and follow up in turn (#341). */
export function meanwhileFor(targets: Target[], n: number): string[] {
  const [who, apply, follow] = baseMeanwhile(targets)
  return Array.from({ length: n }, (_, i) => (i === 0 ? who : i % 2 === 1 ? apply : follow))
}

function baseMeanwhile(targets: Target[]): [string, string, string] {
  const jobs = [...targets].filter((t) => !CLOSED.has(t.status)).sort((a, b) => a.addedAt.localeCompare(b.addedAt))
  const toApply = jobs.filter((t) => t.status === 'To apply' && t.tier !== 4)
  const apply = toApply[0]
  const contact = jobs.find((t) => t.contact?.trim())
  const applied = jobs.find((t) => t.status === 'Applied')
  // The way in first (principle 7, #211): who you know at a company comes the week before applying there.
  const first = contact ?? apply
  return [
    contact?.contact
      ? meanwhileContact(contact.contact.trim(), contact.company)
      : first
        ? meanwhileWho(first.company)
        : MEANWHILE_WHO,
    apply ? meanwhileApply(titleOf(apply)) : MEANWHILE_LOOK,
    applied ? meanwhileFollow(applied.company) : MEANWHILE_FOLLOW
  ]
}

// Fixed phrases that ask what to learn. Nothing beyond these is understood: other questions get the honest reply.
const LEARNING =
  /\bwhat (?:should|do|can|could) i (?:learn|study)\b|\bwhat to learn\b|\blearn first\b|\blearning plan\b|\bskill gaps?\b|\bgaps across\b|\bwhich skills? (?:should|do) i\b|\bwhat skills? (?:should|do) i\b/i

/** True when the person's own words ask what to learn, by a fixed phrase. */
export const asksAboutLearning = (text: string) => LEARNING.test(text)
