import { daysBetween, localDay } from '../domain/days'
import { isOfferReply } from '../domain/drafts'
import { firstNinetySteps } from '../domain/firstNinety'
import { firstWeekPlan } from '../domain/firstWeek'
import { COPIED_FOLLOW_UP_DAYS } from '../domain/followUp'
import { nextStep, type Meeting } from '../domain/nextStep'
import { spellingsOf } from '../domain/contacts'
import { weekSteps, type WeekKind, type WeekStep } from '../domain/week'
import { pathOfPlan } from '../model/learning'
import type { Id, LearningPath, Plan, Status } from '../model/types'
import type { ToolContext } from './tools'

// The state summary in each coach turn (PRD v2.5 section 5.1 item 3, #513). Code builds it from the person's data:
// ids, counts and kinds only, never a name, a note, a deal-breaker answer or any text from a posting. Claude asks for
// more with the read tools. Each section is a list, so a later milestone adds its items (network interactions, M17;
// learning paths and the log's hours, M18; the inbox) without changing the others.

/** The most items a list shows; the rest are counted, so the summary stays small (MAX_STATE_BYTES in ai/size.ts). */
const MAX_ITEMS = 8

/** A job with something due: a follow-up, a screen or interview, or an offer to decide on. */
interface DueItem {
  targetId: Id
  kind: 'follow-up' | 'prepare' | 'follow-up-meeting' | 'decide'
  meeting?: Meeting
  /** Days to the day the person set (0 is today, negative once it has passed), when they set one. */
  inDays?: number
}

/** An open plan and its next unticked step, by the step's id (a First-week item, a First 90 days step, a job). */
interface PlanItem {
  planId: Id
  kind: Exclude<Plan['kind'], 'learning'>
  done: number
  total: number
  next: string
}

/** Something due with a contact, by the contact's id only, or with an event, by its id (D8). */
type NetworkItem =
  | {
      contactId: Id
      /** A note the person copied to this contact long enough ago to follow up (#210). */
      kind: 'note-follow-up'
      targetId: Id
    }
  /**
   * A step on the Networking coach's This week list (#526, domain/week.ts), with the contact's relationship, warmth and
   * the days since the last contact; never a name, company, role or note.
   */
  | (Omit<WeekStep, 'key' | 'day'> & {
      kind: WeekKind
      /** Days since the day the step rests on; negative for an event still to come. */
      daysAgo?: number
      relationship?: string
      warmth?: string
      lastContactDaysAgo?: number
    })
  /** A next step the person set with a contact, due in the next week. */
  | { contactId: Id; kind: 'next-step'; inDays: number }

/**
 * Learning in progress: a learning plan by its weeks, or a learning path by its steps (#530). A plan that became a path
 * is counted as its path. The hours logged this week come with the log (#531).
 */
type LearningItem =
  | { planId: Id; weeksDone: number; weeks: number; /** The next week to do, from 1. */ nextWeek: number }
  | { pathId: Id; stepsDone: number; steps: number; /** The week of the next step to do. */ nextWeek: number }

export interface StateSummary {
  today: string
  /** Saved jobs by stage. */
  pipeline: Partial<Record<Status, number>>
  due: DueItem[]
  plans: PlanItem[]
  network: NetworkItem[]
  learning: LearningItem[]
  /** How many items of each list were left out to keep the summary small. */
  more: { due: number; plans: number; network: number; learning: number }
}

export type StateInput = Pick<
  ToolContext,
  | 'targets'
  | 'fits'
  | 'plans'
  | 'paths'
  | 'contacts'
  | 'records'
  | 'sources'
  | 'today'
  | 'drafts'
  | 'interactions'
  | 'events'
>

const DUE_KINDS = new Set<string>(['follow-up', 'prepare', 'follow-up-meeting', 'decide'])

function dueItems({ targets }: StateInput, day: string): DueItem[] {
  const out: DueItem[] = []
  for (const t of targets) {
    // The status and its one date decide these steps; the verdict only matters to a job still to apply for.
    const s = nextStep({ target: t, fit: undefined, verdict: { verdict: null }, today: day })
    if (!DUE_KINDS.has(s.kind)) continue
    const inDays = 'inDays' in s ? s.inDays : undefined
    out.push({
      targetId: t.id,
      kind: s.kind as DueItem['kind'],
      ...('meeting' in s ? { meeting: s.meeting } : {}),
      ...(inDays !== undefined ? { inDays } : {})
    })
  }
  // The soonest first: a follow-up is due now; a meeting or offer with no day set comes last.
  const when = (d: DueItem) => d.inDays ?? (d.kind === 'prepare' || d.kind === 'decide' ? Infinity : 0)
  return out.sort((a, b) => when(a) - when(b))
}

function planItem(plan: Plan, input: StateInput): PlanItem | null {
  const steps = (): { ids: string[]; done: (id: string) => boolean } | null => {
    switch (plan.kind) {
      case 'first-week': {
        const p = firstWeekPlan({ ...input, done: plan.done })
        return { ids: p.steps.map((s) => s.id), done: (id) => p.steps.some((s) => s.id === id && s.done) }
      }
      case 'first-90': {
        const t = input.targets.find((x) => x.id === plan.targetIds[0])
        if (!t) return null
        const ids = firstNinetySteps(t, input.fits.get(t.id), input.records).map((s) => s.id as string)
        return { ids, done: (id) => plan.done.includes(id) }
      }
      case 'outreach': {
        const ids = plan.targetIds.filter((id) => input.targets.some((t) => t.id === id))
        return { ids, done: (id) => plan.done.includes(id) }
      }
      default:
        return null
    }
  }
  const s = steps()
  if (!s || plan.kind === 'learning') return null
  const next = s.ids.find((id) => !s.done(id))
  if (next === undefined) return null
  return { planId: plan.id, kind: plan.kind, done: s.ids.filter(s.done).length, total: s.ids.length, next }
}

function learningItem(plan: Plan): LearningItem | null {
  if (plan.kind !== 'learning') return null
  const weeks = plan.weeks ?? 3
  const done = new Set(plan.done.filter((w) => w >= 0 && w < weeks))
  const next = Array.from({ length: weeks }, (_, i) => i).find((i) => !done.has(i))
  return next === undefined ? null : { planId: plan.id, weeksDone: done.size, weeks, nextWeek: next + 1 }
}

function pathItem(path: LearningPath): LearningItem | null {
  const next = path.steps.find((s) => !s.done)
  if (!next) return null
  const done = path.steps.filter((s) => s.done).length
  return { pathId: path.id, stepsDone: done, steps: path.steps.length, nextWeek: next.week }
}

/** Notes copied to a contact for a job still to apply for, long enough ago to follow up, one per contact. */
function networkItems(input: StateInput, day: string): NetworkItem[] {
  const { drafts = [], contacts, targets } = input
  const known = new Set(contacts.map((c) => c.id))
  const out: NetworkItem[] = []
  for (const d of [...drafts].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (!d.contactId || !known.has(d.contactId) || !d.copiedOn) continue
    if (d.kind === 'follow-up' || d.kind === 'pitch' || isOfferReply(d.kind)) continue
    if (targets.find((t) => t.id === d.targetId)?.status !== 'To apply') continue
    if ((daysBetween(d.copiedOn, day) ?? -1) < COPIED_FOLLOW_UP_DAYS) continue
    if (out.some((n) => n.contactId === d.contactId)) continue
    out.push({ contactId: d.contactId, kind: 'note-follow-up', targetId: d.targetId })
  }
  const { contacts: people, interactions = [], events = [], records } = input
  const steps = weekSteps({
    contacts: people,
    interactions,
    targets,
    events,
    spellings: spellingsOf(records),
    today: day
  })
  for (const { key: _k, day: on, ...st } of steps) {
    void _k
    const c = people.find((x) => x.id === st.contactId)
    const since = daysBetween(on, day)
    const last = daysBetween(c?.lastContact, day)
    out.push({
      ...st,
      ...(since !== undefined ? { daysAgo: since } : {}),
      ...(c?.relationship ? { relationship: c.relationship } : {}),
      ...(c?.warmth ? { warmth: c.warmth } : {}),
      ...(last !== undefined ? { lastContactDaysAgo: last } : {})
    })
  }
  for (const c of people) {
    const inDays = daysBetween(day, c.nextStep?.due ?? '')
    if (inDays !== undefined && inDays >= 0 && inDays < 7) out.push({ contactId: c.id, kind: 'next-step', inDays })
  }
  return out
}

/** The state summary, built by code from the person's data as it is now. */
export function stateSummary(input: StateInput): StateSummary {
  const day = localDay(input.today)
  const pipeline: StateSummary['pipeline'] = {}
  for (const t of input.targets) pipeline[t.status] = (pipeline[t.status] ?? 0) + 1
  const open = input.plans.filter((p) => !p.removed)
  const lists = {
    due: dueItems(input, day),
    plans: open.map((p) => planItem(p, input)).filter((x): x is PlanItem => !!x),
    network: networkItems(input, day),
    learning: [
      ...open.filter((p) => !pathOfPlan(input.paths ?? [], p.id)).flatMap((p) => learningItem(p) ?? []),
      ...(input.paths ?? []).flatMap((p) => pathItem(p) ?? [])
    ]
  }
  const cut = <T>(xs: T[]) => xs.slice(0, MAX_ITEMS)
  return {
    today: day,
    pipeline,
    due: cut(lists.due),
    plans: cut(lists.plans),
    network: cut(lists.network),
    learning: cut(lists.learning),
    more: {
      due: Math.max(0, lists.due.length - MAX_ITEMS),
      plans: Math.max(0, lists.plans.length - MAX_ITEMS),
      network: Math.max(0, lists.network.length - MAX_ITEMS),
      learning: Math.max(0, lists.learning.length - MAX_ITEMS)
    }
  }
}

const plural = (n: number) => `${n} day${n === 1 ? '' : 's'}`
const days = (n: number) => (n === 0 ? 'today' : n > 0 ? `in ${plural(n)}` : `${plural(-n)} ago`)

function dueText(d: DueItem): string {
  const what =
    d.kind === 'follow-up'
      ? 'follow up on the application'
      : d.kind === 'decide'
        ? 'decide on the offer'
        : d.kind === 'prepare'
          ? `prepare for the ${d.meeting}`
          : `follow up after the ${d.meeting}`
  return `job ${d.targetId}: ${what}${d.inDays !== undefined ? ` (its day: ${days(d.inDays)})` : ''}`
}

const WEEK_WORDS: Record<WeekKind, string> = {
  referral: 'ask for a referral',
  reconnect: 'reconnect',
  'follow-up': 'follow up',
  thank: 'thank them',
  event: 'go'
}
const BASIS_WORDS = {
  messaged: 'messaged, no reply logged',
  event: 'listed to follow up with after an event, nothing logged since',
  step: 'the next step they set is past its day',
  intro: 'an intro made, no thank-you logged',
  referral: 'a referral made, no thank-you logged'
}

function networkText(n: NetworkItem): string {
  if (n.kind === 'note-follow-up') return `contact ${n.contactId}: follow up on the note copied for job ${n.targetId}`
  if (n.kind === 'next-step') return `contact ${n.contactId}: the next step they set is due ${days(n.inDays)}`
  const who =
    n.kind === 'event'
      ? `event ${n.eventId}`
      : `contact ${n.contactId} (${[
          n.relationship,
          n.warmth,
          n.lastContactDaysAgo !== undefined ? `last contact ${days(-n.lastContactDaysAgo)}` : 'no last contact'
        ]
          .filter(Boolean)
          .join(', ')})`
  const what = [
    WEEK_WORDS[n.kind],
    n.basis && BASIS_WORDS[n.basis],
    n.daysAgo !== undefined && days(-n.daysAgo),
    n.targetId && `job ${n.targetId}`
  ]
  return `${who}: ${what.filter(Boolean).join(', ')}`
}

const line = <T>(label: string, items: T[], more: number, text: (x: T) => string) =>
  `${label}: ${items.length ? items.map(text).join('; ') : 'none'}${more ? `; and ${more} more` : ''}.`

/** The summary as Claude reads it: one line a section, ids only. */
export function stateText(s: StateSummary): string {
  const stages = Object.entries(s.pipeline).map(([k, n]) => `${k} ${n}`)
  return [
    `Where the search stands today (${s.today}), counted by code. Ids only: ask with the tools for more.`,
    `Saved jobs by stage: ${stages.length ? stages.join(', ') : 'none'}.`,
    line('Due', s.due, s.more.due, dueText),
    line(
      'Open plans',
      s.plans,
      s.more.plans,
      (p) =>
        `plan ${p.planId} (${p.kind}): ${p.done} of ${p.total} steps done, next ${p.kind === 'outreach' ? 'job ' : 'step '}${p.next}`
    ),
    line('Network due', s.network, s.more.network, networkText),
    line('Learning in progress', s.learning, s.more.learning, (l) =>
      'pathId' in l
        ? `path ${l.pathId}: ${l.stepsDone} of ${l.steps} steps done, next step in week ${l.nextWeek}`
        : `plan ${l.planId}: ${l.weeksDone} of ${l.weeks} weeks done, next week ${l.nextWeek}`
    )
  ].join('\n')
}
