// The Network tab's views and the contact form's rules (PRD v2.5 7.1, 7.4; docs/specs/networking.md). Pure: no I/O.
import { cleanContact, sameCompany } from '../../domain/contacts'
import { localDay } from '../../domain/days'
import { foldName } from '../../honesty/text'
import { NETWORK_LIMITS } from '../../runtime/limits'
import type { Contact, Id, Interaction, InteractionKind, Relationship, Status, Target, Warmth } from '../../model/types'

/** The views in the switch; Events is the fifth (#527, design question 5). */
export type View = 'due' | 'warm' | 'company' | 'all' | 'events'
/** How All is sorted: last contact (the default), name, company or next step date. */
export type Sort = 'last' | 'name' | 'company' | 'next'

const byName = (a: Contact, b: Contact) => a.name.localeCompare(b.name)

/** The Sunday that ends the week `today` is in, 'YYYY-MM-DD'. */
export function weekEnd(today: Date): string {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7))
  return localDay(d)
}

/** Due this week: the contacts whose next step has a day by Sunday, late ones too, soonest first. */
export function dueThisWeek(contacts: Contact[], today: Date): Contact[] {
  const end = weekEnd(today)
  const due = (c: Contact) => c.nextStep?.due ?? ''
  return contacts.filter((c) => due(c) && due(c) <= end).sort((a, b) => due(a).localeCompare(due(b)) || byName(a, b))
}

const WARM: ReadonlySet<Warmth> = new Set(['close', 'know-well'])

/** Warm: close and know-well contacts, the longest since last contact first (never in touch, first of all). */
export const warmContacts = (contacts: Contact[]): Contact[] =>
  contacts
    .filter((c) => c.warmth && WARM.has(c.warmth))
    .sort((a, b) => (a.lastContact ?? '').localeCompare(b.lastContact ?? '') || byName(a, b))

/** One company in By company: the people there and the saved jobs there. */
export interface CompanyGroup {
  company: string
  people: Contact[]
  jobs: Target[]
}

/** A job that is over: no one to ask about it. */
const CLOSED: ReadonlySet<Status> = new Set(['Accepted', 'Declined', 'Rejected', 'Withdrawn', 'Skipped'])

/**
 * By company: one group per company the person knows someone at (companies match as sameCompany says), with the saved
 * jobs there; the companies with saved jobs first, then by name. `alone` is the open saved jobs where they know no one.
 */
export function byCompany(
  contacts: Contact[],
  targets: Target[],
  spellings: string[][]
): { groups: CompanyGroup[]; alone: Target[] } {
  const groups: CompanyGroup[] = []
  for (const c of [...contacts].sort(byName)) {
    const g = groups.find((x) => sameCompany(x.company, c.company, spellings))
    if (g) g.people.push(c)
    else groups.push({ company: c.company, people: [c], jobs: [] })
  }
  const alone: Target[] = []
  for (const t of targets) {
    const g = groups.find((x) => sameCompany(x.company, t.company, spellings))
    if (g) g.jobs.push(t)
    else if (!CLOSED.has(t.status)) alone.push(t)
  }
  const hasJobs = (g: CompanyGroup) => (g.jobs.length ? 0 : 1)
  groups.sort((a, b) => hasJobs(a) - hasJobs(b) || a.company.localeCompare(b.company))
  return { groups, alone }
}

/** The saved jobs on a contact's page: those at their company, then any other the person linked to them. */
export function jobsFor(contact: Contact, targets: Target[], spellings: string[][]): Target[] {
  const linked = new Set(contact.targetIds ?? [])
  return targets.filter((t) => sameCompany(t.company, contact.company, spellings) || linked.has(t.id))
}

/** The saved jobs a contact can be linked to in the form: those at the company typed. */
export const jobsAt = (company: string, targets: Target[], spellings: string[][]): Target[] =>
  company.trim() ? targets.filter((t) => sameCompany(t.company, company, spellings)) : []

/** All's search, on this device: name, company, role and tags, ignoring case and accents. */
export function search(contacts: Contact[], query: string): Contact[] {
  const q = foldName(query.trim())
  if (!q) return contacts
  return contacts.filter((c) =>
    [c.name, c.company, c.role ?? '', ...(c.tags ?? [])].some((v) => foldName(v).includes(q))
  )
}

/** All's sort. Last contact: the most recent first. Next step date: the soonest first. Contacts without one go last. */
export function sortContacts(contacts: Contact[], sort: Sort): Contact[] {
  const keyed = (key: (c: Contact) => string | undefined, newest: boolean) => (a: Contact, b: Contact) => {
    const x = key(a)
    const y = key(b)
    if (x && y && x !== y) return newest ? y.localeCompare(x) : x.localeCompare(y)
    if (x && !y) return -1
    if (!x && y) return 1
    return byName(a, b)
  }
  const order =
    sort === 'name'
      ? byName
      : sort === 'company'
        ? (a: Contact, b: Contact) => a.company.localeCompare(b.company) || byName(a, b)
        : sort === 'next'
          ? keyed((c) => c.nextStep?.due, false)
          : keyed((c) => c.lastContact, true)
  return [...contacts].sort(order)
}

/** What the contact form holds: every field as the person typed it ('' for not set). */
export interface ContactForm {
  name: string
  company: string
  role: string
  how: string
  relationship: Relationship | ''
  warmth: Warmth | ''
  lastContact: string
  nextStep: string
  nextDue: string
  targetIds: Id[]
  tags: string[]
  note: string
}

/** The form for a contact, or an empty one for a new contact. */
export const formOf = (c?: Contact): ContactForm => ({
  name: c?.name ?? '',
  company: c?.company ?? '',
  role: c?.role ?? '',
  how: c?.how ?? '',
  relationship: c?.relationship ?? '',
  warmth: c?.warmth ?? '',
  lastContact: c?.lastContact ?? '',
  nextStep: c?.nextStep?.text ?? '',
  nextDue: c?.nextStep?.due ?? '',
  targetIds: c?.targetIds ?? [],
  tags: c?.tags ?? [],
  note: c?.note ?? ''
})

/** The fields a contact form sets; a field left empty is cleared. */
type Fields = Pick<
  Contact,
  | 'name'
  | 'company'
  | 'role'
  | 'how'
  | 'note'
  | 'relationship'
  | 'warmth'
  | 'lastContact'
  | 'nextStep'
  | 'targetIds'
  | 'tags'
>
/** What's wrong with a form, by field. */
export type Problem = 'name' | 'company' | 'step'

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** A tag as kept: one line, trimmed, within its length; '' when there's nothing. */
const cleanTag = (t: string) => t.replace(/\s+/g, ' ').trim().slice(0, NETWORK_LIMITS.tag)

/** Adds a tag the person typed: not a second time (ignoring case), and not past the most. */
export function addTag(tags: string[], typed: string): string[] {
  const t = cleanTag(typed)
  if (!t || tags.length >= NETWORK_LIMITS.tags || tags.some((x) => foldName(x) === foldName(t))) return tags
  return [...tags, t]
}

/**
 * The form's fields, cleaned and within their limits, or what's missing: a name, a company, or the words of a next step
 * that has a date. Linked jobs are kept only when they are among `linkable`.
 */
export function cleanForm(
  f: ContactForm,
  linkable: Id[]
): { ok: true; fields: Fields } | { ok: false; problem: Problem } {
  const base = cleanContact(f)
  if (!f.name.trim()) return { ok: false, problem: 'name' }
  if (!base) return { ok: false, problem: 'company' }
  const step = f.nextStep.replace(/\s+/g, ' ').trim().slice(0, NETWORK_LIMITS.nextStep)
  const due = DAY.test(f.nextDue) ? f.nextDue : ''
  if (due && !step) return { ok: false, problem: 'step' }
  const targetIds = f.targetIds.filter((id) => linkable.includes(id)).slice(0, NETWORK_LIMITS.linkedJobs)
  const tags = f.tags.reduce(addTag, [] as string[])
  return {
    ok: true,
    fields: {
      ...base,
      ...(f.relationship ? { relationship: f.relationship } : {}),
      ...(f.warmth ? { warmth: f.warmth } : {}),
      ...(DAY.test(f.lastContact) ? { lastContact: f.lastContact } : {}),
      ...(step ? { nextStep: { text: step, ...(due ? { due } : {}) } } : {}),
      ...(targetIds.length ? { targetIds } : {}),
      ...(tags.length ? { tags } : {})
    }
  }
}

/** The contact with the form's fields: what the form left empty is taken off. */
export function withFields(had: Contact, fields: Fields, at: string): Contact {
  const {
    role: _r,
    how: _h,
    note: _n,
    quote: _q,
    relationship: _rel,
    warmth: _w,
    lastContact: _l,
    nextStep: _s,
    targetIds: _t,
    tags: _g,
    ...rest
  } = had
  void [_r, _h, _n, _q, _rel, _w, _l, _s, _t, _g]
  return { ...rest, ...fields, updatedAt: at }
}

/** What the Log an interaction drawer holds, as the person typed it ('' for not set). */
export interface LogForm {
  kind: InteractionKind | ''
  date: string
  note: string
  nextStep: string
  nextDue: string
}
/** What's wrong with a log form, by field. */
export type LogProblem = 'kind' | 'date' | 'note' | 'step'

/** The drawer for a contact: the day starts at today, the next step at theirs, so it can be changed while here. */
export const logFormOf = (c: Contact, today: string, kind: InteractionKind | '' = ''): LogForm => ({
  kind,
  date: today,
  note: '',
  nextStep: c.nextStep?.text ?? '',
  nextDue: c.nextStep?.due ?? ''
})

/**
 * The log form cleaned: what happened, a day no later than today, the note within its limit, and the next step (null
 * when the person cleared it); or what's wrong.
 */
export function cleanLog(
  f: LogForm,
  today: string
):
  | {
      ok: true
      entry: { kind: InteractionKind; date: string; note?: string }
      nextStep: Contact['nextStep'] | null
    }
  | { ok: false; problem: LogProblem } {
  if (!f.kind) return { ok: false, problem: 'kind' }
  if (!DAY.test(f.date) || f.date > today) return { ok: false, problem: 'date' }
  const note = f.note.trim()
  if (note.length > NETWORK_LIMITS.interactionNote) return { ok: false, problem: 'note' }
  const step = f.nextStep.replace(/\s+/g, ' ').trim().slice(0, NETWORK_LIMITS.nextStep)
  const due = DAY.test(f.nextDue) ? f.nextDue : ''
  if (due && !step) return { ok: false, problem: 'step' }
  return {
    ok: true,
    entry: { kind: f.kind, date: f.date, ...(note ? { note } : {}) },
    nextStep: step ? { text: step, ...(due ? { due } : {}) } : null
  }
}

/** A contact's interactions log: newest first (by day, then by when it was logged). */
export const logOf = (lines: Interaction[], contactId: Id): Interaction[] =>
  lines
    .filter((i) => i.contactId === contactId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.addedAt.localeCompare(a.addedAt))
