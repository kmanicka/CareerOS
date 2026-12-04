// The store returns at most 1,000 documents for one list. When a list comes back that full, some may be missing,
// so it is logged once and every screen that listens shows the shared banner.
export const LIST_LIMIT = 1000

let full = false
const listeners = new Set<() => void>()

export function markListFull(collection: string): void {
  if (full) return
  full = true
  console.warn(
    `CareerOS: the ${collection} list returned ${LIST_LIMIT} items, the most one read can return. Some may be missing.`
  )
  listeners.forEach((fn) => fn())
}
export const listFull = (): boolean => full
export function onListFull(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
/** @internal test seam */
export function resetListFull(): void {
  full = false
}

// Conversations (docs/specs/chat.md). The rail shows at most this many, and one conversation holds at most this many
// messages; past either the app says so in plain words instead of saving.
export const MAX_CONVERSATIONS = 200
export const MAX_MESSAGES = 500
/** A store document holds at most 256 KiB, so a conversation's messages are saved in pages of at most this many bytes. */
export const PAGE_BYTES = 200_000
/** The most one pasted block may hold, in UTF-8 bytes, so that a message always fits in one page. */
export const MAX_PASTE_BYTES = 150_000

// Contacts and drafts (docs/specs/chat.md). The most contacts kept, and how long each field and the person's own
// words on a card may be, in characters.
export const MAX_CONTACTS = 500
export const CONTACT_LIMITS = { name: 120, company: 120, role: 120, how: 300, note: 600, edit: 4000 } as const

// The network (PRD v2.5 7). How many tags, linked jobs and people to follow up with, and how long each field may be,
// in characters. Interactions and events each stay under one read (LIST_LIMIT); a new one past its most is refused.
export const NETWORK_LIMITS = {
  tags: 5,
  tag: 40,
  nextStep: 200,
  linkedJobs: 20,
  interactionNote: 280,
  eventName: 120,
  eventHost: 120,
  link: 500,
  followUp: 20
} as const
export const MAX_INTERACTIONS = 900
export const MAX_EVENTS = 200

// Learning (PRD v2.5 8). How long each field may be, in characters, how many steps, resources and linked jobs a path
// holds, and the most hours. The log stays under one read (LIST_LIMIT); a new path or log line past its most is refused.
export const LEARN_LIMITS = {
  goal: 200,
  gap: 500,
  linkedJobs: 50,
  steps: 40,
  step: 500,
  stepHours: 100,
  weeks: 52,
  hoursPerWeek: 60,
  resources: 30,
  resourceTitle: 200,
  says: 500,
  link: 500,
  what: 300,
  logHours: 24
} as const
export const MAX_LEARNING_PATHS = 50
export const MAX_LEARN_LOG = 900

// The inbox (PRD v2.5 5.3). Claude writes it from outside the page, so every item is read as untrusted: one over
// `itemBytes` (UTF-8 JSON) is left out unread, and each field has its most, in characters. On open, items neither
// accepted nor dismissed go after `keepDays`, and past MAX_INBOX the oldest accepted ones go first.
export const INBOX_LIMITS = {
  itemBytes: 16000,
  id: 100,
  title: 200,
  place: 200,
  says: 1000,
  why: 300,
  text: 1500,
  link: 500,
  rows: 10,
  found: 20,
  keepDays: 30
} as const
export const MAX_INBOX = 200

// Coaches (PRD v2.5 6.2, 6.4). The most coaches of the person's own (built-in ones not counted), and how long each
// field may be, in characters.
export const MAX_OWN_COACHES = 10
export const COACH_LIMITS = { name: 40, purpose: 120, voice: 300, charter: 1500, hello: 300, starter: 200 } as const

// Split collections (docs/specs/model.md, "Reading and size limits"). Records, sources, jobs, fit reads and resumes
// are each kept in SHARDS collections, so one read of each stays under LIST_LIMIT. A bucket holds at most SHARD_CAP,
// and each kind at most its cap in CAPS; a new one past either is refused (model/errors.ts, FullError).
export const SHARDS = 8
export const SHARD_CAP = 900
export const CAPS = { records: 5000, sources: 500, targets: 2000, fitReads: 5000, resumes: 5000 } as const
/** Settings shows the counts once any kind reaches this share of its cap. */
export const NEAR_FULL = 0.8

// Runs (docs/specs/model.md, "Runs"). The tab running a run says so every `heartbeat` ms; a lock whose heartbeat is older
// than `stale` ms is taken as gone. Ended runs are kept `keepDays` days, and at most `keep` of them.
export const RUNS = { heartbeat: 15_000, stale: 60_000, keepDays: 30, keep: 50 } as const

// The activity log (docs/specs/model.md, Activity): one document a day, kept this many days, so one read of every day
// stays under LIST_LIMIT. A day's document holds at most PAGE_BYTES of entries before the day goes on in another.
export const ACTIVITY_KEEP_DAYS = 730

// The diagnostics log (docs/specs/model.md, Diagnostics): about this many entries are kept, the oldest days going
// first, and at most this many days, so one read of every day stays under LIST_LIMIT.
export const DIAGNOSTICS_KEEP = 2000
export const DIAGNOSTICS_KEEP_DAYS = 90

// The most tools one `sample` call may offer, every one counted: the page's own, useTools, suggestNext and handOver.
// The platform refuses a call with more, "at most 16 tools per call" (docs/proofs/RESULTS.md, probe run 5).
export const MAX_TOOLS = 16
