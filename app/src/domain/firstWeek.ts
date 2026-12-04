import { FIRST_WEEK_ITEMS, type FirstWeekItem, type Position, type Rec, type Source } from '../model/types'
import { currentRole } from './profile'

// The First-week plan (PRD 6.5, 10): its items in order, each ticked from the person's data where the data shows it,
// or by the person. Pure code: nothing here calls Claude, and the words are the chat feature's copy.

/** What in the person's data shows an item done. */
type FirstWeekWhy = 'resume' | 'linkedin' | 'job' | 'proud'

interface FirstWeekStep {
  id: FirstWeekItem
  /** Done from the data (with `why`), or ticked by the person. */
  done: boolean
  /** Set when the data already shows it done; the person's own tick has none. */
  why?: FirstWeekWhy
}

export interface FirstWeekPlan {
  steps: FirstWeekStep[]
  /** The most recent role that isn't rejected, which "work you're proud of" names. */
  role?: Position
}

/** How many achievements at the most recent role, not rejected, count as "three pieces of work you're proud of". */
const PROUD = 3

export function firstWeekPlan({
  records,
  sources,
  targets,
  done = []
}: {
  records: Rec[]
  sources: Pick<Source, 'kind'>[]
  targets: readonly unknown[]
  /** The person's own ticks. */
  done?: readonly FirstWeekItem[]
}): FirstWeekPlan {
  const role = currentRole(records)
  const kinds = new Set(sources.map((s) => s.kind))
  const proud =
    role &&
    records.filter((r) => r.kind === 'achievement' && r.positionId === role.id && r.prov.review !== 'rejected')
      .length >= PROUD
  const why = (id: FirstWeekItem): FirstWeekWhy | undefined => {
    if (id === 'resume') return kinds.has('resume') ? 'resume' : kinds.has('linkedin') ? 'linkedin' : undefined
    if (id === 'job') return targets.length > 0 ? 'job' : undefined
    if (id === 'proud') return proud ? 'proud' : undefined
    return undefined
  }
  return {
    steps: FIRST_WEEK_ITEMS.map((id) => {
      const w = why(id)
      return w ? { id, done: true, why: w } : { id, done: done.includes(id) }
    }),
    role
  }
}
