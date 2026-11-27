import { createStore } from 'zustand'
import { aiNotice } from '../../ai/errors'
import type { Repo } from '../../model/repo'
import type { Rec, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { FitError } from '../../domain/profile'
import { asyncSlice, runClaude, type AsyncSlice } from '../../state/async'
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

export interface EditsState extends AsyncSlice {
  snapshot: Snapshot | null
  edits: StoredEdits | null
  targets: Target[]
  /** Every record, rejected ones too: they are how a stale basis is found. */
  records: Rec[]
  /** How many edits Claude suggested that the profile does not support, from the last write on this screen. */
  dropped: number | null
  /** The snapshot changed while Claude was writing, so nothing was saved. */
  stale: boolean
  load(): Promise<void>
  write(): Promise<boolean>
  savePasted(headline: string, about: string): Promise<boolean>
  confirm(recordId: string): Promise<void>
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

    const ctx = { set, refresh, saveFailed: SAVE_FAILED, aiNotice }
    /** Runs a change, then reads everything again. `busy` is always cleared. */
    const run = (fn: () => Promise<void>) => runClaude(ctx, fn, [FitError, EditsError])

    return {
      ...asyncSlice(set),
      snapshot: null,
      edits: null,
      targets: [],
      records: [],
      dropped: null,
      stale: false,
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
      }
    }
  })
}
