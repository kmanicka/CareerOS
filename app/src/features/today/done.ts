import type { Activity, Status } from '../../model/types'

/** Statuses that mean the person applied, that the employer replied, and that a screen was booked, for Done so far. */
const APPLIED: Status[] = ['Applied', 'Recruiter screen', 'Interviewing', 'Offer', 'Accepted', 'Declined', 'Rejected']
const REPLIED: Status[] = ['Recruiter screen', 'Interviewing', 'Offer', 'Accepted', 'Declined', 'Rejected']
const SCREENED: Status[] = ['Recruiter screen', 'Interviewing', 'Offer', 'Accepted', 'Declined']

export interface DoneCounts {
  confirmed: number
  copied: number
  steps: number
  applied: number
  replied: number
  screens: number
}

/**
 * Done so far's counts from the activity log, oldest entry first (docs/specs/today.md). A fact counts when the last
 * entry about its review left it confirmed, and a plan step when it was last ticked. A job counts as applied, replied
 * or screened once any status it had meant so, even after it was removed. A draft counts once copied.
 */
export function doneCounts(log: Activity[]): DoneCounts {
  const facts = new Map<string, boolean>()
  const steps = new Map<string, boolean>()
  const copied = new Set<string>()
  const applied = new Set<string>()
  const replied = new Set<string>()
  const screens = new Set<string>()
  for (const e of log) {
    const id = e.ref.id
    if (e.ref.collection === 'records') {
      if (e.kind === 'fact-confirmed' || e.kind === 'fact-edited') facts.set(id, true)
      else if (e.kind === 'fact-rejected') facts.set(id, false)
      else if (e.kind === 'undo') facts.set(id, e.to === 'confirmed')
    } else if (e.ref.collection === 'plans' || e.ref.collection === 'learningPaths') {
      const key = `${id}|${e.ref.part ?? ''}`
      if (e.kind === 'plan-step-done') steps.set(key, true)
      else if (e.kind === 'plan-step-undone') steps.set(key, false)
    } else if (e.kind === 'draft-copied') copied.add(id)
    else if (e.kind === 'job-status' && e.to) {
      const to = e.to as Status
      if (APPLIED.includes(to)) applied.add(id)
      if (REPLIED.includes(to)) replied.add(id)
      if (SCREENED.includes(to)) screens.add(id)
    }
  }
  const yes = (m: Map<string, boolean>) => [...m.values()].filter(Boolean).length
  return {
    confirmed: yes(facts),
    copied: copied.size,
    steps: yes(steps),
    applied: applied.size,
    replied: replied.size,
    screens: screens.size
  }
}
