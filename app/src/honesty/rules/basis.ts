import type { LineRule } from './rule'

/** A line rests on at least one record, every one of them exists, and none is rejected. */
export const basisRule: LineRule = (line, recs) => {
  if (line.restsOn.length === 0) return { problem: 'no-basis' }
  // recs holds only the records that exist, so a shorter list means one is unknown.
  if (recs.length < line.restsOn.length) return { problem: 'unknown-record' }
  if (recs.some((r) => r.prov.review === 'rejected')) return { problem: 'rejected-record' }
}
