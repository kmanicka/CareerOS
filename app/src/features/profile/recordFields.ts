import type { Rec } from '../../model/types'

export type Kind = Rec['kind']
export type Values = Record<string, string>
export interface FieldDef {
  key: string
  label: string
  required?: boolean
  date?: 'start' | 'end'
  long?: boolean
}

export const KIND_LABEL: Record<Kind, string> = {
  person: 'Person',
  position: 'Position',
  education: 'Education',
  credential: 'Credential',
  skill: 'Skill',
  link: 'Link',
  achievement: 'Achievement'
}

export const FIELDS: Record<Kind, FieldDef[]> = {
  person: [
    { key: 'name', label: 'Name', required: true },
    { key: 'headline', label: 'Headline' },
    { key: 'email', label: 'Email' },
    { key: 'phone', label: 'Phone' },
    { key: 'location', label: 'Location' }
  ],
  position: [
    { key: 'organization', label: 'Organization', required: true },
    { key: 'title', label: 'Title', required: true },
    { key: 'start', label: 'Start', date: 'start' },
    { key: 'end', label: 'End', date: 'end' },
    { key: 'location', label: 'Location' }
  ],
  education: [
    { key: 'school', label: 'School', required: true },
    { key: 'degree', label: 'Degree' },
    { key: 'field', label: 'Field of study' },
    { key: 'end', label: 'End', date: 'end' }
  ],
  credential: [
    { key: 'name', label: 'Name', required: true },
    { key: 'issuer', label: 'Issuer' },
    { key: 'issued', label: 'Issued', date: 'start' }
  ],
  skill: [{ key: 'name', label: 'Name', required: true }],
  link: [
    { key: 'label', label: 'Label', required: true },
    { key: 'url', label: 'URL', required: true }
  ],
  achievement: [{ key: 'text', label: 'Achievement', required: true, long: true }]
}

const DATE = /^\d{4}(-(0[1-9]|1[0-2]))?$/
export const dateOk = (f: FieldDef, v: string): boolean => {
  const t = v.trim()
  return !f.date || t === '' || DATE.test(t) || (f.date === 'end' && t.toLowerCase() === 'present')
}

export function valuesOf(rec: Rec): Values {
  const r = rec as unknown as Record<string, unknown>
  const out: Values = {}
  for (const f of FIELDS[rec.kind]) out[f.key] = typeof r[f.key] === 'string' ? (r[f.key] as string) : ''
  if (rec.kind === 'achievement' && rec.positionId) out.positionId = rec.positionId
  return out
}

export const isComplete = (kind: Kind, v: Values): boolean =>
  FIELDS[kind].every((f) => (!f.required || (v[f.key] ?? '').trim() !== '') && dateOk(f, v[f.key] ?? ''))

/** The typed fields of a record, trimmed, with empty ones left out. */
export function fieldsOf(kind: Kind, v: Values): Record<string, string> {
  const out: Record<string, string> = {}
  for (const f of FIELDS[kind]) {
    const t = (v[f.key] ?? '').trim()
    if (t) out[f.key] = f.date === 'end' && t.toLowerCase() === 'present' ? 'present' : t
  }
  return out
}

/** What the person typed, as one line. It becomes the record's quote and is kept in the typed source. */
export const lineOf = (kind: Kind, v: Values): string => Object.values(fieldsOf(kind, v)).join(', ')

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function showDate(d: string | undefined): string {
  if (!d) return ''
  const m = /^(\d{4})-(\d{2})$/.exec(d)
  return m ? `${MONTHS[+m[2] - 1]} ${m[1]}` : d
}
export const range = (start?: string, end?: string): string =>
  start || end ? `${showDate(start) || '?'} to ${showDate(end) || '?'}` : ''

export function titleOf(rec: Rec): string {
  switch (rec.kind) {
    case 'person':
    case 'skill':
    case 'credential':
      return rec.name
    case 'position':
      return rec.title
    case 'education':
      return rec.school
    case 'link':
      return rec.label
    case 'achievement':
      return rec.text
  }
}

export function metaOf(rec: Rec): string[] {
  const ok = (xs: (string | undefined)[]) => xs.filter((x): x is string => !!x)
  switch (rec.kind) {
    case 'person':
      return ok([rec.headline, rec.email, rec.phone, rec.location])
    case 'position':
      return ok([rec.organization, range(rec.start, rec.end), rec.location])
    case 'education':
      return ok([rec.degree, rec.field, showDate(rec.end)])
    case 'credential':
      return ok([rec.issuer, showDate(rec.issued)])
    case 'link':
      return ok([rec.url])
    case 'skill':
    case 'achievement':
      return []
  }
}

/** A name for a record that tells it apart from its neighbours, for screen readers. */
export function labelOf(rec: Rec): string {
  if (rec.kind === 'position') return `${rec.title} at ${rec.organization}`
  if (rec.kind === 'education') return [rec.degree, rec.school].filter(Boolean).join(', ')
  return titleOf(rec)
}
