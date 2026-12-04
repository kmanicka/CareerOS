import { createStore } from 'zustand'
import type { Repo } from '../../model/repo'
import type { Direction, EligibilityAnswer, GateAnswer } from '../../model/types'
import { asyncSlice, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { CHANGED_ELSEWHERE, FULL, SAVE_FAILED } from '../messages'
import { forgetAnswer, keepAnswer, settleTarget } from './fit'

export interface AnswersState extends AsyncSlice {
  loadError: boolean
  answers: EligibilityAnswer[]
  /** What the person said they want and won't accept; the lowest pay is read from their own words in it. */
  direction: Direction | null
  load(): Promise<void>
  /** Changes an answer; it carries over to every job that asks the same. */
  change(a: EligibilityAnswer, answer: GateAnswer): Promise<boolean>
  forget(key: string): Promise<boolean>
  /** Saves what the person won't accept, in their own words (the lowest pay is read from it). */
  setLimits(text: string): Promise<boolean>
}

/** The person's answers about deal-breakers and must-haves, as Profile lists them. */
export function createAnswersStore(repo: Repo) {
  return createStore<AnswersState>()((set) => {
    const refresh = async () => {
      const [answers, direction] = await Promise.all([repo.answers(), repo.direction()])
      set({ answers, direction: direction ?? null, loaded: true, loadError: false })
    }
    const ctx = { set, refresh, saveFailed: SAVE_FAILED, changedElsewhere: CHANGED_ELSEWHERE, full: FULL }
    return {
      ...asyncSlice(set),
      loadError: false,
      answers: [],
      direction: null,
      load: withLoad(ctx),
      change: (a, answer) => runSave(ctx, () => keepAnswer(repo, { key: a.key, kind: a.kind, asked: a.asked, answer })),
      forget: (key) => runSave(ctx, () => forgetAnswer(repo, key)),
      setLimits: (text) =>
        runSave(ctx, async () => {
          const d = await repo.direction()
          await repo.setDirection({ wants: d?.wants ?? '', limits: text.trim(), skipped: false, rev: d?.rev })
          // A new lowest pay can change a job's verdict: settle each job the app placed.
          for (const t of await repo.targets.all()) await settleTarget(repo, t.id)
        })
    }
  })
}
