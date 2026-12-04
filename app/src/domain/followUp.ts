import type { Target } from '../model/types'
import { daysBetween } from './days'

/** Days after applying (or after the status last changed to Applied) before a follow-up is due. */
const FOLLOW_UP_DAYS = 7
/** Days after the person copied a note for a job still to apply for before Today offers a follow-up (#210). */
export const COPIED_FOLLOW_UP_DAYS = 5

/**
 * Whether a job applied to is due a follow-up on `today` ('YYYY-MM-DD'): the day the person set has come, or, with no
 * day set, a week has passed since they applied, or the day they applied isn't known. Today and the job conversation
 * use this, so they agree.
 */
export function followUpDue(t: Target, today: string): boolean {
  if (t.status !== 'Applied') return false
  const left = daysBetween(today, t.dueOn ?? '')
  if (left !== undefined) return left <= 0
  const since = daysBetween(t.statusSince, today)
  return since === undefined || since >= FOLLOW_UP_DAYS
}

/** The day the person applied, when the job says so: the day its status became Applied. */
export const appliedOn = (t: Target): string | undefined => (t.status === 'Applied' ? t.statusSince : undefined)
