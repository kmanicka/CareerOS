import { createStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { EligibilityAnswer } from '../../model/types'
import { asyncSlice, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { SAVE_FAILED } from '../messages'
import { forgetAnswer } from './fit'

export interface AnswersState extends AsyncSlice {
  loadError: boolean
  answers: EligibilityAnswer[]
  load(): Promise<void>
  forget(key: string): Promise<boolean>
}

/** The person's answers about must-haves, as Profile lists them. */
export function createAnswersStore(repo: Repo) {
  return createStore<AnswersState>()((set) => {
    const refresh = async () => set({ answers: await repo.answers(), loaded: true, loadError: false })
    const ctx = { set, refresh, saveFailed: SAVE_FAILED }
    return {
      ...asyncSlice(set),
      loadError: false,
      answers: [],
      load: withLoad(ctx),
      forget: (key) => runSave(ctx, () => forgetAnswer(repo, key))
    }
  })
}
