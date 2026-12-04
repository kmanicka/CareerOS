import { createStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Coach, CoachId, ConversationHead } from '../../model/types'
import { asyncSlice, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { CHANGED_ELSEWHERE, FULL, SAVE_FAILED } from '../messages'
import { coachesWith } from './coaches'
import { readCoaches } from './coachesStore'
import { alwaysOn } from './list'

export interface CoachesPageState extends AsyncSlice {
  loadError: boolean
  /** Every coach, in the order the list shows them (coachesWith). */
  coaches: Coach[]
  /** Every conversation's head; a coach's page lists its own. */
  conversations: ConversationHead[]
  load(): Promise<void>
  /** Turns a coach on or off. The Career coach stays on. */
  setEnabled(id: CoachId, on: boolean): Promise<boolean>
  /** Saves a coach from the editor (#521). A new one past the most CareerOS keeps says so (FullError). */
  save(c: Coach): Promise<boolean>
  /** Deletes one of the person's own coaches. */
  remove(id: CoachId): Promise<boolean>
}

/** The Coaches list and a coach's page (PRD v2.5 6.1). */
export function createCoachesPageStore(repo: Repo) {
  return createStore<CoachesPageState>()((set, get) => {
    const refresh = async () => {
      // The conversations are a coach's page's second part: when they can't be read, it lists none.
      const [stored, conversations] = await Promise.all([
        readCoaches(repo),
        repo.chats.list().catch((): ConversationHead[] => [])
      ])
      set({ coaches: coachesWith(stored), conversations, loaded: true, loadError: false })
    }
    const ctx = { set, refresh, saveFailed: SAVE_FAILED, changedElsewhere: CHANGED_ELSEWHERE, full: FULL }
    return {
      ...asyncSlice(set),
      loadError: false,
      coaches: [],
      conversations: [],
      load: withLoad(ctx),
      setEnabled: (id, on) =>
        runSave(ctx, async () => {
          const c = get().coaches.find((x) => x.id === id)
          if (!c || alwaysOn(id) || c.enabled === on) return false
          // A built-in coach not edited yet is stored from its default, as an edit would.
          await repo.coaches.put({ ...c, enabled: on, updatedAt: new Date().toISOString() })
        }),
      save: (c) => runSave(ctx, () => repo.coaches.put(c)),
      remove: (id) => runSave(ctx, () => repo.coaches.remove(id))
    }
  })
}
