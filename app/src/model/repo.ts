import type { Runtime } from '../runtime/types'
import type { Direction, EligibilityAnswer, FitRead, Id, Rec, Review, ResumeDoc, Source, Target } from './types'

interface Col<T> {
  all(): Promise<T[]>
  get(id: Id): Promise<T | null>
  put(doc: T): Promise<void>
  remove(id: Id): Promise<void>
}

export interface Repo {
  sources: Col<Source>
  records: Col<Rec>
  targets: Col<Target>
  fitReads: Col<FitRead>
  resumes: Col<ResumeDoc>
  /** Small single documents the app keeps by name (the LinkedIn snapshot and its edits). */
  meta: { get<T>(id: Id): Promise<T | null>; put<T>(id: Id, doc: T): Promise<void>; remove(id: Id): Promise<void> }
  direction(): Promise<Direction | null>
  setDirection(d: Direction): Promise<void>
  /** What the person said about must-haves (see EligibilityAnswer). */
  answers(): Promise<EligibilityAnswer[]>
  /** Saves an answer, replacing any with the same key. */
  setAnswer(a: EligibilityAnswer): Promise<void>
  removeAnswer(key: string): Promise<void>
  setReview(recordId: Id, review: Review): Promise<void>
  removeSource(sourceId: Id): Promise<void> // also removes records that came from it
  latestFit(targetId: Id): Promise<FitRead | null>
  /** Keeps only the latest five fit reads and the latest five resumes for one job. */
  pruneVersions(targetId: Id): Promise<void>
  /**
   * Removes everything, reading each collection again until it is empty, then checks that nothing is left (it throws
   * if anything is). `onProgress(done, total)` is called first with 0, then after each removal; `total` can grow.
   */
  wipe(onProgress?: (done: number, total: number) => void): Promise<void>
}

// The small named documents the app keeps; `setup` remembers that first-run setup was skipped.
const META_KEYS = ['direction', 'linkedin', 'linkedinEdits', 'setup', 'eligibility']
const KEEP_VERSIONS = 5
const COLLECTIONS = ['sources', 'records', 'targets', 'fitReads', 'resumes', 'meta'] as const

export function createRepo(store: Runtime['store']): Repo {
  const col = <T extends { id: Id }>(name: string): Col<T> => ({
    all: () => store.list<T>(name),
    get: (id) => store.get<T>(name, id),
    put: (doc) => store.put(name, doc.id, doc),
    remove: (id) => store.remove(name, id)
  })
  const sources = col<Source>('sources')
  const records = col<Rec>('records')
  const targets = col<Target>('targets')
  const fitReads = col<FitRead>('fitReads')
  const resumes = col<ResumeDoc>('resumes')
  const answersOf = async () =>
    (await store.get<{ answers: EligibilityAnswer[] }>('meta', 'eligibility'))?.answers ?? []

  return {
    sources,
    records,
    targets,
    fitReads,
    resumes,
    meta: {
      get: <T>(id: Id) => store.get<T>('meta', id),
      put: <T>(id: Id, doc: T) => store.put('meta', id, doc),
      remove: (id: Id) => store.remove('meta', id)
    },
    direction: () => store.get<Direction>('meta', 'direction'),
    setDirection: (d) => store.put('meta', 'direction', d),
    answers: answersOf,
    async setAnswer(a) {
      const rest = (await answersOf()).filter((x) => x.key !== a.key)
      await store.put('meta', 'eligibility', { answers: [...rest, a] })
    },
    async removeAnswer(key) {
      await store.put('meta', 'eligibility', { answers: (await answersOf()).filter((x) => x.key !== key) })
    },
    async setReview(recordId, review) {
      const rec = await records.get(recordId)
      if (!rec) return
      await records.put({ ...rec, updatedAt: new Date().toISOString(), prov: { ...rec.prov, review } })
    },
    async removeSource(sourceId) {
      for (const r of await records.all()) if (r.prov.sourceId === sourceId) await records.remove(r.id)
      await sources.remove(sourceId)
      // The LinkedIn text kept for edits goes with the source it was read from.
      const snap = await store.get<{ sourceId?: string }>('meta', 'linkedin')
      if (snap && snap.sourceId === sourceId) {
        await store.remove('meta', 'linkedin')
        await store.remove('meta', 'linkedinEdits')
      }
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
    async wipe(onProgress) {
      // One read returns at most LIST_LIMIT items (runtime/limits.ts), so each collection is read again after its
      // items are removed, until it comes back empty. The total grows as later reads find more.
      const read = async () => {
        const docs: [string, Id][] = []
        for (const name of COLLECTIONS) {
          if (name === 'meta') continue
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
        if (name === 'meta') continue
        if ((await store.list(name)).length > 0) throw new Error(`Delete everything: ${name} is not empty`)
      }
      for (const id of META_KEYS)
        if ((await store.get('meta', id)) !== null) throw new Error(`Delete everything: meta/${id} is still there`)
    }
  }
}
