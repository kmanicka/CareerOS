import {
  ACTIVITY_KEEP_DAYS,
  CAPS,
  DIAGNOSTICS_KEEP,
  DIAGNOSTICS_KEEP_DAYS,
  MAX_EVENTS,
  MAX_INTERACTIONS,
  MAX_LEARN_LOG,
  MAX_LEARNING_PATHS,
  MAX_OWN_COACHES,
  PAGE_BYTES,
  SHARDS,
  SHARD_CAP
} from '../runtime/limits'
import type { Runtime } from '../runtime/types'
import { ConflictError, FullError } from './errors'
import { newId } from './ids'
import { ENDED, isBuiltInCoach } from './types'
import type {
  Activity,
  ActivityDay,
  Alias,
  BackupHead,
  CareerBreak,
  Coach,
  Diagnostic,
  DiagnosticDay,
  Contact,
  Conversation,
  ConversationHead,
  Direction,
  Draft,
  EligibilityAnswer,
  FitRead,
  Id,
  InboxItem,
  Interaction,
  KeptPlans,
  LearnLogEntry,
  LearningPath,
  NetworkEvent,
  Offer,
  Message,
  Plan,
  Prefs,
  Rec,
  Review,
  ResumeDoc,
  Run,
  Source,
  Story,
  Target
} from './types'

interface Col<T> {
  all(): Promise<T[]>
  get(id: Id): Promise<T | null>
  /** A checked save (see `checked`): says the rev it wrote. */
  put(doc: T): Promise<number>
  remove(id: Id): Promise<void>
}

/** The conversations, each saved as its head and its messages in pages (see PAGE_BYTES). */
interface Chats {
  /** Every conversation's head, without its messages. */
  list(): Promise<ConversationHead[]>
  get(id: Id): Promise<Conversation | null>
  /**
   * Saves the whole conversation: its pages first, then its head, then it removes pages it no longer needs. The head's
   * rev is checked before any page is written (ConflictError). Says the rev it wrote.
   */
  save(conv: Conversation): Promise<number>
  /** Removes the head first, so a delete that fails partway never lists a conversation with missing messages. */
  remove(id: Id): Promise<void>
}

/** Backups kept in the account before a migration: each a head and the backup's JSON in pages (see PAGE_BYTES). */
interface Backups {
  /**
   * Saves the JSON (pages first, then the head), then keeps only the latest KEEP_BACKUPS. `at` is when it was taken,
   * now unless given (a backup moved from an older place keeps its own time).
   */
  save(json: string, at?: string): Promise<BackupHead>
  /** Every head, newest first. */
  list(): Promise<BackupHead[]>
  /** The whole JSON, or null; a missing page makes it fail rather than return part of a backup. */
  get(id: Id): Promise<string | null>
}

/**
 * The append-only activity log behind Done so far (docs/specs/model.md, Activity). Nothing changes or removes one entry.
 * Not split into buckets: it keeps at most ACTIVITY_KEEP_DAYS day documents, under one read's LIST_LIMIT.
 */
interface ActivityLog {
  /**
   * Adds the entries to the day of the first one's `at`, in one checked save; on a conflict (another window added to
   * that day first) it reads the day again and tries once more. Starting a day removes days over ACTIVITY_KEEP_DAYS old.
   */
  append(...entries: Activity[]): Promise<void>
  /** Every entry kept from this day ('YYYY-MM-DD') on, oldest day first; every entry kept when no day is given. */
  since(day?: string): Promise<Activity[]>
  /** The day documents as stored, for a backup file. */
  days(): Promise<ActivityDay[]>
  /** Writes a day document from a backup file. */
  restoreDay(day: ActivityDay): Promise<void>
}

/**
 * The content-free log of Claude calls shown in Settings (docs/specs/model.md, Diagnostics). Not the person's data:
 * backups never hold it, and Delete everything removes it.
 */
interface DiagnosticsLog {
  /**
   * Adds the entries to the day of the first one's `at`, in one checked save; on a conflict it reads the day again and
   * tries once more. Then it removes the oldest days while more than DIAGNOSTICS_KEEP entries are kept.
   */
  append(...entries: Diagnostic[]): Promise<void>
  /** Every entry kept, oldest first. */
  all(): Promise<Diagnostic[]>
  /** Removes every entry. */
  clear(): Promise<void>
}

/** The kinds kept in SHARDS buckets each (docs/specs/model.md, "Reading and size limits"). */
export type Sharded = keyof typeof CAPS
export const SHARDED: readonly Sharded[] = ['sources', 'records', 'targets', 'fitReads', 'resumes']

export interface Repo {
  sources: Col<Source>
  records: Col<Rec>
  targets: Col<Target>
  fitReads: Col<FitRead>
  resumes: Col<ResumeDoc>
  /** The contacts the person added (docs/specs/chat.md). A contact's note is kept in `private`, read back in here. */
  contacts: Col<Contact>
  /** Career breaks the person added (PRD 6.5). A break's reason is kept in `private`, read back in here. */
  careerBreaks: Col<CareerBreak>
  /** The First-week plan and learning plans; cards in conversations point at them (PRD 11.1). */
  plans: Col<Plan>
  /** Draft messages; cards in conversations point at them (PRD 9.10, 11.1). */
  drafts: Col<Draft>
  /** Other names for organisations, schools and products that are not a record's own (PRD 11.1). */
  aliases: Col<Alias>
  /** Interview stories built from the person's facts (#354, docs/specs/interviews.md). */
  stories: Col<Story>
  /** Offers the person received, with the figures they typed (#358, docs/specs/offers.md). */
  offers: Col<Offer>
  /**
   * Built-in coaches the person edited, under their own ids, and the person's own coaches (PRD v2.5 6.4). A new one of
   * their own past MAX_OWN_COACHES is refused (FullError).
   */
  coaches: Col<Coach>
  /**
   * The network log (PRD v2.5 7.2): a new line past MAX_INTERACTIONS is refused (FullError). A line's note is kept in
   * `private`, read back in here.
   */
  interactions: Col<Interaction>
  /** Events and communities (PRD v2.5 7.3): a new one past MAX_EVENTS is refused (FullError). */
  events: Col<NetworkEvent>
  /** Learning paths (PRD v2.5 8.1): a new one past MAX_LEARNING_PATHS is refused (FullError). */
  learningPaths: Col<LearningPath>
  /** The learning log (PRD v2.5 8.2): a new line past MAX_LEARN_LOG is refused (FullError). */
  learnLog: Col<LearnLogEntry>
  /**
   * The inbox (PRD v2.5 5.3): written by Claude outside the page, so `all` gives each document unread, for `ai/inbox.ts`
   * to check. The app only marks an item accepted (`put`) and removes one; it never adds one.
   */
  inbox: { all(): Promise<unknown[]>; put(item: InboxItem): Promise<number>; remove(id: Id): Promise<void> }
  /**
   * Multi-step workflows, so a reload resumes one (docs/specs/model.md, Runs; model/runs.ts). Working state: Delete
   * everything removes them, and backups never hold them.
   */
  runs: Col<Run> & { /** Those not ended: pending, running, waiting or paused. */ unfinished(): Promise<Run[]> }
  activity: ActivityLog
  diagnostics: DiagnosticsLog
  /** Small single documents the app keeps by name (the LinkedIn snapshot and its edits). */
  meta: { get<T>(id: Id): Promise<T | null>; put<T>(id: Id, doc: T): Promise<number>; remove(id: Id): Promise<void> }
  chats: Chats
  /** Taken before a migration (model/migrate.ts). Delete everything removes them; backup files never hold them. */
  backups: Backups
  /** The plans of conversations deleted before 2-plans (see KeptPlans): read by that step, never written since. */
  keptPlans: Col<KeptPlans>
  /** The person's display choices; the defaults when none are saved. The notice period comes from `private`. */
  prefs(): Promise<Prefs>
  /**
   * Changes only the choices given, keeping the rest, as they are stored now (it never conflicts). A notice period
   * given is kept in `private`.
   */
  setPrefs(p: Partial<Prefs>): Promise<void>
  direction(): Promise<Direction | null>
  setDirection(d: Direction): Promise<number>
  /** What the person said about must-haves (see EligibilityAnswer), kept in `private`. */
  answers(): Promise<EligibilityAnswer[]>
  /** Saves an answer, replacing any with the same key. */
  setAnswer(a: EligibilityAnswer): Promise<void>
  removeAnswer(key: string): Promise<void>
  setReview(recordId: Id, review: Review): Promise<void>
  /**
   * Also removes the records that came from it, and the LinkedIn snapshot and edits read from it. The source goes last,
   * so after a failed write it is still there and removing it again finishes the job.
   */
  removeSource(sourceId: Id): Promise<void>
  latestFit(targetId: Id): Promise<FitRead | null>
  /** Keeps only the latest five fit reads and the latest five resumes for one job. */
  pruneVersions(targetId: Id): Promise<void>
  /**
   * Removes everything, reading each collection again until it is empty, then checks that nothing is left (it throws
   * if anything is). `onProgress(done, total)` is called first with 0, then after each removal; `total` can grow.
   * `keepBackups` leaves the backups kept in the account and the diagnostics log, for a restore from a file.
   */
  wipe(onProgress?: (done: number, total: number) => void, opts?: { keepBackups?: boolean }): Promise<void>
  /** How many of each split kind its last full read (`all()`) found, kept up to date by its saves and removals. */
  counts(): Partial<Record<Sharded, number>>
  /**
   * Migration step `2-shards`: moves every document of each split kind from its one collection of before into its
   * bucket, writing the new one before removing the old one, and reads the old collection again until it is empty.
   * A copy already in its bucket is kept. Documents are moved as they are (their rev too); nothing is refused.
   */
  splitFlat(): Promise<void>
  /**
   * Migration step `4-us-private` (PRD v2.5 10.3): moves the must-have answers, the notice period, contact notes and
   * career-break reasons into `private`, writing each new document before taking the field from the old one, so a run
   * that stops partway resumes. The answers in meta `eligibility` pass through `fix` on the way; answers already in
   * `private` are kept as they are, so a run again never fixes them twice.
   */
  movePrivate(fix: (answers: EligibilityAnswer[]) => EligibilityAnswer[]): Promise<void>
}

/**
 * The fields that must never reach Claude (PRD v2.5 10.3) are kept in one collection, `private`, which the skill never
 * reads in the host chat: the must-have answers (`eligibility`), the notice period (`notice`), and one document per
 * contact note (`note:<contact id>`) and per career-break reason (`reason:<break id>`), and the interactions log's notes
 * in SHARDS documents (`log:<n>`, by shardOf the line's id), so one read of `private` stays under LIST_LIMIT with 500
 * contact notes and 900 log notes. The repo joins them back in, so the rest of the app reads a contact, a break, a log
 * line and the prefs as before.
 */
const PRIVATE = 'private'
const ELIGIBILITY = 'eligibility'
const NOTICE = 'notice'
/** A contact's note or a break's reason, kept apart from it. */
interface PrivateText {
  id: Id
  text: string
}
type Eligibility = { id?: Id; answers: EligibilityAnswer[]; rev?: number }
/** The notes of the log lines whose ids fall in one bucket, by line id. */
interface PrivateLog {
  id: Id
  notes: Record<Id, string>
  rev?: number
}
const logId = (id: Id) => `log:${shardOf(id)}`

// The small named documents the app keeps; `setup` remembers that first-run setup was skipped, `schema` the data's
// version (model/migrate.ts).
const META_KEYS = ['direction', 'linkedin', 'linkedinEdits', 'setup', 'eligibility', 'prefs', 'upgrade', 'schema']
const KEEP_VERSIONS = 5
const KEEP_BACKUPS = 2
const BACKUP_COLLECTIONS = ['backups', 'backupPages']
/** A restore from a file keeps these: they are not in the file. */
const KEPT_ON_RESTORE = [...BACKUP_COLLECTIONS, 'diagnostics']

/** FNV-1a (32-bit) of the id's UTF-8 bytes, mod SHARDS: the bucket an id is kept in. It never changes. */
export function shardOf(id: Id): number {
  let h = 0x811c9dc5
  for (const b of new TextEncoder().encode(id)) h = Math.imul(h ^ b, 0x01000193) >>> 0
  return h % SHARDS
}
/** A bucket's collection name, `records_3`. The db's path rules for '.' are not written down, so `_`. */
export const bucketName = (name: Sharded, n: number) => `${name}_${n}`
/** The kind a stored collection holds: `records` for `records_3`, else the name itself. */
export const baseOf = (name: string): string => {
  const m = /^(.+)_\d+$/.exec(name)
  return m && (SHARDED as readonly string[]).includes(m[1]) ? m[1] : name
}
const BUCKETS = SHARDED.flatMap((name) => Array.from({ length: SHARDS }, (_, n) => bucketName(name, n)))
/**
 * Every stored collection. The split kinds are listed under their one name of before too: data from before migration
 * step `2-shards` is there, and wipe and migrate must still see it.
 */
export const COLLECTIONS: readonly string[] = [
  ...SHARDED,
  ...BUCKETS,
  'contacts',
  'careerBreaks',
  'plans',
  'drafts',
  'aliases',
  'stories',
  'offers',
  'coaches',
  'interactions',
  'events',
  'learningPaths',
  'learnLog',
  'inbox',
  'private',
  'runs',
  'activity',
  'diagnostics',
  'conversations',
  'messages',
  'keptPlans',
  'backups',
  'backupPages',
  'meta'
]
const DEFAULT_PREFS: Prefs = { showChecks: false }

type StoredHead = ConversationHead & { pages: number }
interface Page {
  id: Id
  conversationId: Id
  page: number
  messages: Message[]
}
const bytes = (x: unknown) => new TextEncoder().encode(JSON.stringify(x)).length
const pageId = (conversationId: Id, n: number) => `${conversationId}:${n}`

interface BackupPage {
  id: Id
  backupId: Id
  page: number
  text: string
}

/**
 * Splits text into pieces whose JSON is at most PAGE_BYTES. One UTF-16 unit of a backup's JSON is at most 3 bytes as
 * UTF-8 or as an escape (`\"` is 2), so a third of PAGE_BYTES always fits; a surrogate pair is never split.
 * @internal test seam
 */
export function splitText(text: string): string[] {
  const size = Math.floor((PAGE_BYTES - 2) / 3)
  const out: string[] = []
  let i = 0
  while (i < text.length) {
    let end = Math.min(i + size, text.length)
    const last = text.charCodeAt(end - 1)
    if (end < text.length && last >= 0xd800 && last <= 0xdbff) end--
    out.push(text.slice(i, end))
    i = end
  }
  return out
}

/**
 * Splits messages into pages of at most PAGE_BYTES, in order. A message that is bigger than a page on its own gets a
 * page of its own (the chat feature keeps every message well under a page, see MAX_PASTE_BYTES).
 * @internal test seam
 */
export function paginate(messages: Message[]): Message[][] {
  const pages: Message[][] = []
  let cur: Message[] = []
  let size = 0
  for (const m of messages) {
    const b = bytes(m) + 1
    if (cur.length && size + b > PAGE_BYTES) {
      pages.push(cur)
      cur = []
      size = 0
    }
    cur.push(m)
    size += b
  }
  if (cur.length) pages.push(cur)
  return pages
}

const DAY_MS = 86_400_000
/** The day an activity entry is kept under: the UTC day of its time. */
const dayOf = (at: string) => new Date(at).toISOString().slice(0, 10)
/** The id of a day's document: the day itself, then 'YYYY-MM-DD:1' and on once a page is full. */
const dayPageId = (day: string, n: number) => (n === 0 ? day : `${day}:${n}`)

/** A document's save count; one saved before saves were counted has none, which counts as 0. */
const revOf = (doc: unknown): number => (doc as { rev?: number } | null)?.rev ?? 0

export function createRepo(store: Runtime['store']): Repo {
  /**
   * Every write goes through here. It reads the stored document first: if there is one and its rev is not the rev
   * `doc` was read with (a missing rev on either is 0), someone else saved it since, and it throws ConflictError
   * without writing. Otherwise it writes `doc` with rev one higher (1 for a new document) and says that rev.
   * The read and the write are two calls, so two saves landing within one write of each other can still both pass
   * (docs/specs/model.md, Known limits). `onNew` runs before a new document is written, and may refuse it by throwing.
   */
  const checked = async <T>(name: string, id: Id, doc: T, onNew?: () => void): Promise<number> => {
    const cur = await store.get(name, id)
    if (cur && revOf(cur) !== revOf(doc)) throw new ConflictError(baseOf(name), id)
    if (!cur) onNew?.()
    const rev = cur ? revOf(cur) + 1 : 1
    await store.put(name, id, { ...doc, rev })
    return rev
  }
  const col = <T extends { id: Id }>(name: string): Col<T> => ({
    all: () => store.list<T>(name),
    get: (id) => store.get<T>(name, id),
    put: (doc) => checked(name, doc.id, doc),
    remove: (id) => store.remove(name, id)
  })
  // Per split kind, how many each bucket held at its last full read; none until the first.
  const counts = new Map<Sharded, number[]>()
  // The split kinds whose collection of before is known to be empty, so all() stops reading it.
  const flatEmpty = new Set<Sharded>()
  const sharded = <T extends { id: Id }>(name: Sharded): Col<T> => {
    const bucket = (id: Id) => bucketName(name, shardOf(id))
    const room = (n: number) => () => {
      const c = counts.get(name)
      if (!c) return
      if (c.reduce((a, b) => a + b, 0) >= CAPS[name] || c[n] >= SHARD_CAP) throw new FullError(name)
    }
    const add = (n: number, by: number) => {
      const c = counts.get(name)
      if (c) c[n] = Math.max(0, c[n] + by)
    }
    return {
      async all() {
        const lists = await Promise.all(Array.from({ length: SHARDS }, (_, n) => store.list<T>(bucketName(name, n))))
        counts.set(
          name,
          lists.map((l) => l.length)
        )
        const out = lists.flat()
        // Until migration step `2-shards` has moved them, documents of before are still in the one collection.
        if (!flatEmpty.has(name)) {
          const flat = await store.list<T>(name)
          if (flat.length === 0) flatEmpty.add(name)
          const seen = new Set(out.map((d) => d.id))
          out.push(...flat.filter((d) => !seen.has(d.id)))
        }
        // By id, as one collection of the db lists them, so the order does not depend on the buckets.
        return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      },
      get: (id) => store.get<T>(bucket(id), id),
      async put(doc) {
        const n = shardOf(doc.id)
        const rev = await checked(bucket(doc.id), doc.id, doc, room(n))
        if (rev === 1) add(n, 1)
        return rev
      },
      async remove(id) {
        await store.remove(bucket(id), id)
        add(shardOf(id), -1)
      }
    }
  }
  const sources = sharded<Source>('sources')
  const records = sharded<Rec>('records')
  const targets = sharded<Target>('targets')
  const fitReads = sharded<FitRead>('fitReads')
  const resumes = sharded<ResumeDoc>('resumes')
  /**
   * A collection whose one private field is kept in `private` under `pid(id)`, and read back in. A document from before
   * format 4 still holding the field inline is read with it, until the migration moves it. A save writes the document
   * first (checked), then its private text, or removes that when there is none; a removal goes the same way.
   */
  const joined = <T extends { id: Id }>(name: string, field: keyof T & string, pid: (id: Id) => Id): Col<T> => {
    const base = col<T>(name)
    const join = (doc: T, kept: PrivateText | null | undefined): T => (kept ? { ...doc, [field]: kept.text } : doc)
    return {
      async all() {
        const [docs, kept] = await Promise.all([base.all(), store.list<PrivateText>(PRIVATE)])
        const byId = new Map(kept.map((k) => [k.id, k]))
        return docs.map((d) => join(d, byId.get(pid(d.id))))
      },
      async get(id) {
        const [doc, kept] = await Promise.all([base.get(id), store.get<PrivateText>(PRIVATE, pid(id))])
        return doc && join(doc, kept)
      },
      async put(doc) {
        const { [field]: text, ...rest } = doc as T & Record<string, unknown>
        const rev = await base.put(rest as unknown as T)
        if (typeof text === 'string' && text)
          await store.put<PrivateText>(PRIVATE, pid(doc.id), { id: pid(doc.id), text })
        else await store.remove(PRIVATE, pid(doc.id))
        return rev
      },
      async remove(id) {
        await base.remove(id)
        await store.remove(PRIVATE, pid(id))
      }
    }
  }
  const noteId = (id: Id) => `note:${id}`
  const reasonId = (id: Id) => `reason:${id}`
  const contacts = joined<Contact>('contacts', 'note', noteId)
  const careerBreaks = joined<CareerBreak>('careerBreaks', 'reason', reasonId)
  const keptPlans = col<KeptPlans>('keptPlans')
  const plans = col<Plan>('plans')
  const stories = col<Story>('stories')
  const offers = col<Offer>('offers')
  const coachCol = col<Coach>('coaches')
  const coaches: Col<Coach> = {
    ...coachCol,
    async put(doc) {
      if (!isBuiltInCoach(doc.id) && !(await coachCol.get(doc.id))) {
        const own = (await coachCol.all()).filter((c) => !isBuiltInCoach(c.id)).length
        if (own >= MAX_OWN_COACHES) throw new FullError('coaches')
      }
      return coachCol.put(doc)
    }
  }
  // How many documents a capped collection held at its last full read; none until the first.
  const capCounts = new Map<string, number>()
  /**
   * A collection that refuses a new document past `max` (FullError); saving one already kept is not new. It counts
   * from its last full read, reading once before its first new document, so a restore doesn't read it again per write.
   */
  const capped = <T extends { id: Id }>(name: string, max: number): Col<T> => {
    const base = col<T>(name)
    const all = async () => {
      const docs = await base.all()
      capCounts.set(name, docs.length)
      return docs
    }
    return {
      ...base,
      all,
      async put(doc) {
        if (!capCounts.has(name)) await all()
        const rev = await checked(name, doc.id, doc, () => {
          if ((capCounts.get(name) ?? 0) >= max) throw new FullError(name)
        })
        if (rev === 1) capCounts.set(name, (capCounts.get(name) ?? 0) + 1)
        return rev
      },
      async remove(id) {
        const had = await base.get(id)
        await base.remove(id)
        if (had && capCounts.has(name)) capCounts.set(name, Math.max(0, capCounts.get(name)! - 1))
      }
    }
  }
  /**
   * Sets or clears one log line's note in its bucket. Two windows writing the same bucket at once: the later one
   * reads it again and tries again, so neither note is lost.
   */
  const setLogNote = async (id: Id, text: string | undefined) => {
    for (let tries = 0; ; tries++) {
      const cur = await store.get<PrivateLog>(PRIVATE, logId(id))
      if (!text && !cur?.notes[id]) return
      const notes = { ...cur?.notes }
      if (text) notes[id] = text
      else delete notes[id]
      try {
        await checked<PrivateLog>(PRIVATE, logId(id), { id: logId(id), notes, rev: cur?.rev })
        return
      } catch (e) {
        if (!(e instanceof ConflictError) || tries >= 2) throw e
      }
    }
  }
  const withNote = (doc: Interaction, note: string | undefined): Interaction => (note ? { ...doc, note } : doc)
  const lines = capped<Interaction>('interactions', MAX_INTERACTIONS)
  const interactions: Col<Interaction> = {
    async all() {
      const [docs, kept] = await Promise.all([lines.all(), store.list<PrivateLog>(PRIVATE)])
      const logs = kept.filter((k) => typeof k.id === 'string' && k.id.startsWith('log:'))
      const notes: Record<Id, string> = Object.assign({}, ...logs.map((k) => k.notes))
      return docs.map((d) => withNote(d, notes[d.id]))
    },
    async get(id) {
      const [doc, log] = await Promise.all([lines.get(id), store.get<PrivateLog>(PRIVATE, logId(id))])
      return doc && withNote(doc, log?.notes[id])
    },
    async put(doc) {
      const { note, ...rest } = doc
      const rev = await lines.put(rest)
      await setLogNote(doc.id, note)
      return rev
    },
    async remove(id) {
      await lines.remove(id)
      await setLogNote(id, undefined)
    }
  }
  const events = capped<NetworkEvent>('events', MAX_EVENTS)
  const learningPaths = capped<LearningPath>('learningPaths', MAX_LEARNING_PATHS)
  const learnLog = capped<LearnLogEntry>('learnLog', MAX_LEARN_LOG)
  const inbox = col<InboxItem>('inbox')
  const drafts = col<Draft>('drafts')
  const aliases = col<Alias>('aliases')
  const runCol = col<Run>('runs')
  const runs: Repo['runs'] = {
    ...runCol,
    unfinished: async () => (await runCol.all()).filter((r) => !ENDED.includes(r.status))
  }
  // This window's appends run one after another, in order: two at once could both read a day as missing and both
  // write it, so one entry would be lost (the checked save can't tell within one write, see Known limits).
  let appending: Promise<unknown> = Promise.resolve()
  const appendNow = async (entries: Activity[]) => {
    if (entries.length === 0) return
    const day = dayOf(entries[0].at)
    const once = async () => {
      // The day's last page, and its place.
      let n = 0
      let cur = await store.get<ActivityDay>('activity', day)
      while (cur) {
        const next = await store.get<ActivityDay>('activity', dayPageId(day, n + 1))
        if (!next) break
        cur = next
        n++
      }
      if (cur && bytes([...cur.entries, ...entries]) <= PAGE_BYTES) {
        await checked<ActivityDay>('activity', cur.id, { ...cur, entries: [...cur.entries, ...entries] })
        return
      }
      const id = dayPageId(day, cur ? n + 1 : 0)
      await checked<ActivityDay>('activity', id, { id, entries })
      if (cur) return
      // A new day: days older than ACTIVITY_KEEP_DAYS go.
      const oldest = dayOf(new Date(Date.parse(entries[0].at) - ACTIVITY_KEEP_DAYS * DAY_MS).toISOString())
      for (const d of await store.list<ActivityDay>('activity'))
        if (d.id.slice(0, 10) < oldest) await store.remove('activity', d.id)
    }
    try {
      await once()
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e
      await once()
    }
  }
  const activity: ActivityLog = {
    append(...entries) {
      const run = appending.then(() => appendNow(entries))
      appending = run.catch(() => undefined)
      return run
    },
    async since(day = '') {
      const days = (await activity.days()).filter((d) => d.id.slice(0, 10) >= day)
      return days.flatMap((d) => d.entries)
    },
    async days() {
      const days = await store.list<ActivityDay>('activity')
      // By day, then by page: 'YYYY-MM-DD' first, then ':1', ':2', … ':10' by number.
      const key = (id: string) => [id.slice(0, 10), Number(id.slice(11) || 0)] as const
      return days.sort((a, b) => {
        const [da, na] = key(a.id)
        const [db, nb] = key(b.id)
        return da < db ? -1 : da > db ? 1 : na - nb
      })
    },
    restoreDay: async (d) => {
      await checked<ActivityDay>('activity', d.id, d)
    }
  }
  // Like the activity log, this window's appends run one after another.
  let diagnosing: Promise<unknown> = Promise.resolve()
  const byDay = (a: { id: Id }, b: { id: Id }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  const diagnoseNow = async (entries: Diagnostic[]) => {
    if (entries.length === 0) return
    const day = dayOf(entries[0].at)
    const once = async () => {
      const cur = await store.get<DiagnosticDay>('diagnostics', day)
      let all = [...(cur?.entries ?? []), ...entries]
      // A day's document stays under a page: its oldest entries go first.
      while (all.length > 1 && bytes(all) > PAGE_BYTES) all = all.slice(Math.ceil(all.length / 10))
      await checked<DiagnosticDay>('diagnostics', day, { ...(cur ?? { id: day }), id: day, entries: all })
    }
    try {
      await once()
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e
      await once()
    }
    // The oldest days go while more than DIAGNOSTICS_KEEP entries are kept, or more than DIAGNOSTICS_KEEP_DAYS days;
    // this day stays.
    const days = (await store.list<DiagnosticDay>('diagnostics')).sort(byDay)
    let total = days.reduce((n, d) => n + d.entries.length, 0)
    for (let i = 0; i < days.length && days[i].id !== day; i++) {
      if (total <= DIAGNOSTICS_KEEP && days.length - i <= DIAGNOSTICS_KEEP_DAYS) break
      await store.remove('diagnostics', days[i].id)
      total -= days[i].entries.length
    }
  }
  const diagnostics: DiagnosticsLog = {
    append(...entries) {
      const run = diagnosing.then(() => diagnoseNow(entries))
      diagnosing = run.catch(() => undefined)
      return run
    },
    async all() {
      const days = (await store.list<DiagnosticDay>('diagnostics')).sort(byDay)
      return days.flatMap((d) => d.entries)
    },
    async clear() {
      // At most DIAGNOSTICS_KEEP_DAYS days, so one read finds them all; it reads again to check.
      const removed = new Set<Id>()
      for (let days = await store.list<DiagnosticDay>('diagnostics'); days.length > 0;) {
        for (const d of days) {
          if (removed.has(d.id)) throw new Error(`Clear diagnostics: ${d.id} is still there after it was removed`)
          removed.add(d.id)
          await store.remove('diagnostics', d.id)
        }
        days = await store.list<DiagnosticDay>('diagnostics')
      }
    }
  }
  const chats: Chats = {
    async list() {
      const heads = await store.list<StoredHead>('conversations')
      return heads.map(({ pages: _pages, ...head }) => head)
    },
    async get(id) {
      const head = await store.get<StoredHead>('conversations', id)
      if (!head) return null
      const { pages, ...rest } = head
      const messages: Message[] = []
      for (let n = 0; n < pages; n++) {
        const page = await store.get<Page>('messages', pageId(id, n))
        if (!page) throw new Error(`Conversation ${id}: page ${n} is missing`)
        messages.push(...page.messages)
      }
      return { ...rest, messages }
    },
    async save(conv) {
      const { messages, ...head } = conv
      const before = await store.get<StoredHead>('conversations', conv.id)
      // Checked before any page is written, so a conflict leaves the newer conversation whole.
      if (before && revOf(before) !== revOf(conv)) throw new ConflictError('conversations', conv.id)
      const pages = paginate(messages)
      for (const [n, msgs] of pages.entries())
        await store.put<Page>('messages', pageId(conv.id, n), {
          id: pageId(conv.id, n),
          conversationId: conv.id,
          page: n,
          messages: msgs
        })
      const rev = await checked<StoredHead>('conversations', conv.id, {
        ...head,
        rev: revOf(before),
        pages: pages.length
      })
      for (let n = pages.length; n < (before?.pages ?? 0); n++) await store.remove('messages', pageId(conv.id, n))
      return rev
    },
    async remove(id) {
      const head = await store.get<StoredHead>('conversations', id)
      if (!head) return
      await store.remove('conversations', id)
      for (let n = 0; n < head.pages; n++) await store.remove('messages', pageId(id, n))
    }
  }
  const backups: Backups = {
    async save(json, at = new Date().toISOString()) {
      const id = newId('backup')
      const pages = splitText(json)
      for (const [n, text] of pages.entries())
        await store.put<BackupPage>('backupPages', pageId(id, n), { id: pageId(id, n), backupId: id, page: n, text })
      const head: BackupHead = {
        id,
        at,
        schema: (JSON.parse(json) as { schema: number }).schema,
        pages: pages.length
      }
      await store.put('backups', id, head)
      for (const old of (await backups.list()).slice(KEEP_BACKUPS)) {
        await store.remove('backups', old.id)
        for (let n = 0; n < old.pages; n++) await store.remove('backupPages', pageId(old.id, n))
      }
      return head
    },
    async list() {
      const heads = await store.list<BackupHead>('backups')
      return heads.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id < b.id ? 1 : -1))
    },
    async get(id) {
      const head = await store.get<BackupHead>('backups', id)
      if (!head) return null
      let json = ''
      for (let n = 0; n < head.pages; n++) {
        const page = await store.get<BackupPage>('backupPages', pageId(id, n))
        if (!page) throw new Error(`Backup ${id}: page ${n} is missing`)
        json += page.text
      }
      return json
    }
  }
  const kept = () => store.get<Eligibility>(PRIVATE, ELIGIBILITY)
  // Answers from before format 4 are still in meta until the migration moves them.
  const eligibility = async () => (await kept()) ?? (await store.get<Eligibility>('meta', ELIGIBILITY))
  const answersOf = async () => (await eligibility())?.answers ?? []
  /** Read and written in one call, with the rev just read. */
  const changeAnswers = async (fn: (answers: EligibilityAnswer[]) => EligibilityAnswer[]) => {
    const cur = await kept()
    const answers = fn((cur ?? (await eligibility()))?.answers ?? [])
    await checked<Eligibility>(PRIVATE, ELIGIBILITY, { id: ELIGIBILITY, answers, rev: cur?.rev })
  }

  // Without its rev: setPrefs reads the stored choices again itself. A notice period from before format 4 is read
  // where it is until the migration moves it.
  const prefs = async (): Promise<Prefs> => {
    const [stored, notice] = await Promise.all([
      store.get<Partial<Prefs>>('meta', 'prefs'),
      store.get<{ notice?: Prefs['notice'] }>(PRIVATE, NOTICE)
    ])
    const { rev: _rev, ...p } = stored ?? {}
    return { ...DEFAULT_PREFS, ...p, ...(notice?.notice ? { notice: notice.notice } : {}) }
  }

  return {
    sources,
    records,
    targets,
    fitReads,
    resumes,
    contacts,
    careerBreaks,
    plans,
    drafts,
    stories,
    offers,
    coaches,
    interactions,
    events,
    learningPaths,
    learnLog,
    inbox,
    aliases,
    runs,
    activity,
    diagnostics,
    chats,
    backups,
    keptPlans,
    prefs,
    async setPrefs({ notice, ...p }) {
      if (notice) await store.put(PRIVATE, NOTICE, { id: NOTICE, notice })
      // Read and written in one call with the rev just read, so a choice saved from another window is kept.
      const cur = await store.get<Partial<Prefs>>('meta', 'prefs')
      await checked('meta', 'prefs', { ...DEFAULT_PREFS, ...cur, ...p, rev: cur?.rev })
    },
    meta: {
      get: <T>(id: Id) => store.get<T>('meta', id),
      put: <T>(id: Id, doc: T) => checked('meta', id, doc),
      remove: (id: Id) => store.remove('meta', id)
    },
    direction: () => store.get<Direction>('meta', 'direction'),
    setDirection: (d) => checked('meta', 'direction', d),
    answers: answersOf,
    setAnswer: (a) => changeAnswers((all) => [...all.filter((x) => x.key !== a.key), a]),
    removeAnswer: (key) => changeAnswers((all) => all.filter((x) => x.key !== key)),
    async setReview(recordId, review) {
      const rec = await records.get(recordId)
      if (!rec) return
      const now = new Date().toISOString()
      await records.put({ ...rec, updatedAt: now, prov: { ...rec.prov, review, reviewedAt: now } })
    },
    async removeSource(sourceId) {
      // What points at something goes before what it points at, and the source goes last, so a write that fails
      // partway leaves nothing pointing at a removed document, and removing the source again finishes the job.
      // The LinkedIn text kept for edits goes with the source it was read from; its edits rest on its records.
      const snap = await store.get<{ sourceId?: string }>('meta', 'linkedin')
      if (snap && snap.sourceId === sourceId) {
        await store.remove('meta', 'linkedinEdits')
        await store.remove('meta', 'linkedin')
      }
      const mine = (await records.all()).filter((r) => r.prov.sourceId === sourceId)
      // An achievement points at its position, and "your words" at the fact it describes.
      const pointsAt = (r: Rec) => r.kind === 'achievement' && (r.positionId !== undefined || r.bridgeOf !== undefined)
      for (const r of mine) if (pointsAt(r)) await records.remove(r.id)
      for (const r of mine) if (!pointsAt(r)) await records.remove(r.id)
      await sources.remove(sourceId)
    },
    async latestFit(targetId) {
      const mine = (await fitReads.all()).filter((f) => f.targetId === targetId)
      if (mine.length === 0) return null
      return mine.reduce((a, b) => (b.createdAt > a.createdAt ? b : a))
    },
    async pruneVersions(targetId) {
      const prune = async <T extends { id: Id; targetId: Id; createdAt: string }>(c: Col<T>) => {
        const mine = (await c.all())
          .filter((d) => d.targetId === targetId)
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
        for (const old of mine.slice(KEEP_VERSIONS)) await c.remove(old.id)
      }
      await prune(fitReads)
      await prune(resumes)
    },
    async wipe(onProgress, opts) {
      const kept = (name: string) => name === 'meta' || (opts?.keepBackups === true && KEPT_ON_RESTORE.includes(name))
      // One read returns at most LIST_LIMIT items (runtime/limits.ts), so each collection is read again after its
      // items are removed, until it comes back empty. The total grows as later reads find more.
      const read = async () => {
        const docs: [string, Id][] = []
        for (const name of COLLECTIONS) {
          if (kept(name)) continue
          for (const d of await store.list<{ id?: Id }>(name)) if (d.id) docs.push([name, d.id])
        }
        return docs
      }
      let docs = await read()
      let total = docs.length + META_KEYS.length
      let done = 0
      onProgress?.(0, total)
      const removed = new Set<string>()
      while (docs.length > 0) {
        for (const [name, id] of docs) {
          const key = `${name}/${id}`
          // A document that is still listed after it was removed would loop for ever: stop and say so.
          if (removed.has(key)) throw new Error(`Delete everything: ${key} is still there after it was removed`)
          removed.add(key)
          await store.remove(name, id)
          onProgress?.(++done, total)
        }
        docs = await read()
        total += docs.length
      }
      for (const id of META_KEYS) {
        await store.remove('meta', id)
        onProgress?.(++done, total)
      }
      // Check the result before anyone is told it worked.
      for (const name of COLLECTIONS) {
        if (kept(name)) continue
        if ((await store.list(name)).length > 0) throw new Error(`Delete everything: ${name} is not empty`)
      }
      for (const id of META_KEYS)
        if ((await store.get('meta', id)) !== null) throw new Error(`Delete everything: meta/${id} is still there`)
      for (const name of SHARDED) {
        counts.set(
          name,
          Array.from({ length: SHARDS }, () => 0)
        )
        flatEmpty.add(name)
      }
      for (const name of capCounts.keys()) capCounts.set(name, 0)
    },
    counts() {
      const out: Partial<Record<Sharded, number>> = {}
      for (const [name, c] of counts) out[name] = c.reduce((a, b) => a + b, 0)
      return out
    },
    async splitFlat() {
      for (const name of SHARDED) {
        const moved = new Set<Id>()
        // One read returns at most LIST_LIMIT, so it reads again until the collection is empty.
        for (;;) {
          const docs = (await store.list<{ id?: Id }>(name)).filter((d): d is { id: Id } => typeof d.id === 'string')
          if (docs.length === 0) break
          for (const d of docs) {
            if (moved.has(d.id)) throw new Error(`Split ${name}: ${d.id} is still there after it was moved`)
            moved.add(d.id)
            const b = bucketName(name, shardOf(d.id))
            // A copy already in its bucket came from an earlier run that stopped, or was saved since: keep it.
            if ((await store.get(b, d.id)) === null) await store.put(b, d.id, d)
            await store.remove(name, d.id)
          }
        }
        flatEmpty.add(name)
      }
      counts.clear()
    },
    async movePrivate(fix) {
      const old = await store.get<Eligibility>('meta', ELIGIBILITY)
      if (old) {
        if (!(await kept()))
          await store.put<Eligibility>(PRIVATE, ELIGIBILITY, { id: ELIGIBILITY, answers: fix(old.answers ?? []) })
        await store.remove('meta', ELIGIBILITY)
      }
      const p = await store.get<Partial<Prefs>>('meta', 'prefs')
      if (p?.notice) {
        if (!(await store.get(PRIVATE, NOTICE))) await store.put(PRIVATE, NOTICE, { id: NOTICE, notice: p.notice })
        const { notice: _notice, ...rest } = p
        await store.put('meta', 'prefs', rest)
      }
      const move = async (name: string, field: string, pid: (id: Id) => Id) => {
        // At most MAX_CONTACTS contacts, and a handful of breaks: one read each.
        for (const d of await store.list<{ id?: Id } & Record<string, unknown>>(name)) {
          if (!d.id || !(field in d)) continue
          const { [field]: text, ...rest } = d
          if (typeof text === 'string' && text)
            await store.put<PrivateText>(PRIVATE, pid(d.id), { id: pid(d.id), text })
          await store.put(name, d.id, rest)
        }
      }
      await move('contacts', 'note', noteId)
      await move('careerBreaks', 'reason', reasonId)
    }
  }
}
