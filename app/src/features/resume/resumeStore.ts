import { createStore } from 'zustand'
import { AiError, aiNotice } from '../../ai/errors'
import { PROBLEM_WORDS, applyEdit, wordsFor, moveLine, removeLine, versionsFor } from '../../export/resumeModel'
import type { Repo } from '../../model/repo'
import type { FitRead, Id, Rec, ResumeDoc, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { FitError } from '../../domain/profile'
import { SAVE_FAILED } from '../messages'
import { ResumeError, buildResume } from './build'

export interface ResumeState {
  loaded: boolean
  target: Target | null
  fit: FitRead | null
  /** Every record, rejected ones too: they are how a stale line is found. */
  records: Rec[]
  /** The latest version, and the one before it. */
  doc: ResumeDoc | null
  previous: ResumeDoc | null
  /** How many lines Claude suggested that the profile does not support, from the last build on this screen. */
  dropped: number | null
  busy: boolean
  notice: string | null
  saveError: string | null
  load(): Promise<void>
  build(): Promise<boolean>
  /** Null when the edit was saved; otherwise the reason, in words. Nothing is saved then. */
  edit(lineId: Id, text: string): Promise<string | null>
  remove(lineId: Id): Promise<void>
  move(lineId: Id, dir: 'up' | 'down'): Promise<void>
  confirm(recordId: Id): Promise<void>
  dismissSaveError(): void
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

    /** Runs a change, then reads everything again. A change to the shown version starts from what is stored now. */
    async function run(fn: () => Promise<void>): Promise<boolean> {
      set({ busy: true, notice: null })
      try {
        await fn()
        set({ saveError: null })
        return true
      } catch (e) {
        if (e instanceof AiError) set({ notice: aiNotice(e.code) })
        else if (e instanceof FitError || e instanceof ResumeError) set({ notice: e.message })
        else set({ saveError: SAVE_FAILED })
        return false
      } finally {
        try {
          await refresh()
        } catch {
          /* the banner already says it did not work */
        }
        set({ busy: false })
      }
    }

    /** Changes the shown version in place, from the copy that is stored now. */
    const change = (fn: (doc: ResumeDoc) => ResumeDoc) =>
      run(async () => {
        const shown = get().doc
        const stored = shown ? await repo.resumes.get(shown.id) : null
        if (stored) await repo.resumes.put(fn(stored))
      })

    return {
      loaded: false,
      target: null,
      fit: null,
      records: [],
      doc: null,
      previous: null,
      dropped: null,
      busy: false,
      notice: null,
      saveError: null,
      load: refresh,
      build: () =>
        run(async () => {
          const r = await buildResume(repo, rt, targetId)
          set({ dropped: r.dropped })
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
      confirm: async (recordId) => {
        await run(() => repo.setReview(recordId, 'confirmed'))
      },
      dismissSaveError: () => set({ saveError: null })
    }
  })
}
