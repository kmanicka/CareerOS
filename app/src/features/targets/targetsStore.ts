import { createStore } from 'zustand'
import { aiNotice } from '../../ai/errors'
import type { Repo } from '../../model/repo'
import type { Id, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { asyncSlice, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { SAVE_FAILED } from '../messages'
import {
  NeedsDetails,
  TargetError,
  addTarget,
  editTarget,
  removeTarget,
  sortTargets,
  type TargetEdit,
  type TargetInput
} from './targetLogic'

export interface Notice {
  tone: 'info' | 'error'
  text: string
}
/** Claude could not read a posting: the text is kept so the person can add the job by company and role. */
export interface Pending {
  text: string
  url?: string
}
export interface TargetsState extends AsyncSlice<Notice | null> {
  targets: Target[]
  /** The first read failed: the screen says so and offers to try again. */
  loadError: boolean
  /** Claude is reading a posting. Row edits do not set this. */
  reading: boolean
  /** The row whose edit is being saved. */
  savingId: Id | null
  pending: Pending | null
  load(): Promise<void>
  addLink(url: string): Promise<boolean>
  addText(text: string): Promise<boolean>
  saveDetails(company: string, role: string): Promise<boolean>
  cancelDetails(): void
  edit(id: Id, edit: TargetEdit): Promise<boolean>
  remove(id: Id): Promise<boolean>
}

export type TargetsStore = ReturnType<typeof createTargetsStore>

export function createTargetsStore(repo: Repo, rt: Runtime) {
  return createStore<TargetsState>()((set, get) => {
    const refresh = async () => set({ targets: sortTargets(await repo.targets.all()), loaded: true, loadError: false })

    const ctx = { set, refresh, saveFailed: SAVE_FAILED }
    // Runs a write. A failed save says so, and the screen is re-read so it matches what is stored.
    const write = (fn: () => Promise<void>, opts: { rowId?: Id; handle?: (e: unknown) => boolean } = {}) =>
      runSave(ctx, fn, { start: { savingId: opts.rowId ?? null }, end: { savingId: null }, handle: opts.handle })

    function add(input: TargetInput): Promise<boolean> {
      set({ notice: null, reading: true })
      return write(
        async () => {
          try {
            await addTarget(repo, rt, input)
            set({ pending: null })
          } finally {
            set({ reading: false })
          }
        },
        {
          handle(e) {
            if (e instanceof TargetError) set({ notice: { tone: 'error', text: e.message } })
            else if (e instanceof NeedsDetails)
              set({
                pending: { text: e.text, url: e.url },
                notice: aiNotice(e.code) ? { tone: 'error', text: aiNotice(e.code) as string } : null
              })
            else return false
            return true
          }
        }
      )
    }

    return {
      ...asyncSlice(set),
      targets: [],
      loadError: false,
      reading: false,
      savingId: null,
      pending: null,
      load: withLoad(ctx),
      addLink: (url) => add({ url }),
      addText: (text) => add({ text }),
      saveDetails(company, role) {
        const p = get().pending
        return p ? add({ ...p, company, role }) : Promise.resolve(false)
      },
      cancelDetails: () => set({ pending: null, notice: null }),
      edit: (id, edit) => write(() => editTarget(repo, id, edit), { rowId: id }),
      remove: (id) => write(() => removeTarget(repo, id), { rowId: id })
    }
  })
}
