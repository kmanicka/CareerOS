import { createStore } from 'zustand'
import { localDay } from '../../domain/days'
import { tickStep } from '../../model/learning'
import type { Repo } from '../../model/repo'
import type { Id, LearningPath, Target } from '../../model/types'
import { asyncSlice, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { logActivity } from '../../state/activity'
import { CHANGED_ELSEWHERE, FULL, SAVE_FAILED } from '../messages'
import { cleanHours, cleanLink, nextResourceId, type LinkForm, type LinkProblem } from './learn'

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
}

/** Learn and a path's page (PRD v2.5 8.1). */
function createLearnStore(repo: Repo) {
  return createStore<LearnState>()((set, get) => {
    const refresh = async () => {
      const [paths, targets, reads] = await Promise.all([
        repo.learningPaths.all(),
        repo.targets.all(),
        repo.fitReads.all()
      ])
      set({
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
      putBack: (path) =>
        runSave(ctx, async () => {
          const { rev: _r, ...p } = path
          void _r
          await repo.learningPaths.put(p)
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
