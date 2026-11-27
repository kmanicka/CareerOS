import type { LeftOut } from '../../ai/tasks/writeResume'
import { createStore } from 'zustand'
import { aiNotice } from '../../ai/errors'
import { PROBLEM_WORDS, applyEdit, wordsFor, moveLine, removeLine, versionsFor } from '../../export/resumeModel'
import type { Repo } from '../../model/repo'
import type { FitRead, Id, Rec, ResumeDoc, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { FitError } from '../../domain/profile'
import { asyncSlice, runClaude, type AsyncSlice } from '../../state/async'
import { SAVE_FAILED } from '../messages'
import { ResumeError, buildResume } from './build'

export interface ResumeState extends AsyncSlice {
  target: Target | null
  fit: FitRead | null
  /** Every record, rejected ones too: they are how a stale line is found. */
  records: Rec[]
  /** The latest version, and the one before it. */
  doc: ResumeDoc | null
  previous: ResumeDoc | null
  /** How many lines Claude suggested that the profile does not support, from the last build on this screen. */
  dropped: number | null
  /** The lines Claude suggested that the check left out, with why, from the last build on this screen. */
  left: LeftOut[]
  load(): Promise<void>
  build(): Promise<boolean>
  /** Null when the edit was saved; otherwise the reason, in words. Nothing is saved then. */
  edit(lineId: Id, text: string): Promise<string | null>
  remove(lineId: Id): Promise<void>
  move(lineId: Id, dir: 'up' | 'down'): Promise<void>
  /** Puts the shown version's lines back as they were (undo). */
  restore(lines: ResumeDoc['lines']): Promise<void>
  confirm(recordId: Id): Promise<void>
}

export type ResumeStore = ReturnType<typeof createResumeStore>

export function createResumeStore(repo: Repo, rt: Runtime, targetId: Id) {
  return createStore<ResumeState>()((set, get) => {
    const refresh = async () => {
      const target = await repo.targets.get(targetId)
      const fit = target ? await repo.latestFit(targetId) : null
      const [doc = null, previous = null] = versionsFor(await repo.resumes.all(), targetId)
      set({ target, fit, records: await repo.records.all(), doc, previous, loaded: true })
    }

    const ctx = { set, refresh, saveFailed: SAVE_FAILED, aiNotice }
    /** Runs a change, then reads everything again. A change to the shown version starts from what is stored now. */
    const run = (fn: () => Promise<void>) => runClaude(ctx, fn, [FitError, ResumeError])

    /** Changes the shown version in place, from the copy that is stored now. */
    const change = (fn: (doc: ResumeDoc) => ResumeDoc) =>
      run(async () => {
        const shown = get().doc
        const stored = shown ? await repo.resumes.get(shown.id) : null
        if (stored) await repo.resumes.put(fn(stored))
      })

    return {
      ...asyncSlice(set),
      target: null,
      fit: null,
      records: [],
      doc: null,
      previous: null,
      dropped: null,
      left: [],
      load: refresh,
      build: () =>
        run(async () => {
          const r = await buildResume(repo, rt, targetId)
          set({ dropped: r.dropped, left: r.left })
        }),
      async edit(lineId, text) {
        const shown = get().doc
        try {
          const stored = shown ? await repo.resumes.get(shown.id) : null
          if (!stored) return PROBLEM_WORDS.gone
          const res = applyEdit(stored, lineId, text, await repo.records.all())
          if (!res.ok) return wordsFor(res.problem, res.term)
          await repo.resumes.put(res.doc)
          set({ saveError: null })
          await refresh()
          return null
        } catch {
          return SAVE_FAILED
        }
      },
      remove: async (lineId) => {
        await change((d) => removeLine(d, lineId))
      },
      move: async (lineId, dir) => {
        await change((d) => moveLine(d, lineId, dir))
      },
      restore: async (lines) => {
        await change((d) => ({ ...d, lines }))
      },
      confirm: async (recordId) => {
        await run(() => repo.setReview(recordId, 'confirmed'))
      }
    }
  })
}
