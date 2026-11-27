import type { Runtime } from '../runtime/types'
import type { Direction, FitRead, Id, Rec, Review, ResumeDoc, Source, Target } from './types'

export interface Col<T> {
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
  setReview(recordId: Id, review: Review): Promise<void>
  removeSource(sourceId: Id): Promise<void> // also removes records that came from it
  latestFit(targetId: Id): Promise<FitRead | null>
  wipe(): Promise<void>
}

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

  return {
    sources, records, targets, fitReads, resumes,
    meta: {
      get: <T,>(id: Id) => store.get<T>('meta', id),
      put: <T,>(id: Id, doc: T) => store.put('meta', id, doc),
      remove: (id: Id) => store.remove('meta', id)
    },
    direction: () => store.get<Direction>('meta', 'direction'),
    setDirection: (d) => store.put('meta', 'direction', d),
    async setReview(recordId, review) {
      const rec = await records.get(recordId)
      if (!rec) return
      await records.put({ ...rec, prov: { ...rec.prov, review } })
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
    async wipe() {
      for (const name of COLLECTIONS) {
        for (const d of await store.list<{ id?: Id }>(name)) {
          if (name === 'meta') continue
          if (d.id) await store.remove(name, d.id)
        }
      }
      await store.remove('meta', 'direction')
      await store.remove('meta', 'linkedin')
      await store.remove('meta', 'linkedinEdits')
    }
  }
}
