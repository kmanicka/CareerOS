import { createStore } from 'zustand'
import { localDay } from '../../domain/days'
import { typedSource } from '../../domain/typed'
import { newId } from '../../model/ids'
import { tickStep } from '../../model/learning'
import type { Repo } from '../../model/repo'
import type { Achievement, Id, LearnLogEntry, LearningPath, Rec, Target } from '../../model/types'
import { LEARN_LIMITS } from '../../runtime/limits'
import { asyncSlice, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { factDone, logActivity } from '../../state/activity'
import { CHANGED_ELSEWHERE, FULL, SAVE_FAILED, TYPED_SOURCE } from '../messages'
import {
  cleanHours,
  cleanLink,
  cleanLog,
  logOrder,
  nextResourceId,
  type LinkForm,
  type LinkProblem,
  type LogForm,
  type LogProblem
} from './learn'

/** A proposed fact put back to the log only, for Undo. */
interface KeptInLog {
  entryId: Id
  rec: Rec
}

export interface LearnState extends AsyncSlice {
  loadError: boolean
  /** Every learning path, oldest first. */
  paths: LearningPath[]
  targets: Target[]
  /** Some saved job has a fit read: what to learn comes from those (#532). */
  hasFits: boolean
  load(): Promise<void>
  /** Ticks or unticks a step: the same saved change as a tick on Today or in the conversation. */
  tick(pathId: Id, stepId: string, done: boolean): Promise<boolean>
  /** Sets the hours a week from what was typed: false when it isn't a whole number from 1 to 60 or didn't save. */
  setHours(pathId: Id, text: string): Promise<'bad' | boolean>
  /** Adds a link the person typed to a path: what's wrong, true when saved, or false when the save failed. */
  addLink(pathId: Id, form: LinkForm): Promise<LinkProblem | boolean>
  /** Removes a path: the path as it was, for Undo, or null. */
  remove(pathId: Id): Promise<LearningPath | null>
  /** Undo: puts a removed path back. */
  putBack(path: LearningPath): Promise<boolean>
  /** The learning log (PRD v2.5 8.2), newest first. */
  log: LearnLogEntry[]
  /** The facts the log offered, by id, as they are now: one may since be confirmed, rejected or gone. */
  facts: Map<Id, Rec>
  /**
   * Adds a line to the log: what's wrong, true when saved, or false when the save failed. Offered as a fact, it also
   * saves a proposed fact in the person's own words, waiting for their OK: never used before they confirm it.
   */
  addLog(form: LogForm, today: string): Promise<LogProblem | boolean>
  /** The person confirms a log line's proposed fact. */
  confirmFact(entryId: Id): Promise<boolean>
  /** The person changes the words of a log line's proposed fact: it still waits for their OK. 'bad' when empty or too long. */
  editFact(entryId: Id, words: string): Promise<'bad' | boolean>
  /** Keep it in the log only: the proposed fact goes. What went, for Undo, or null. */
  keepInLog(entryId: Id): Promise<KeptInLog | null>
  /** Undo Keep it in the log only: the proposed fact is back, waiting for the person's OK as before. */
  offerAgain(kept: KeptInLog): Promise<boolean>
}

const noRev = <T extends { rev?: number }>({ rev: _r, ...rest }: T): T => {
  void _r
  return rest as T
}

/** Learn and a path's page (PRD v2.5 8.1). */
function createLearnStore(repo: Repo) {
  return createStore<LearnState>()((set, get) => {
    const refresh = async () => {
      const [paths, targets, reads, log, records] = await Promise.all([
        repo.learningPaths.all(),
        repo.targets.all(),
        repo.fitReads.all(),
        repo.learnLog.all(),
        repo.records.all()
      ])
      const offered = new Set(log.flatMap((e) => (e.factId ? [e.factId] : [])))
      set({
        log: logOrder(log),
        facts: new Map(records.flatMap((r) => (offered.has(r.id) ? [[r.id, r] as const] : []))),
        paths: [...paths].sort((a, b) => a.addedAt.localeCompare(b.addedAt) || (a.id < b.id ? -1 : 1)),
        targets,
        hasFits: reads.length > 0,
        loaded: true,
        loadError: false
      })
    }
    const ctx = { set, refresh, saveFailed: SAVE_FAILED, changedElsewhere: CHANGED_ELSEWHERE, full: FULL }
    /** Saves the path `change` makes of the one stored, shown at once; read again after, so a failure puts it back. */
    const change = (pathId: Id, fn: (p: LearningPath, at: string) => LearningPath) => {
      const had = get().paths.find((p) => p.id === pathId)
      if (!had) return Promise.resolve(false)
      const next = fn(had, new Date().toISOString())
      set({ paths: get().paths.map((p) => (p.id === pathId ? next : p)) })
      return runSave(ctx, () => repo.learningPaths.put(next))
    }
    return {
      ...asyncSlice(set),
      loadError: false,
      paths: [],
      targets: [],
      hasFits: false,
      load: withLoad(ctx),
      async tick(pathId, stepId, done) {
        const ok = await change(pathId, (p, at) => tickStep(p, stepId, done, at))
        if (ok)
          await logActivity(repo, {
            kind: done ? 'plan-step-done' : 'plan-step-undone',
            ref: { collection: 'learningPaths', id: pathId, part: stepId }
          })
        return ok
      },
      async setHours(pathId, text) {
        const n = cleanHours(text)
        if (n === null) return 'bad'
        return change(pathId, (p, at) => ({ ...p, hoursPerWeek: n, updatedAt: at }))
      },
      async addLink(pathId, form) {
        const had = get().paths.find((p) => p.id === pathId)
        if (!had) return false
        const clean = cleanLink(form, had, nextResourceId(had), localDay(new Date()))
        if (!clean.ok) return clean.problem
        return change(pathId, (p, at) => ({ ...p, resources: [...p.resources, clean.resource], updatedAt: at }))
      },
      async remove(pathId) {
        const p = get().paths.find((x) => x.id === pathId)
        if (!p) return null
        return (await runSave(ctx, () => repo.learningPaths.remove(pathId))) ? p : null
      },
      putBack: (path) => runSave(ctx, () => repo.learningPaths.put(noRev(path))),
      log: [],
      facts: new Map(),
      async addLog(form, today) {
        const clean = cleanLog(form, today)
        if (!clean.ok) return clean.problem
        const { what } = clean.entry
        return runSave(ctx, async () => {
          const at = new Date().toISOString()
          let factId: Id | undefined
          if (form.offer) {
            // The fact is the person's own words from the log, kept in the source of what they typed. It waits for
            // their OK, like any fact read from a resume: until then it is never used in a resume or a claim.
            const src = await typedSource(repo, what, TYPED_SOURCE)
            const rec: Achievement = {
              id: newId('rec'),
              kind: 'achievement',
              text: what,
              numbers: [],
              updatedAt: at,
              prov: { sourceId: src.id, quote: what, review: 'unreviewed' }
            }
            await repo.records.put(rec)
            factId = rec.id
          }
          await repo.learnLog.put({
            id: newId('log'),
            ...clean.entry,
            ...(factId ? { factId } : {}),
            addedAt: at,
            updatedAt: at
          })
        })
      },
      async confirmFact(entryId) {
        const factId = get().log.find((e) => e.id === entryId)?.factId
        if (!factId) return false
        return runSave(ctx, async () => {
          await repo.setReview(factId, 'confirmed')
          await logActivity(repo, factDone('fact-confirmed', factId))
        })
      },
      async editFact(entryId, words) {
        const line = words.replace(/\s+/g, ' ').trim()
        if (!line || line.length > LEARN_LIMITS.what) return 'bad'
        const factId = get().log.find((e) => e.id === entryId)?.factId
        if (!factId) return false
        return runSave(ctx, async () => {
          const rec = await repo.records.get(factId)
          if (rec?.kind !== 'achievement' || rec.prov.review !== 'unreviewed') return false
          // The new words are the person's too: their quote is kept in the same source, and the fact still waits.
          const src = await typedSource(repo, line, TYPED_SOURCE)
          await repo.records.put({
            ...rec,
            text: line,
            updatedAt: new Date().toISOString(),
            prov: { ...rec.prov, sourceId: src.id, quote: line }
          })
        })
      },
      async keepInLog(entryId) {
        const entry = get().log.find((e) => e.id === entryId)
        const rec = entry?.factId ? get().facts.get(entry.factId) : undefined
        if (!entry || !rec) return null
        // The log line stops pointing at the fact before the fact goes.
        const { factId: _f, ...rest } = entry
        void _f
        const ok = await runSave(ctx, async () => {
          await repo.learnLog.put({ ...rest, updatedAt: new Date().toISOString() })
          await repo.records.remove(rec.id)
        })
        return ok ? { entryId, rec } : null
      },
      offerAgain: ({ entryId, rec }) =>
        runSave(ctx, async () => {
          const entry = await repo.learnLog.get(entryId)
          if (!entry) return false
          await repo.records.put(noRev(rec))
          await repo.learnLog.put({ ...entry, factId: rec.id, updatedAt: new Date().toISOString() })
        })
    }
  })
}

const stores = new WeakMap<Repo, ReturnType<typeof createLearnStore>>()
/** The one store for a repo, so Learn and a path's page share it: Undo after Remove shows the path again at once. */
export function learnStoreFor(repo: Repo) {
  let s = stores.get(repo)
  if (!s) stores.set(repo, (s = createLearnStore(repo)))
  return s
}
