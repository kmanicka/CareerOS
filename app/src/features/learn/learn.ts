import { LEARN_LIMITS } from '../../runtime/limits'
import type { LearningPath } from '../../model/types'

// Pure logic for Learn (PRD v2.5 8.1): what the person typed for a link or the hours a week, checked and cleaned.

type Resource = LearningPath['resources'][number]

export interface LinkForm {
  link: string
  title: string
}
export type LinkProblem = 'link' | 'full'

/** A link the person adds: an https:// address and an optional title. Never a rating. */
export function cleanLink(
  form: LinkForm,
  path: LearningPath,
  id: string,
  today: string
): { ok: true; resource: Resource } | { ok: false; problem: LinkProblem } {
  if (path.resources.length >= LEARN_LIMITS.resources) return { ok: false, problem: 'full' }
  const link = form.link.trim()
  if (link.length > LEARN_LIMITS.link || !/^https:\/\/[^\s/]+\.[^\s]+$/.test(link))
    return { ok: false, problem: 'link' }
  const title = form.title.trim().slice(0, LEARN_LIMITS.resourceTitle)
  return { ok: true, resource: { id, link, ...(title ? { title } : {}), from: 'you', added: today } }
}

/** The next resource id within a path. */
export const nextResourceId = (path: LearningPath) => {
  const used = new Set(path.resources.map((r) => r.id))
  let n = path.resources.length + 1
  while (used.has(`r${n}`)) n++
  return `r${n}`
}

/** Hours a week as typed: a whole number from 1 to the most, or null. */
export function cleanHours(text: string): number | null {
  const t = text.trim()
  if (!/^\d{1,2}$/.test(t)) return null
  const n = Number(t)
  return n >= 1 && n <= LEARN_LIMITS.hoursPerWeek ? n : null
}
