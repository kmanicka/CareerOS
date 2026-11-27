import { createStore } from 'zustand'
import { AiError, aiNotice } from '../../ai/errors'
import type { Repo } from '../../model/repo'
import type { FitRead, Id, Rec, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { SAVE_FAILED } from '../messages'
import { FitError, usable } from '../../domain/profile'
import { profileChanged, readPastedPosting, runFit } from './fit'

export interface FitState {
  loaded: boolean
  /** The first read failed: the screen says so and offers to try again. */
  loadError: boolean
  target: Target | null
  fit: FitRead | null
  /** Records that are not rejected. */
  records: Rec[]
  changed: boolean
  busy: boolean
  /** Why Claude could not read it, in words. */
  notice: string | null
  saveError: string | null
  load(): Promise<void>
  read(): Promise<boolean>
  pastePosting(text: string): Promise<boolean>
  dismissSaveError(): void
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

    async function write(fn: () => Promise<void>): Promise<boolean> {
      set({ busy: true, notice: null })
      try {
        await fn()
        set({ saveError: null })
        return true
      } catch (e) {
        if (e instanceof AiError) set({ notice: aiNotice(e.code) })
        else if (e instanceof FitError) set({ notice: e.message })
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
      loadError: false,
      target: null,
      fit: null,
      records: [],
      changed: false,
      busy: false,
      notice: null,
      saveError: null,
      async load() {
        try {
          await refresh()
        } catch {
          set({ loadError: true })
        }
      },
      read: () =>
        write(async () => {
          await runFit(repo, rt, targetId)
        }),
      pastePosting: (text) =>
        write(async () => {
          await readPastedPosting(repo, rt, targetId, text)
        }),
      dismissSaveError: () => set({ saveError: null })
    }
  })
}
