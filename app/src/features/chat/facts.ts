import type { Id, Position, Rec } from '../../model/types'
import { CAPABILITIES } from '../../workflows/capabilities'
import type { SuggestedRole } from '../../domain/roles'

/** One group of the Facts found card: a role with what was done in it, or everything else from the source. */
export interface FactGroup {
  key: Id
  /** The role ("Analyst · Northwind"), or null for the rest of the source. */
  role: string | null
  /** True for the group of licences, certifications, clearances and degree recognitions (PRD 6.2 step 4). */
  credentials?: boolean
  recs: Rec[]
}

/** Facts Claude reworded first, so the person checks those before the rest (PRD 6.5); the order is otherwise kept. */
const rewordedFirst = (recs: Rec[]) => [
  ...recs.filter((r) => r.prov.changed && r.prov.review === 'unreviewed'),
  ...recs.filter((r) => !(r.prov.changed && r.prov.review === 'unreviewed'))
]

/**
 * The records read from one source, grouped by role (newest role first, each followed by its achievements), then the
 * credentials as their own group, then the rest of the source in the order it was read. In each group, reworded facts
 * come first. Rejected records stay in their group, so they can be brought back.
 */
export function groupFacts(recs: Rec[]): FactGroup[] {
  const roles = recs
    .flatMap((r) => (r.kind === 'position' ? [r] : []))
    .sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''))
  const ids = new Set(roles.map((r) => r.id))
  const groups: FactGroup[] = roles.map((p) => ({
    key: p.id,
    role: `${p.title} · ${p.organization}`,
    recs: rewordedFirst([p, ...recs.filter((r) => r.kind === 'achievement' && r.positionId === p.id)])
  }))
  const creds = recs.filter((r) => r.kind === 'credential')
  if (creds.length) groups.push({ key: 'credentials', role: null, credentials: true, recs: rewordedFirst(creds) })
  const rest = recs.filter(
    (r) =>
      r.kind !== 'position' &&
      r.kind !== 'credential' &&
      !(r.kind === 'achievement' && r.positionId && ids.has(r.positionId))
  )
  if (rest.length) groups.push({ key: 'rest', role: null, recs: rewordedFirst(rest) })
  return groups
}

/** The most roles the Bridge offer lists. */
const OFFER_MAX = 3

/**
 * The roles the Bridge offer lists for one source (PRD 6.2 step 5): up to three, newest first as Facts found orders
 * them, leaving out a rejected role and one that already has a plain-words title or saved "your words".
 */
export function offerRoles(records: Rec[], sourceId: Id): Position[] {
  const worded = new Set(
    records.flatMap((r) => (r.kind === 'achievement' && r.bridgeOf && r.prov.review !== 'rejected' ? [r.bridgeOf] : []))
  )
  return records
    .flatMap((r) =>
      r.kind === 'position' &&
      r.prov.sourceId === sourceId &&
      r.prov.review !== 'rejected' &&
      !r.plainTitle?.trim() &&
      !worded.has(r.id)
        ? [r]
        : []
    )
    .sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''))
    .slice(0, OFFER_MAX)
}

/** The titles the Roles that fit card offers (PRD 6.2 step 6): the person's own (suggestRoles). */
export const rolesToSuggest = (records: Rec[]): SuggestedRole[] => CAPABILITIES.suggestRoles.run({ records })
