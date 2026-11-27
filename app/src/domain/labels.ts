import type { Rec } from '../model/types'

export const KIND_LABEL: Record<Rec['kind'], string> = {
  person: 'Person',
  position: 'Position',
  education: 'Education',
  credential: 'Credential',
  skill: 'Skill',
  link: 'Link',
  achievement: 'Achievement'
}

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

/** A name for a record that tells it apart from its neighbours, for screen readers. */
export function labelOf(rec: Rec): string {
  if (rec.kind === 'position') return `${rec.title} at ${rec.organization}`
  if (rec.kind === 'education') return [rec.degree, rec.school].filter(Boolean).join(', ')
  return titleOf(rec)
}
