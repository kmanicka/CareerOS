// Events and communities (PRD v2.5 7.3, #527; docs/design/2.5/network-import.html; docs/specs/networking.md). Pure.
import { foldName } from '../../honesty/text'
import type { Contact, Id, NetworkEvent } from '../../model/types'
import { NETWORK_LIMITS } from '../../runtime/limits'

export type EventKind = NetworkEvent['kind']
export type Going = NonNullable<NetworkEvent['going']>

/** What the event form holds, as the person typed it ('' for not set). */
export interface EventForm {
  name: string
  kind: EventKind
  link: string
  date: string
  time: string
  until: string
  host: string
  going: Going | ''
  followUp: Id[]
}

/** The form for an event, or for a new one (from nothing, or filled in from what Claude found). */
export const eventFormOf = (e: Partial<NetworkEvent> = {}): EventForm => ({
  name: e.name ?? '',
  kind: e.kind ?? 'meetup',
  link: e.link ?? '',
  date: e.date ?? '',
  time: e.time ?? '',
  until: e.until ?? '',
  host: e.host ?? '',
  going: e.going ?? '',
  followUp: e.followUp ?? []
})

/** What's wrong with an event form, by field. */
export type EventProblem = 'name' | 'date' | 'link' | 'until'
type Fields = Omit<NetworkEvent, 'id' | 'addedAt' | 'updatedAt' | 'rev'>

const DAY = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const oneLine = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max)

/**
 * The form cleaned: a name, a day (only a community may go without one), a link that starts with https://, a last day
 * not before the first, and follow-ups that are among the person's contacts (`contactIds`), within the most; or what's
 * wrong. A time and a last day count only with a day.
 */
export function cleanEvent(
  f: EventForm,
  contactIds: Id[]
): { ok: true; fields: Fields } | { ok: false; problem: EventProblem } {
  const name = oneLine(f.name, NETWORK_LIMITS.eventName)
  if (!name) return { ok: false, problem: 'name' }
  const date = DAY.test(f.date) ? f.date : ''
  if (!date && f.kind !== 'community') return { ok: false, problem: 'date' }
  const link = f.link.trim()
  if (link && (!/^https:\/\/\S+$/.test(link) || link.length > NETWORK_LIMITS.link))
    return { ok: false, problem: 'link' }
  const until = date && DAY.test(f.until) && f.until !== date ? f.until : ''
  if (until && until < date) return { ok: false, problem: 'until' }
  const time = date && TIME.test(f.time) ? f.time : ''
  const host = oneLine(f.host, NETWORK_LIMITS.eventHost)
  const followUp = f.followUp
    .filter((id, i, all) => contactIds.includes(id) && all.indexOf(id) === i)
    .slice(0, NETWORK_LIMITS.followUp)
  return {
    ok: true,
    fields: {
      name,
      kind: f.kind,
      ...(link ? { link } : {}),
      ...(date ? { date } : {}),
      ...(until ? { until } : {}),
      ...(time ? { time } : {}),
      ...(host ? { host } : {}),
      ...(f.going ? { going: f.going } : {}),
      followUp
    }
  }
}

/** The event with the form's fields: what the form left empty is taken off. Its id, dates added and rev stay. */
export const withEventFields = (had: NetworkEvent, fields: Fields, at: string): NetworkEvent => ({
  id: had.id,
  addedAt: had.addedAt,
  ...(had.rev !== undefined ? { rev: had.rev } : {}),
  ...fields,
  updatedAt: at
})

/** The last day of an event: its `until`, or its day. */
const lastDayOf = (e: NetworkEvent) => e.until ?? e.date

/**
 * The Events view's three lists: coming up (a day today or later, the soonest first), communities (no day, by name) and
 * past (the most recent first). An event over several days is coming up until its last day.
 */
export function eventSections(events: NetworkEvent[], today: string) {
  const byName = (a: NetworkEvent, b: NetworkEvent) => a.name.localeCompare(b.name)
  const when = (e: NetworkEvent) => `${e.date ?? ''} ${e.time ?? ''}`
  return {
    coming: events
      .filter((e) => e.date && lastDayOf(e)! >= today)
      .sort((a, b) => when(a).localeCompare(when(b)) || byName(a, b)),
    communities: events.filter((e) => !e.date).sort(byName),
    past: events
      .filter((e) => e.date && lastDayOf(e)! < today)
      .sort((a, b) => lastDayOf(b)!.localeCompare(lastDayOf(a)!) || byName(a, b))
  }
}

/** The contacts the follow-up picker offers for what was typed: by name or company, not one already picked. */
export function contactMatches(contacts: Contact[], typed: string, picked: Id[], most = 6): Contact[] {
  const q = foldName(typed.trim())
  if (!q) return []
  return contacts
    .filter((c) => !picked.includes(c.id) && [c.name, c.company].some((v) => foldName(v).includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, most)
}
