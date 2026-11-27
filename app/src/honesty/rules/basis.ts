import type { LineRule } from './rule'

/** A line rests on at least one record, every one of them exists, and none is rejected. */
export const basisRule: LineRule = ({ line, byId, recs }) => {
  if (line.restsOn.length === 0) return { ok: false, problem: 'no-basis' }
  if (line.restsOn.some((id) => !byId.get(id))) return { ok: false, problem: 'unknown-record' }
  if (recs.some((r) => r.prov.review === 'rejected')) return { ok: false, problem: 'rejected-record' }
}
