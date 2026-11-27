import { createStore } from 'zustand'
import { aiNotice } from '../../ai/errors'
import type { Repo } from '../../model/repo'
import type { EligibilityAnswer, FitRead, GateAnswer, Id, Rec, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { asyncSlice, runClaude, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { SAVE_FAILED } from '../messages'
import { FitError, usable } from '../../domain/profile'
import { answerGate, forgetAnswer, profileChanged, readPastedPosting, runFit } from './fit'

export interface FitState extends AsyncSlice {
  /** The first read failed: the screen says so and offers to try again. */
  loadError: boolean
  target: Target | null
  fit: FitRead | null
  /** Records that are not rejected. */
  records: Rec[]
  changed: boolean
  /** What the person has said about must-haves. */
  answers: EligibilityAnswer[]
  load(): Promise<void>
  answer(requirementId: Id, answer: GateAnswer): Promise<boolean>
  forget(key: string): Promise<boolean>
  read(): Promise<boolean>
  pastePosting(text: string): Promise<boolean>
}

export function createFitStore(repo: Repo, rt: Runtime, targetId: Id) {
  return createStore<FitState>()((set) => {
    const refresh = async () => {
      const target = await repo.targets.get(targetId)
      const fit = target ? await repo.latestFit(targetId) : null
      const records = usable(await repo.records.all())
      const answers = await repo.answers()
      set({
        target,
        fit,
        records,
        answers,
        changed: fit ? profileChanged(records, fit) : false,
        loaded: true,
        loadError: false
      })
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
      answers: [],
      load: withLoad(ctx),
      answer: (requirementId, answer) => runSave(ctx, () => answerGate(repo, targetId, requirementId, answer)),
      forget: (key) => runSave(ctx, () => forgetAnswer(repo, key)),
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
