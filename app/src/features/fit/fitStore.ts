import { createStore } from 'zustand'
import { aiNotice } from '../../ai/errors'
import type { Repo } from '../../model/repo'
import type { FitRead, Id, Rec, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { asyncSlice, runClaude, withLoad, type AsyncSlice } from '../../state/async'
import { SAVE_FAILED } from '../messages'
import { FitError, usable } from '../../domain/profile'
import { profileChanged, readPastedPosting, runFit } from './fit'

export interface FitState extends AsyncSlice {
  /** The first read failed: the screen says so and offers to try again. */
  loadError: boolean
  target: Target | null
  fit: FitRead | null
  /** Records that are not rejected. */
  records: Rec[]
  changed: boolean
  load(): Promise<void>
  read(): Promise<boolean>
  pastePosting(text: string): Promise<boolean>
}

export type FitStore = ReturnType<typeof createFitStore>

export function createFitStore(repo: Repo, rt: Runtime, targetId: Id) {
  return createStore<FitState>()((set) => {
    const refresh = async () => {
      const target = await repo.targets.get(targetId)
      const fit = target ? await repo.latestFit(targetId) : null
      const records = usable(await repo.records.all())
      set({ target, fit, records, changed: fit ? profileChanged(records, fit) : false, loaded: true, loadError: false })
    }

    const ctx = { set, refresh, saveFailed: SAVE_FAILED, aiNotice }
    const write = (fn: () => Promise<void>) => runClaude(ctx, fn, [FitError])

    return {
      ...asyncSlice(set),
      loadError: false,
      target: null,
      fit: null,
      records: [],
      changed: false,
      load: withLoad(ctx),
      read: () =>
        write(async () => {
          await runFit(repo, rt, targetId)
        }),
      pastePosting: (text) =>
        write(async () => {
          await readPastedPosting(repo, rt, targetId, text)
        })
    }
  })
}
