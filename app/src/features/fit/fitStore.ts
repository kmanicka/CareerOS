import { createStore } from 'zustand'
import { aiNotice } from '../../ai/errors'
import type { Repo } from '../../model/repo'
import type { DealBreaker } from '../../domain/dealBreakers'
import type { Direction, EligibilityAnswer, FitRead, GateAnswer, Id, Rec, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { asyncSlice, runClaude, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { CHANGED_ELSEWHERE, FULL, READING, SAVE_FAILED, STEP_FAILED } from '../messages'
import { announceStep } from '../../ui'
import { FIT_READ_DONE, POSTING_READ_DONE } from './copy'
import { FitError, usable } from '../../domain/profile'
import { answerGate, forgetAnswer, keepAnswer, profileChanged, readPastedPosting, runFit } from './fit'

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
  /** What the person wants and won't accept: the lowest pay figure is read from it. */
  direction: Direction | null
  /** Claude is reading the fit or a pasted posting. Answering or forgetting a must-have does not set this. */
  reading: boolean
  load(): Promise<void>
  answer(requirementId: Id, answer: GateAnswer): Promise<boolean>
  /** The answer to a deal-breaker question (PRD 9.9), kept for every job as the conversation keeps it. */
  answerDealBreaker(d: DealBreaker, answer: GateAnswer): Promise<boolean>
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
      const direction = await repo.direction()
      set({
        direction,
        target,
        fit,
        records,
        answers,
        changed: fit ? profileChanged(records, fit) : false,
        loaded: true,
        loadError: false
      })
    }

    const ctx = { set, refresh, saveFailed: SAVE_FAILED, changedElsewhere: CHANGED_ELSEWHERE, full: FULL, aiNotice }
    const write = (fn: () => Promise<void>) =>
      runClaude(ctx, async () => {
        set({ reading: true })
        try {
          await fn()
        } finally {
          set({ reading: false })
        }
      }, [FitError])

    return {
      ...asyncSlice(set),
      loadError: false,
      target: null,
      fit: null,
      records: [],
      changed: false,
      answers: [],
      direction: null,
      reading: false,
      load: withLoad(ctx),
      answer: (requirementId, answer) => runSave(ctx, () => answerGate(repo, targetId, requirementId, answer)),
      answerDealBreaker: (d, answer) =>
        runSave(ctx, () => keepAnswer(repo, { key: d.key, kind: d.kind, asked: d.asked, answer }, targetId)),
      forget: (key) => runSave(ctx, () => forgetAnswer(repo, key)),
      read: () =>
        announceStep({ start: READING, done: FIT_READ_DONE, failed: STEP_FAILED }, () =>
          write(async () => {
            await runFit(repo, rt, targetId)
          })
        ),
      pastePosting: (text) =>
        announceStep({ start: READING, done: POSTING_READ_DONE, failed: STEP_FAILED }, () =>
          write(async () => {
            await readPastedPosting(repo, rt, targetId, text)
          })
        )
    }
  })
}
