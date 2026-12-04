import { checkChatPrompt, checkChatSentence, type ChatCheckContext, type ChatRule } from '../honesty/claims'
import type { Repo } from '../model/repo'
import { InboxItemSchema } from '../model/schemas'
import { dueRows } from '../domain/briefings'
import { localDay } from '../domain/days'
import type { Coach, Contact, Id, InboxItem, LearningPath, NextStep, Rec, SentenceItem, Target } from '../model/types'
import { INBOX_LIMITS, MAX_INBOX } from '../runtime/limits'
import { keptSteps } from './next'
import { sentenceSplitter } from './sentences'

// The inbox on the way in (PRD v2.5 5.3, 10.2, decision D5). Claude writes it from the host chat and scheduled runs,
// outside the page, so code reads every item as untrusted: too big, the wrong shape or a link that isn't https:// and
// the whole item is left out, with only the reason kept; an item that names a contact or job the person doesn't have
// is left out too. Every sentence then runs the chat claim check, strictly, and one that fails is dropped with its rule.
// There is no second look here, so a sentence about the person must mark the facts it rests on.

/** Why a whole item was left out. Only the reason is kept, never its words. */
export type InboxDrop = 'too-big' | 'shape' | 'link' | 'missing' | 'claims'

type Of<K extends InboxItem['kind']> = Extract<InboxItem, { kind: K }>
type WithWhy<K extends 'job' | 'contactStep' | 'resource'> = Omit<Of<K>, 'why'> & { why?: SentenceItem }

/** An item that may show: its prose checked, and the rule of each sentence the claim check dropped. */
export type ShownItem = (
  | WithWhy<'job'>
  | WithWhy<'contactStep'>
  | WithWhy<'resource'>
  | (Omit<Of<'note'>, 'text'> & { text: SentenceItem[] })
  | Of<'event'>
  // A briefing's Since last time is code's, from the activity log (#538): Claude's own, if it wrote one, never shows.
  | (Omit<Of<'briefing'>, 'since' | 'next'> & { next: NextStep[] })
) & { leftOut: { rule: ChatRule }[] }

export interface Inbox {
  /** Newest first; accepted ones too, which Today shows as a line. */
  items: ShownItem[]
  /** The items left out whole, so From Claude can say so; `id` when the item had one, to dismiss it. */
  dropped: { id?: Id; why: InboxDrop }[]
}

export interface InboxContext {
  records: Rec[]
  contacts: Contact[]
  targets: Target[]
  paths: LearningPath[]
  now: Date
  /** The coaches, for what each reads: a briefing's Due rows come from what its coach reads (all, for one not here). */
  coaches?: readonly Pick<Coach, 'id' | 'reads'>[]
}

const DAY = 86_400_000
const ALL_READS = ['profile', 'jobs', 'network', 'learning', 'offers']
const bytes = (s: string) => new TextEncoder().encode(s).length
const sentences = (text: string) => {
  const split = sentenceSplitter()
  return [...split.push(text), ...split.end()]
}
/** Not accepted, and older than INBOX_LIMITS.keepDays: cleared on open, never shown. */
const stale = (at: string, accepted: unknown, now: Date) =>
  !accepted && !(now.getTime() - Date.parse(at) <= INBOX_LIMITS.keepDays * DAY)

/** Why an item fails the schema: a link, or anything else. */
function shapeOf(doc: unknown): { ok: true; item: InboxItem } | { ok: false; why: InboxDrop } {
  let json: string | undefined
  try {
    json = JSON.stringify(doc)
  } catch {
    return { ok: false, why: 'shape' }
  }
  if (json === undefined || bytes(json) > INBOX_LIMITS.itemBytes) return { ok: false, why: 'too-big' }
  const r = InboxItemSchema.safeParse(doc)
  if (r.success) return { ok: true, item: r.data }
  return { ok: false, why: r.error.issues.some((i) => i.path.includes('link')) ? 'link' : 'shape' }
}

/**
 * Checks what Claude left in the inbox (PRD v2.5 5.3): the items that may show, newest first, and the ones left out
 * whole. Pure: nothing is written. An item past its days and not accepted is skipped (cleanInbox removes it).
 */
export function checkInbox(docs: unknown[], ctx: InboxContext): Inbox {
  const live = ctx.records.filter((r) => r.prov.review !== 'rejected')
  const contacts = new Map(ctx.contacts.map((c) => [c.id, c]))
  const targets = new Map(ctx.targets.map((t) => [t.id, t]))
  const paths = new Set(ctx.paths.map((p) => p.id))
  // Claude in the host chat may read every record, so any live one may be marked; a rejected one still fails.
  // Strict (#541): no second look and no person reads it first, so "I" reporting a deed fails as well as an outward
  // action, and a saved job's company is never the person's employer.
  const base: ChatCheckContext = {
    records: ctx.records,
    sent: new Set(live.map((r) => r.id)),
    pastedText: ctx.targets.map((t) => [t.company, t.role, t.pay ?? ''].join('\n')),
    companies: ctx.targets.map((t) => t.company),
    strict: true
  }
  const dropped: Inbox['dropped'] = []
  const valid: InboxItem[] = []
  for (const doc of docs) {
    const s = shapeOf(doc)
    const id = (doc as { id?: unknown } | null)?.id
    if (!s.ok) {
      dropped.push({ ...(typeof id === 'string' && id ? { id } : {}), why: s.why })
      continue
    }
    if (!stale(s.item.at, s.item.accepted, ctx.now)) valid.push(s.item)
  }
  const ids = new Set(valid.map((i) => i.id))

  const items: ShownItem[] = []
  for (const item of valid) {
    const leftOut: { rule: ChatRule }[] = []
    /** The sentences that pass; a sentence about the person must mark its facts (no second look here). */
    const check = (text: string, c: ChatCheckContext = base): SentenceItem[] =>
      sentences(text).flatMap((s) => {
        const r = checkChatSentence(s, c)
        if (!r.ok) leftOut.push({ rule: r.rule })
        else if (r.unmarked) leftOut.push({ rule: 'says-more' })
        else if (r.text) return [{ text: r.text, facts: r.facts }]
        return []
      })
    /** One sentence of why, or none: a why that fails is left out and the item shows without it. */
    const why = (text: string | undefined, c: ChatCheckContext = base) => {
      if (!text) return {}
      const [first, ...more] = check(text, c)
      return first && more.length === 0 ? { why: first } : {}
    }
    const missing = () => dropped.push({ id: item.id, why: 'missing' })

    if (item.kind === 'job') {
      const { why: said, ...rest } = item
      const job = { company: item.company, role: item.role, posting: [item.location ?? '', item.says ?? ''].join('\n') }
      items.push({ ...rest, ...why(said, { ...base, job }), leftOut })
    } else if (item.kind === 'contactStep') {
      const who = contacts.get(item.contactId)
      if (!who || (item.targetId && !targets.has(item.targetId))) {
        missing()
        continue
      }
      // The person's own contact may be named in the why: their words, never evidence about the person.
      const own = {
        ...base,
        pastedText: [...(base.pastedText ?? []), [who.name, who.company, who.role ?? ''].join('\n')]
      }
      const { why: said, ...rest } = item
      items.push({ ...rest, ...why(said, own), leftOut })
    } else if (item.kind === 'resource') {
      const { pathId, why: said, ...rest } = item
      items.push({ ...rest, ...(pathId && paths.has(pathId) ? { pathId } : {}), ...why(said), leftOut })
    } else if (item.kind === 'note') {
      const text = check(item.text)
      if (text.length === 0) dropped.push({ id: item.id, why: 'claims' })
      else items.push({ ...item, text, leftOut })
    } else if (item.kind === 'event') {
      items.push({ ...item, leftOut })
    } else {
      // A briefing's Due is code's (#541), from the saved jobs' days and the contacts' next steps as far as its coach
      // reads, as on open (#539): Claude's rows, and any date in them, never show. It keeps the steps that name what
      // the person has; a step whose why fails shows without it.
      const reads = ctx.coaches?.find((c) => c.id === item.coach)?.reads ?? ALL_READS
      const due = dueRows(reads, ctx.targets, ctx.contacts, localDay(ctx.now))
      const next = keptSteps({ targets: ctx.targets, records: ctx.records }, item.next)
        .filter((s) => !s.prompt || checkChatPrompt(s.prompt, base).ok)
        .map(({ why: w, ...step }): NextStep => ({ ...step, ...why(w) }))
      const { since: _since, ...rest } = item
      void _since
      items.push({ ...rest, due, next, found: item.found.filter((f) => ids.has(f)), leftOut })
    }
  }
  items.sort((a, b) => b.at.localeCompare(a.at))
  return { items, dropped }
}

/** Reads and checks the inbox. Nothing is read beyond the inbox while it is empty. */
export async function loadInbox(repo: Repo, now = new Date()): Promise<Inbox> {
  const docs = await repo.inbox.all()
  if (docs.length === 0) return { items: [], dropped: [] }
  const [records, contacts, targets, paths, coaches] = await Promise.all([
    repo.records.all(),
    repo.contacts.all(),
    repo.targets.all(),
    repo.learningPaths.all(),
    repo.coaches.all()
  ])
  return checkInbox(docs, { records, contacts, targets, paths, now, coaches })
}

/** How many new items From Claude has: shown and not yet accepted. Dismissed ones are gone. */
export const newCount = (inbox: Inbox) => inbox.items.filter((i) => !i.accepted).length

/**
 * The inbox's clean-up on open (PRD v2.5 5.3): an item neither accepted nor dismissed goes after keepDays, and one
 * with no time it can be read by goes too. Past MAX_INBOX, the oldest accepted ones go first, then the oldest. An
 * item with no id code can name is left. Says how many went.
 */
export async function cleanInbox(repo: Repo, now = new Date()): Promise<number> {
  const kept: { id: Id; at: number; accepted: boolean }[] = []
  const gone: Id[] = []
  for (const doc of await repo.inbox.all()) {
    const d = (doc ?? {}) as { id?: unknown; at?: unknown; accepted?: unknown }
    if (typeof d.id !== 'string' || !d.id) continue
    const at = typeof d.at === 'string' ? d.at : ''
    if (stale(at, d.accepted, now)) gone.push(d.id)
    else kept.push({ id: d.id, at: Date.parse(at) || 0, accepted: !!d.accepted })
  }
  if (kept.length > MAX_INBOX) {
    kept.sort((a, b) => Number(b.accepted) - Number(a.accepted) || a.at - b.at)
    gone.push(...kept.slice(0, kept.length - MAX_INBOX).map((k) => k.id))
  }
  for (const id of gone) await repo.inbox.remove(id)
  return gone.length
}
