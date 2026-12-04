// Test builders: records, targets, sources and a runtime with a store, built the same way in every test.
// Only tests import this file. Each builder takes the fields a test cares about and fills in the rest.
import { baseOf, createRepo, type Repo } from '../model/repo'
import type {
  CareerBreak,
  Conversation,
  Draft,
  FitRead,
  Id,
  LearnLogEntry,
  LearningPath,
  Message,
  Offer,
  Plan,
  Prov,
  Rec,
  Review,
  Source,
  Target,
  CoachId
} from '../model/types'
import { localRuntime, type LocalRuntime, type LocalSeed } from '../runtime/local'
import { AiError, type Runtime } from '../runtime/types'

/** The time stamp test data is written at, unless a test needs another. */
export const AT = '2026-11-01T00:00:00.000Z'

/** The save banner, written out so a change to the words fails the tests that show it. */
export const SAVE_FAILED = "That didn't save. Check your connection and try again."

/** Where a record came from. Confirmed unless the test says otherwise. */
export const aProv = (review: Review = 'confirmed', over: Partial<Omit<Prov, 'review'>> = {}): Prov => ({
  sourceId: 'src_1',
  quote: 'q',
  review,
  ...over
})

type RecOf<K extends Rec['kind']> = Extract<Rec, { kind: K }>
type RecFields<K extends Rec['kind']> = Omit<RecOf<K>, 'kind' | 'prov' | 'updatedAt' | 'numbers'> & {
  /** An achievement's figures; none unless given. */
  numbers?: string[]
  /** Shorthand for `prov.review`. */
  review?: Review
  prov?: Partial<Prov>
  updatedAt?: string
}

/** A record of one kind: `aRecord('skill', { id: 'k1', name: 'SQL' })`. */
export function aRecord<K extends Rec['kind']>(kind: K, fields: RecFields<K>): RecOf<K> {
  const { review, prov, updatedAt = AT, ...rest } = fields
  const rec = { kind, ...rest, prov: { ...aProv(review ?? prov?.review), ...prov }, updatedAt } as Record<
    string,
    unknown
  >
  if (kind === 'achievement') rec.numbers ??= []
  return rec as unknown as RecOf<K>
}

/** A job to apply to, with no requirements, at tier 3 and still to apply for. */
export const aTarget = (over: Partial<Target> = {}): Target => {
  const id = over.id ?? 'tgt_1'
  return {
    id,
    sourceId: `src_${id}`,
    company: 'Acme',
    role: 'Role',
    requirements: [],
    knockouts: [],
    tier: 3,
    tierSetBy: 'app',
    reason: '',
    nextStep: 'Read the fit',
    status: 'To apply',
    addedAt: AT,
    ...over
  }
}

/** A source the records were read from: a pasted resume unless the test says otherwise. */
export const aSource = (over: Partial<Source> = {}): Source => ({
  id: 'src_1',
  kind: 'resume',
  name: 'Pasted resume',
  text: '',
  addedAt: AT,
  ...over
})

/** A conversation about a topic with the Career coach, and no messages unless given. */
export const aConversation = (over: Partial<Conversation> = {}): Conversation => ({
  id: 'conv_1',
  title: 'Getting started',
  titleBy: 'app',
  topic: { kind: 'topic' },
  coach: 'career',
  createdAt: AT,
  updatedAt: AT,
  messages: [],
  ...over
})

/** A First-week plan with nothing ticked, made in conversation `conv_1`, unless given. */
export const aFirstWeek = (over: Partial<Plan & { kind: 'first-week' }> = {}): Plan => ({
  id: 'plan_1',
  kind: 'first-week',
  targetIds: [],
  done: [],
  madeIn: { id: 'conv_1', title: 'Getting started' },
  createdAt: AT,
  updatedAt: AT,
  ...over
})
/** A learning plan for one gap with nothing ticked, made in conversation `conv_1`, unless given. */
export const aLearningPlan = (over: Partial<Plan & { kind: 'learning' }> = {}): Plan => ({
  id: 'plan_1',
  kind: 'learning',
  gap: 'SQL',
  targetIds: [],
  done: [],
  madeIn: { id: 'conv_1', title: 'Getting started' },
  createdAt: AT,
  updatedAt: AT,
  ...over
})
/** A line of the learning log: 2 hours on 2026-12-01, on no path and not offered as a fact, unless given. */
export const aLogEntry = (over: Partial<LearnLogEntry> = {}): LearnLogEntry => ({
  id: 'log_1',
  date: '2026-12-01',
  hours: 2,
  what: 'Six sliding-window problems, timed.',
  addedAt: AT,
  updatedAt: AT,
  ...over
})
/** A learning path toward SQL: three steps, one a week of 5 hours, at 5 hours a week from 2026-11-23, unless given. */
export const aPath = (over: Partial<LearningPath> = {}): LearningPath => ({
  id: 'path_1',
  goal: 'SQL',
  gap: 'SQL',
  targetIds: [],
  steps: [1, 2, 3].map((n) => ({ id: `s${n}`, text: `Step ${n} toward SQL.`, hours: 5, week: n, done: false })),
  hoursPerWeek: 5,
  start: '2026-11-23',
  resources: [],
  addedAt: AT,
  updatedAt: AT,
  ...over
})
/** A "who do you know?" draft for job `tgt_1`, resting on no facts, unless given. */
export const aDraft = (over: Partial<Draft> = {}): Draft => ({
  id: 'draft_1',
  kind: 'who',
  targetId: 'tgt_1',
  facts: [],
  leftOut: [],
  madeIn: { id: 'conv_1', title: 'Getting started' },
  createdAt: AT,
  updatedAt: AT,
  ...over
})

/** A message from the person in their own words. */
export const aPersonMessage = (text: string, id = 'msg_p'): Message => ({
  id,
  at: AT,
  from: 'person',
  blocks: [{ kind: 'words', text }]
})

/** A message from a coach with general sentences (they cite no facts). */
export const aCoachMessage = (texts: string[], id = 'msg_c', coach: CoachId = 'career'): Message => ({
  id,
  at: AT,
  from: 'coach',
  coach,
  blocks: [{ kind: 'sentences', items: texts.map((text) => ({ text, facts: [] })), leftOut: [], checkedAgainst: [] }]
})

/** The records by id, as the honesty checks take them. */
export const byId = (...recs: Rec[]) => new Map<Id, Rec>(recs.map((r) => [r.id, r]))

/** What Claude answers for a task: the answer itself, an AiError to throw, or a function of the prompt. */
export type Reply = unknown

export type FakeRuntime = LocalRuntime & {
  /** Every prompt sent to Claude, in order, whatever the task. */
  prompts: string[]
  /** The prompts sent for each task given an answer, in order. */
  asked: Record<string, string[]>
}

/**
 * The local runtime with Claude's answers given per task. Each prompt is kept in `prompts`, and an
 * answer that is (or a function that returns) an AiError is thrown, as the real runtime would.
 * Scripted chat turns go in `chat` (see `test/fixtures/chat/`); each chat request is kept in `chatCalls`.
 */
export function fakeRuntime(o: Omit<LocalSeed, 'ai'> & { ai?: Record<string, Reply> } = {}): FakeRuntime {
  const prompts: string[] = []
  const asked: Record<string, string[]> = {}
  const ai: NonNullable<LocalSeed['ai']> = {}
  for (const [task, reply] of Object.entries(o.ai ?? {})) {
    asked[task] = []
    ai[task] = (p: string) => {
      prompts.push(p)
      asked[task].push(p)
      const r = typeof reply === 'function' ? (reply as (p: string) => unknown)(p) : reply
      if (r instanceof AiError) throw r
      return r
    }
  }
  return Object.assign(localRuntime({ ...o, ai }), { prompts, asked })
}

/** What a test puts in the store before the screen opens. */
export interface StoreData {
  records?: Rec[]
  targets?: Target[]
  sources?: Source[]
  fitReads?: FitRead[]
  conversations?: Conversation[]
  plans?: Plan[]
  learningPaths?: LearningPath[]
  learnLog?: LearnLogEntry[]
  drafts?: Draft[]
  careerBreaks?: CareerBreak[]
  offers?: Offer[]
  meta?: Record<string, unknown>
}

/** A repo over the runtime's store, with the given data already saved. */
export async function seededRepo(rt: Runtime, data: StoreData = {}): Promise<Repo> {
  const repo = createRepo(rt.store)
  for (const t of data.targets ?? []) await repo.targets.put(t)
  for (const r of data.records ?? []) await repo.records.put(r)
  for (const s of data.sources ?? []) await repo.sources.put(s)
  for (const f of data.fitReads ?? []) await repo.fitReads.put(f)
  for (const p of data.plans ?? []) await repo.plans.put(p)
  for (const p of data.learningPaths ?? []) await repo.learningPaths.put(p)
  for (const e of data.learnLog ?? []) await repo.learnLog.put(e)
  for (const d of data.drafts ?? []) await repo.drafts.put(d)
  for (const b of data.careerBreaks ?? []) await repo.careerBreaks.put(b)
  for (const o of data.offers ?? []) await repo.offers.put(o)
  for (const c of data.conversations ?? []) await repo.chats.save(c)
  for (const [id, doc] of Object.entries(data.meta ?? {})) await repo.meta.put(id, doc)
  return repo
}

/** Make store writes fail as if offline: all of them, or only those to one collection. Returns the undo. */
export function failPuts(rt: Runtime, collection?: string): () => void {
  const put = rt.store.put
  rt.store.put = (async (c: string, id: string, doc: unknown) => {
    if (collection === undefined || baseOf(c) === collection) throw new Error('offline')
    return put(c, id, doc)
  }) as typeof put
  return () => {
    rt.store.put = put
  }
}

/** Count store writes from now on: all of them, or only those to one collection. */
export function countPuts(rt: Runtime, collection?: string): { readonly n: number } {
  const put = rt.store.put
  const count = { n: 0 }
  rt.store.put = (async (c: string, id: string, doc: unknown) => {
    if (collection === undefined || baseOf(c) === collection) count.n++
    return put(c, id, doc)
  }) as typeof put
  return count
}
