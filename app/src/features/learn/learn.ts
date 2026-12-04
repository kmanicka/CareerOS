import { LEARN_LIMITS } from '../../runtime/limits'
import type { Id, LearnLogEntry, LearningPath, Rec } from '../../model/types'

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

// The learning log (PRD v2.5 8.2, #531).

/** Add to the log, as typed. */
export interface LogForm {
  date: string
  hours: string
  what: string
  link: string
  /** '' for none. */
  pathId: string
  /** Offer it as a fact for the profile: it then waits for the person's OK. */
  offer: boolean
}
export type LogProblem = 'date' | 'hours' | 'what' | 'link'
export const logFormOf = (today: string): LogForm => ({
  date: today,
  hours: '',
  what: '',
  link: '',
  pathId: '',
  offer: false
})

/** Hours as typed, in halves: "2", "2.5" or "2,5", more than none and at most a day; or null. */
export function cleanLogHours(text: string): number | null {
  const m = /^(\d{1,2})(?:[.,](0|5))?$/.exec(text.trim())
  if (!m) return null
  const n = Number(m[1]) + (m[2] === '5' ? 0.5 : 0)
  return n > 0 && n <= LEARN_LIMITS.logHours ? n : null
}

/** The log form cleaned: a day no later than today, hours in halves, what (one line), an https link; or what's wrong. */
export function cleanLog(
  f: LogForm,
  today: string
):
  | { ok: true; entry: { date: string; hours: number; what: string; link?: string; pathId?: string } }
  | { ok: false; problem: LogProblem } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date) || f.date > today) return { ok: false, problem: 'date' }
  const hours = cleanLogHours(f.hours)
  if (hours === null) return { ok: false, problem: 'hours' }
  const what = f.what.replace(/\s+/g, ' ').trim()
  if (!what || what.length > LEARN_LIMITS.what) return { ok: false, problem: 'what' }
  const link = f.link.trim()
  if (link && (link.length > LEARN_LIMITS.link || !/^https:\/\/[^\s/]+\.[^\s]+$/.test(link)))
    return { ok: false, problem: 'link' }
  return {
    ok: true,
    entry: { date: f.date, hours, what, ...(link ? { link } : {}), ...(f.pathId ? { pathId: f.pathId } : {}) }
  }
}

/** The log, newest first: by day, then by when it was added. */
export const logOrder = (log: LearnLogEntry[]): LearnLogEntry[] =>
  [...log].sort((a, b) => b.date.localeCompare(a.date) || b.addedAt.localeCompare(a.addedAt))

/** The hours logged in all, and the first day logged. */
export function logTotal(log: LearnLogEntry[]): { hours: number; since: string } {
  let hours = 0
  let since = ''
  for (const e of log) {
    hours += e.hours
    if (!since || e.date < since) since = e.date
  }
  return { hours, since }
}

/** A log line's proposed fact, as it stands: waiting for the person's OK, confirmed, or none (kept in the log only). */
export function factState(
  entry: LearnLogEntry,
  records: Map<Id, Rec>
): { state: 'waiting' | 'confirmed'; rec: Rec } | null {
  const rec = entry.factId ? records.get(entry.factId) : undefined
  if (!rec || rec.prov.review === 'rejected') return null
  return { state: rec.prov.review === 'confirmed' ? 'confirmed' : 'waiting', rec }
}
