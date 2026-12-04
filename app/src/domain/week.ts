import type { Contact, Id, Interaction, InteractionKind, NetworkEvent, Target, Warmth } from '../model/types'
import { namesCompany, sameCompany } from './contacts'
import { daysBetween } from './days'

// The Networking coach's This week list (PRD v2.5 7.5, #526). Code picks the steps from the person's contacts, their
// network log, saved jobs and events; Claude only puts them in order and says why (ai/tasks/rankWeek.ts). No quota and
// no count to hit: a few steps, one per person.

export type WeekKind = 'referral' | 'reconnect' | 'follow-up' | 'thank' | 'event'

/** One step: what to do, with whom or which event, and the day it rests on. */
export interface WeekStep {
  /** Stable while the step stands: its kind and the ids it names. */
  key: string
  kind: WeekKind
  contactId?: Id
  /** A referral ask's job, or the saved job an event's host matches. */
  targetId?: Id
  /** The event to go to, or the one the person listed the contact to follow up with after (#527). */
  eventId?: Id
  /**
   * What the step rests on: a message with no reply, an event the person listed them to follow up with after, a next
   * step whose day passed, an intro or a referral with no thank-you. Missing for a referral ask, a reconnect and an event.
   */
  basis?: 'messaged' | 'event' | 'step' | 'intro' | 'referral'
  /** That day, 'YYYY-MM-DD': the message, the next step's day, the intro or referral, the last contact, the event. */
  day?: string
}

export interface WeekInput {
  contacts: Contact[]
  interactions: Interaction[]
  targets: Target[]
  events: NetworkEvent[]
  spellings: string[][]
  /** 'YYYY-MM-DD'. */
  today: string
}

/** Warm enough to ask for a referral, or to reconnect with. */
const WARM: ReadonlySet<Warmth | undefined> = new Set(['close', 'know-well'])
/** A warm contact with no interaction in this many days is worth a reconnect (PRD 7.5). */
const RECONNECT_DAYS = 60
/** A message with no reply after this many days is worth a follow-up (PRD 7.5). */
const NO_REPLY_DAYS = 7
/** An event this many days ahead or fewer is upcoming; one over this many days ago or fewer is worth a follow-up. */
const EVENT_DAYS = 14
/** The most steps code picks, before Claude orders them. */
const MAX_PICKED = 8

const ago = (day: string | undefined, today: string) => daysBetween(day, today) ?? -1

/** The person's latest line of a kind with a contact, from the newest first. */
const latest = (lines: Interaction[], kinds: InteractionKind[]) => lines.find((i) => kinds.includes(i.kind))

/**
 * The one step for a contact, the most pressing first: a thank-you, a follow-up (a message with no reply, an event
 * they're on the follow-up list of, a next step's day), then a reconnect.
 */
function contactStep(c: Contact, lines: Interaction[], events: NetworkEvent[], today: string): WeekStep | null {
  const after = (day: string, kinds: InteractionKind[]) => lines.some((i) => i.date >= day && kinds.includes(i.kind))
  const help = latest(lines, ['intro', 'referral'])
  if (help && ago(help.date, today) <= RECONNECT_DAYS && !after(help.date, ['thanks']))
    return {
      key: `thank:${c.id}`,
      kind: 'thank',
      contactId: c.id,
      basis: help.kind as 'intro' | 'referral',
      day: help.date
    }
  const sent = latest(lines, ['messaged'])
  const days = ago(sent?.date, today)
  if (
    sent &&
    days >= NO_REPLY_DAYS &&
    days <= RECONNECT_DAYS &&
    !after(sent.date, ['replied', 'call', 'intro', 'referral'])
  )
    return { key: `follow-up:${c.id}`, kind: 'follow-up', contactId: c.id, basis: 'messaged', day: sent.date }
  // An event over in the last two weeks that lists them to follow up with, and nothing logged with them since it began.
  const met = events.find((e) => {
    const end = e.until ?? e.date
    const days = ago(end, today)
    return e.followUp.includes(c.id) && days >= 1 && days <= EVENT_DAYS && !lines.some((i) => i.date >= e.date!)
  })
  if (met) {
    const day = (met.until ?? met.date)!
    return { key: `follow-up:${c.id}`, kind: 'follow-up', contactId: c.id, eventId: met.id, basis: 'event', day }
  }
  const due = c.nextStep?.due
  if (due && due < today)
    return { key: `follow-up:${c.id}`, kind: 'follow-up', contactId: c.id, basis: 'step', day: due }
  if (WARM.has(c.warmth) && ago(c.lastContact ?? c.addedAt.slice(0, 10), today) >= RECONNECT_DAYS)
    return {
      key: `reconnect:${c.id}`,
      kind: 'reconnect',
      contactId: c.id,
      ...(c.lastContact ? { day: c.lastContact } : {})
    }
  return null
}

/**
 * Referral asks: each saved job still to apply for at a company where the person knows someone close or well, to one
 * contact, and each contact asked about one job only (the one-ask rule from #474). A job waiting for the day the person
 * set to check back is left until then, and so is a contact already asked since the job was saved.
 */
function referralSteps(input: WeekInput, taken: Set<Id>): WeekStep[] {
  const { contacts, targets, spellings, today } = input
  const warmest = [...contacts]
    .filter((c) => WARM.has(c.warmth))
    .sort((a, b) => (a.warmth === b.warmth ? a.name.localeCompare(b.name) : a.warmth === 'close' ? -1 : 1))
  const out: WeekStep[] = []
  const jobs = targets
    .filter((t) => t.status === 'To apply' && !(t.dueOn && t.dueOn > today))
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
  for (const t of jobs) {
    const c = warmest.find(
      (x) =>
        !taken.has(x.id) &&
        (sameCompany(x.company, t.company, spellings) || (x.targetIds ?? []).includes(t.id)) &&
        !input.interactions.some(
          (i) => i.contactId === x.id && i.date >= t.addedAt.slice(0, 10) && i.kind !== 'replied'
        )
    )
    if (!c) continue
    taken.add(c.id)
    out.push({ key: `referral:${c.id}:${t.id}`, kind: 'referral', contactId: c.id, targetId: t.id })
  }
  return out
}

/** Events in the next two weeks the person isn't going to yet, whose host or name is a saved job's company. */
function eventSteps({ events, targets, today }: WeekInput): WeekStep[] {
  const open = targets.filter((t) => !['Accepted', 'Declined', 'Rejected', 'Withdrawn', 'Skipped'].includes(t.status))
  const out: WeekStep[] = []
  for (const e of events) {
    const inDays = -ago(e.date, today)
    if (!e.date || inDays < 0 || inDays > EVENT_DAYS || e.going === 'going' || e.going === 'went') continue
    const t = open.find((x) => namesCompany(`${e.host ?? ''} ${e.name}`, x.company))
    if (t) out.push({ key: `event:${e.id}`, kind: 'event', eventId: e.id, targetId: t.id, day: e.date })
  }
  return out
}

/**
 * This week's steps, in code's order: the oldest day first (what has waited longest), then the referral asks, the most
 * recently saved job first; at most MAX_PICKED, one per contact.
 */
export function weekSteps(input: WeekInput): WeekStep[] {
  const newest = [...input.interactions].sort(
    (a, b) => b.date.localeCompare(a.date) || b.addedAt.localeCompare(a.addedAt)
  )
  const byContact = new Map<Id, Interaction[]>()
  for (const i of newest) byContact.set(i.contactId, [...(byContact.get(i.contactId) ?? []), i])
  const steps: WeekStep[] = []
  for (const c of input.contacts) {
    const s = contactStep(c, byContact.get(c.id) ?? [], input.events, input.today)
    if (s && s.kind !== 'reconnect') steps.push(s)
  }
  const taken = new Set(steps.map((s) => s.contactId!))
  steps.push(...referralSteps(input, taken))
  // A reconnect only for a warm contact with nothing more pressing, and no referral ask this week.
  for (const c of input.contacts) {
    if (taken.has(c.id)) continue
    const s = contactStep(c, byContact.get(c.id) ?? [], input.events, input.today)
    if (s?.kind === 'reconnect') steps.push(s)
  }
  steps.push(...eventSteps(input))
  const when = (s: WeekStep) => (s.kind === 'event' || s.kind === 'referral' ? '9999' : (s.day ?? ''))
  return steps
    .map((s, i) => ({ s, i }))
    .sort((a, b) => when(a.s).localeCompare(when(b.s)) || a.i - b.i)
    .map(({ s }) => s)
    .slice(0, MAX_PICKED)
}

/** A step as Claude is given it (D8): ids, relationship, warmth and dates only. Never a name, company, role or note. */
export interface WeekStepSeen {
  key: string
  kind: WeekKind
  basis?: WeekStep['basis']
  /** Days since the day it rests on (negative: days until an event). */
  daysAgo?: number
  relationship?: string
  warmth?: string
  /** Days since the last contact. */
  lastContactDaysAgo?: number
  jobId?: Id
}

/** The steps as Claude sees them: each contact by its key only, with relationship, warmth and how long ago. */
export function weekSeen(steps: WeekStep[], contacts: Contact[], today: string): WeekStepSeen[] {
  return steps.map((s) => {
    const c = s.contactId ? contacts.find((x) => x.id === s.contactId) : undefined
    return {
      key: s.key,
      kind: s.kind,
      ...(s.basis ? { basis: s.basis } : {}),
      ...(s.day ? { daysAgo: ago(s.day, today) } : {}),
      ...(c?.relationship ? { relationship: c.relationship } : {}),
      ...(c?.warmth ? { warmth: c.warmth } : {}),
      ...(c?.lastContact ? { lastContactDaysAgo: ago(c.lastContact, today) } : {}),
      ...(s.targetId ? { jobId: s.targetId } : {})
    }
  })
}
