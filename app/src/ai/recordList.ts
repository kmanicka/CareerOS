import type { Rec } from '../model/types'

const range = (a?: string, b?: string) => (a || b ? ` (${a ?? '?'}-${b ?? '?'})` : '')

/** The descriptive fields of a record, as one line. These are the same fields the honesty checks accept as evidence. */
export function summaryOf(r: Rec): string {
  const j = (xs: (string | undefined)[]) => xs.filter((x): x is string => !!x && x.trim() !== '').join(', ')
  switch (r.kind) {
    case 'person':
      return j([r.name, r.headline, r.location])
    case 'position':
      return `${j([r.organization, r.title, r.location])}${range(r.start, r.end)}`
    case 'education':
      return j([r.school, r.degree, r.field])
    case 'credential':
      return j([r.name, r.issuer])
    case 'skill':
      return r.name
    case 'link':
      return r.label
    case 'achievement':
      return r.text
  }
}

/** The profile as Claude is shown it: every record that is not rejected, one per line as `[id] kind: summary`. */
export function listRecords(records: Rec[]): string {
  return records
    .filter((r) => r.prov.review !== 'rejected')
    .map((r) => `[${r.id}] ${r.kind}: ${summaryOf(r)}`)
    .join('\n')
}
