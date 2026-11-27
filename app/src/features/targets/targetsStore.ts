import { createStore } from 'zustand'
import { aiNotice } from '../../ai/errors'
import type { Repo } from '../../model/repo'
import type { Id, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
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
export interface TargetsState {
  targets: Target[]
  loaded: boolean
  /** The first read failed: the screen says so and offers to try again. */
  loadError: boolean
  busy: boolean
  /** Claude is reading a posting. Row edits do not set this. */
  reading: boolean
  /** The row whose edit is being saved. */
  savingId: Id | null
  notice: Notice | null
  pending: Pending | null
  saveError: string | null
  load(): Promise<void>
  addLink(url: string): Promise<boolean>
  addText(text: string): Promise<boolean>
  saveDetails(company: string, role: string): Promise<boolean>
  cancelDetails(): void
  edit(id: Id, edit: TargetEdit): Promise<boolean>
  remove(id: Id): Promise<boolean>
  dismissSaveError(): void
}

export type TargetsStore = ReturnType<typeof createTargetsStore>

export function createTargetsStore(repo: Repo, rt: Runtime) {
  return createStore<TargetsState>()((set, get) => {
    const refresh = async () => set({ targets: sortTargets(await repo.targets.all()), loaded: true, loadError: false })

    // Runs a write. A failed save says so, and the screen is re-read so it matches what is stored.
    async function write(
      fn: () => Promise<void>,
      opts: { rowId?: Id; handle?: (e: unknown) => boolean } = {}
    ): Promise<boolean> {
      set({ busy: true, savingId: opts.rowId ?? null })
      try {
        await fn()
        set({ saveError: null })
        return true
      } catch (e) {
        if (!opts.handle?.(e)) set({ saveError: SAVE_FAILED })
        return false
      } finally {
        try {
          await refresh()
        } catch {
          /* the banner already says it did not save */
        }
        set({ busy: false, savingId: null })
      }
    }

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
      targets: [],
      loaded: false,
      loadError: false,
      busy: false,
      reading: false,
      savingId: null,
      notice: null,
      pending: null,
      saveError: null,
      async load() {
        try {
          await refresh()
        } catch {
          set({ loadError: true })
        }
      },
      addLink: (url) => add({ url }),
      addText: (text) => add({ text }),
      saveDetails(company, role) {
        const p = get().pending
        return p ? add({ ...p, company, role }) : Promise.resolve(false)
      },
      cancelDetails: () => set({ pending: null, notice: null }),
      edit: (id, edit) => write(() => editTarget(repo, id, edit), { rowId: id }),
      remove: (id) => write(() => removeTarget(repo, id), { rowId: id }),
      dismissSaveError: () => set({ saveError: null })
    }
  })
}
