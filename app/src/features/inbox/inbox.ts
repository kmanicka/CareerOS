import { checkInbox, type Inbox, type ShownItem } from '../../ai/inbox'
import { missedToSay, periodBefore, runsOf, sinceLastTime, type Since } from '../../domain/briefings'
import { localDay } from '../../domain/days'
import type { Repo } from '../../model/repo'
import type { Coach, Contact, Id, InboxItem, LearningPath, Prefs, Rec, Target } from '../../model/types'
import { LEARN_LIMITS, NETWORK_LIMITS } from '../../runtime/limits'
import type { Runtime } from '../../runtime/types'
import { coachesWith } from '../coaches'
import { nextResourceId } from '../learn'
import { addTarget, normalizeUrl } from '../targets'

// From Claude (PRD v2.5 5.3, #534): what the inbox holds, grouped by kind, and what Accept and Dismiss write. Accept
// runs the same code as the matching card: a job is added as Jobs adds one, a resource as Add a link does. Dismiss
// deletes the item, and Undo puts the document back as it was. Nothing here changes a record until the person accepts.

/** The kinds From Claude groups, in the order it shows them. A briefing has its own card (#538). */
const GROUPS = ['job', 'contactStep', 'resource', 'note', 'event'] as const
export type Kind = (typeof GROUPS)[number]
export type Item<K extends Kind = Kind> = Extract<ShownItem, { kind: K }>

export type Briefing = Extract<ShownItem, { kind: 'briefing' }>

/** The inbox, checked, with what it names. */
export interface View {
  inbox: Inbox
  records: Rec[]
  contacts: Contact[]
  targets: Target[]
  paths: LearningPath[]
  /** The coaches saved: a scheduled coach always is (PRD v2.5 9.2). */
  coaches: Coach[]
  prefs: Prefs
  /** Since last time for each new briefing, by its id (#538): code's, from the activity log. */
  since: Map<Id, Since>
}

const isBriefing = (i: ShownItem): i is Briefing => i.kind === 'briefing'
/** Every briefing that passed the shape check, accepted or not, newest first. */
export const briefingsOf = (v: Pick<View, 'inbox'>) => v.inbox.items.filter(isBriefing)

/**
 * Reads and checks the inbox, with the coaches and the person's choices. With nothing in the inbox, nothing else is
 * read; the activity log only when a briefing is new.
 */
export async function readView(repo: Repo, now: Date): Promise<View> {
  const [docs, coaches, prefs] = await Promise.all([repo.inbox.all(), repo.coaches.all(), repo.prefs()])
  const view: View = {
    inbox: { items: [], dropped: [] },
    records: [],
    contacts: [],
    targets: [],
    paths: [],
    coaches,
    prefs,
    since: new Map()
  }
  if (docs.length === 0) return view
  const [records, contacts, targets, paths] = await Promise.all([
    repo.records.all(),
    repo.contacts.all(),
    repo.targets.all(),
    repo.learningPaths.all()
  ])
  Object.assign(view, {
    inbox: checkInbox(docs, { records, contacts, targets, paths, now, coaches: coachesWith(coaches) }),
    records,
    contacts,
    targets,
    paths
  })
  const all = briefingsOf(view)
  // Since last time: from the coach's briefing before it, or one run back for its first.
  const windows = all
    .filter((b) => !b.accepted)
    .map((b) => {
      const prev = all.find((p) => p.coach === b.coach && p.at < b.at)
      const s = coaches.find((c) => c.id === b.coach)?.schedule
      return { id: b.id, from: prev?.at ?? periodBefore(s, b.at), to: b.at }
    })
  if (windows.length) {
    const first = windows.reduce((a, w) => (w.from < a ? w.from : a), windows[0].from)
    const [log, interactions] = await Promise.all([repo.activity.since(first.slice(0, 10)), repo.interactions.all()])
    for (const w of windows) view.since.set(w.id, sinceLastTime(log, interactions, w.from, w.to))
  }
  return view
}

/** A scheduled coach's run that left no briefing, to say on Today, and how many in a row (PRD v2.5 9.4). */
export interface Missed {
  coach: Coach
  at: Date
  streak: number
}

/** The missed runs to say, one per coach, newest first; none on a break (runsOf). */
export function missedOf(view: View, now: Date): Missed[] {
  const all = briefingsOf(view)
  return view.coaches
    .flatMap((coach) => {
      const runs = runsOf(coach, all, view.prefs, now)
      const at = missedToSay(runs, view.prefs.missedSeen)
      return at ? [{ coach, at, streak: runs.streak }] : []
    })
    .sort((a, b) => b.at.getTime() - a.at.getTime())
}

const isGrouped = (i: ShownItem): i is Item => (GROUPS as readonly string[]).includes(i.kind)

/** Each group with its items: the new ones, and the ones accepted today as a line. Empty groups are left out. */
export function groupsOf(view: Pick<View, 'inbox'>, today: string): { kind: Kind; items: Item[] }[] {
  const shown = view.inbox.items
    .filter(isGrouped)
    .filter((i) => !i.accepted || localDay(new Date(i.accepted.at)) === today)
  return GROUPS.map((kind) => ({ kind, items: shown.filter((i) => i.kind === kind) })).filter((g) => g.items.length)
}

/** The item as stored, for Undo and to mark it accepted; undefined once it is gone. */
async function stored(repo: Repo, id: Id): Promise<InboxItem | undefined> {
  return (await repo.inbox.all()).find((d) => (d as { id?: unknown } | null)?.id === id) as InboxItem | undefined
}

/** Marks an item accepted, with the record it became. */
export async function markAccepted(
  repo: Repo,
  id: Id,
  made: Id | undefined,
  now: Date
): Promise<{ at: string; id?: Id } | null> {
  const doc = await stored(repo, id)
  if (!doc) return null
  const accepted = { at: now.toISOString(), ...(made ? { id: made } : {}) }
  await repo.inbox.put({ ...doc, accepted })
  return accepted
}

/** Dismiss: deletes the item, and says what it was, for Undo; null when it was gone already. */
export async function dismissItem(repo: Repo, id: Id): Promise<InboxItem | null> {
  const doc = await stored(repo, id)
  if (!doc) return null
  await repo.inbox.remove(id)
  return doc
}

/** Deletes the items left out whole that have an id; they could never show. */
export async function dismissDropped(repo: Repo, ids: Id[]): Promise<void> {
  for (const id of ids) await repo.inbox.remove(id)
}

/** Undo: puts a dismissed item back as it was. */
export async function putBack(repo: Repo, doc: InboxItem): Promise<void> {
  const { rev: _rev, ...item } = doc
  void _rev
  await repo.inbox.put(item as InboxItem)
}

/** The posting as Claude found it, kept as the job's source: its own words, never Claude's. */
export function postingText(j: Item<'job'>): string {
  return [`${j.role} at ${j.company}`, j.location, j.posted && `Posted ${j.posted}`, j.says, j.link]
    .filter(Boolean)
    .join('\n')
}

/**
 * Save to Jobs: the job as Jobs adds one, with the company and role given so nothing is read again. A job already
 * saved from the same link is that job.
 */
export async function saveJob(repo: Repo, rt: Runtime, j: Item<'job'>): Promise<{ target: Target; had: boolean }> {
  const want = normalizeUrl(j.link)
  const had = (await repo.targets.all()).find((t) => t.url && normalizeUrl(t.url) === want)
  if (had) return { target: had, had: true }
  const target = await addTarget(repo, rt, {
    url: j.link,
    text: postingText(j),
    company: j.company,
    role: j.role,
    ...(j.location ? { location: j.location } : {}),
    ...(j.posted ? { postedOn: j.posted } : {})
  })
  return { target, had: false }
}

/** Add to This week: the step becomes the contact's next step, due today, so Network lists it this week. */
export async function addStep(repo: Repo, contactId: Id, words: string, today: string): Promise<Contact | null> {
  const c = await repo.contacts.get(contactId)
  if (!c) return null
  const next = { ...c, nextStep: { text: words.slice(0, NETWORK_LIMITS.nextStep), due: today } }
  await repo.contacts.put({ ...next, updatedAt: new Date().toISOString() })
  return next
}

/** Add to my path: the link as a resource found in Claude chat. A link the path has already is that one. */
export async function addResource(
  repo: Repo,
  r: Item<'resource'>,
  pathId: Id,
  today: string
): Promise<LearningPath | 'gone' | 'full'> {
  const path = await repo.learningPaths.get(pathId)
  if (!path) return 'gone'
  if (path.resources.some((x) => x.link === r.link)) return path
  if (path.resources.length >= LEARN_LIMITS.resources) return 'full'
  const resource = {
    id: nextResourceId(path),
    link: r.link,
    title: r.title.slice(0, LEARN_LIMITS.resourceTitle),
    ...(r.says ? { says: r.says.slice(0, LEARN_LIMITS.says) } : {}),
    from: 'claude' as const,
    added: today
  }
  const next = { ...path, resources: [...path.resources, resource], updatedAt: new Date().toISOString() }
  await repo.learningPaths.put(next)
  return next
}
