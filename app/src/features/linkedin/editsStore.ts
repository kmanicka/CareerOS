import { createStore } from 'zustand'
import { AiError, aiNotice } from '../../ai/errors'
import type { Repo } from '../../model/repo'
import type { Rec, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { FitError } from '../../domain/profile'
import { SAVE_FAILED } from '../messages'
import {
  EditsError,
  buildEdits,
  pastedSnapshot,
  readEdits,
  readSnapshot,
  saveSnapshot,
  type Snapshot,
  type StoredEdits
} from './edits'

export interface EditsState {
  loaded: boolean
  snapshot: Snapshot | null
  edits: StoredEdits | null
  targets: Target[]
  /** Every record, rejected ones too: they are how a stale basis is found. */
  records: Rec[]
  /** How many edits Claude suggested that the profile does not support, from the last write on this screen. */
  dropped: number | null
  /** The snapshot changed while Claude was writing, so nothing was saved. */
  stale: boolean
  busy: boolean
  notice: string | null
  saveError: string | null
  load(): Promise<void>
  write(): Promise<boolean>
  savePasted(headline: string, about: string): Promise<boolean>
  confirm(recordId: string): Promise<void>
  dismissSaveError(): void
}

export type EditsStore = ReturnType<typeof createEditsStore>

export function createEditsStore(repo: Repo, rt: Runtime) {
  return createStore<EditsState>()((set) => {
    const refresh = async () => {
      const [snapshot, edits, targets, records] = await Promise.all([
        readSnapshot(repo),
        readEdits(repo),
        repo.targets.all(),
        repo.records.all()
      ])
      set({ snapshot, edits, targets, records, loaded: true })
    }

    /** Runs a change, then reads everything again. `busy` is always cleared. */
    async function run(fn: () => Promise<void>): Promise<boolean> {
      set({ busy: true, notice: null })
      try {
        await fn()
        set({ saveError: null })
        return true
      } catch (e) {
        if (e instanceof AiError) set({ notice: aiNotice(e.code) })
        else if (e instanceof FitError || e instanceof EditsError) set({ notice: e.message })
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

    return {
      loaded: false,
      snapshot: null,
      edits: null,
      targets: [],
      records: [],
      dropped: null,
      stale: false,
      busy: false,
      notice: null,
      saveError: null,
      load: refresh,
      write: () =>
        run(async () => {
          const r = await buildEdits(repo, rt)
          set({ dropped: r.stale ? null : r.dropped, stale: r.stale })
        }),
      savePasted: (headline, about) =>
        run(async () => {
          await saveSnapshot(repo, pastedSnapshot(headline, about))
          set({ stale: false, dropped: null })
        }),
      confirm: async (recordId) => {
        await run(() => repo.setReview(recordId, 'confirmed'))
      },
      dismissSaveError: () => set({ saveError: null })
    }
  })
}
