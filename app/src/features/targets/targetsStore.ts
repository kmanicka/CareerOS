import { createStore } from 'zustand'
import { aiNotice } from '../../ai/errors'
import type { Repo } from '../../model/repo'
import type { Contact, Direction, EligibilityAnswer, FitRead, Id, Rec, ResumeDoc, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { asyncSlice, runSave, withLoad, type AsyncSlice } from '../../state/async'
import { CHANGED_ELSEWHERE, FULL, READING, SAVE_FAILED, STEP_FAILED } from '../messages'
import { announceStep } from '../../ui'
import { createRunner, type Runner } from '../../workflows/runner'
import { StepFailed, type Workflow } from '../../workflows/workflow'
import { jobsOf, readJobsWorkflow, readOneJob } from '../chat'
import { JOB_ADDED, MANY_BUSY, readDone } from './copy'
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
/** What the Batch summary under Paste many draws: how many were pasted, tried and read, and whether it stopped. */
interface ManySummary {
  total: number
  tried: number
  targetIds: Id[]
  stopped?: boolean
}
export interface TargetsState extends AsyncSlice<Notice | null> {
  targets: Target[]
  /** What each job's verdict is drawn from (domain/dealBreakers.ts jobVerdict): the latest fit read of each job, ... */
  fits: Map<Id, FitRead>
  /** ... the records, the person's answers and direction, and their contacts (for the contact at each company). */
  records: Rec[]
  answers: EligibilityAnswer[]
  direction: Direction | null
  contacts: Contact[]
  /** The resumes, so the suggestions above the table can count the facts each relies on (domain/nextActions.ts). */
  resumes: ResumeDoc[]
  /** The first read failed: the screen says so and offers to try again. */
  loadError: boolean
  /** Claude is reading a posting. Row edits do not set this. */
  reading: boolean
  /** The row whose edit is being saved. */
  savingId: Id | null
  pending: Pending | null
  /** Paste many (#302): the batch's status line, whether it runs, and the Batch summary it ended with. */
  many: { step: string | null; running: boolean; summary: ManySummary | null }
  load(): Promise<void>
  /** Reads up to ten links as one batch run: each posting, the deal-breakers, then each fit. */
  readMany(urls: string[]): Promise<boolean>
  stopMany(): void
  addLink(url: string): Promise<boolean>
  addText(text: string): Promise<boolean>
  saveDetails(company: string, role: string): Promise<boolean>
  cancelDetails(): void
  edit(id: Id, edit: TargetEdit): Promise<boolean>
  remove(id: Id): Promise<boolean>
}

export function createTargetsStore(repo: Repo, rt: Runtime) {
  return createStore<TargetsState>()((set, get) => {
    const refresh = async () => {
      const [targets, reads, records, answers, direction, contacts, resumes] = await Promise.all([
        repo.targets.all(),
        repo.fitReads.all(),
        repo.records.all(),
        repo.answers(),
        repo.direction(),
        repo.contacts.all(),
        repo.resumes.all()
      ])
      const fits = new Map<Id, FitRead>()
      for (const f of reads) {
        const had = fits.get(f.targetId)
        if (!had || f.createdAt > had.createdAt) fits.set(f.targetId, f)
      }
      set({
        targets: sortTargets(targets),
        fits,
        records,
        answers,
        direction,
        contacts,
        resumes,
        loaded: true,
        loadError: false
      })
    }

    const ctx = { set, refresh, saveFailed: SAVE_FAILED, changedElsewhere: CHANGED_ELSEWHERE, full: FULL }
    // Runs a write. A failed save says so, and the screen is re-read so it matches what is stored.
    const write = (fn: () => Promise<void>, opts: { rowId?: Id; handle?: (e: unknown) => boolean } = {}) =>
      runSave(ctx, fn, { start: { savingId: opts.rowId ?? null }, end: { savingId: null }, handle: opts.handle })

    function add(input: TargetInput): Promise<boolean> {
      set({ notice: null, reading: true })
      return announceStep({ start: READING, done: JOB_ADDED, failed: STEP_FAILED }, () =>
        write(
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
      )
    }

    // Paste many runs the same batch workflow as a conversation's "Read these as jobs". Jobs has no conversation to ask
    // questions in, so the batch never waits: a job with a question left is listed under Questions to answer first.
    let runner: Runner | null = null
    let runId: Id | null = null
    const many = (change: Partial<TargetsState['many']>) => set({ many: { ...get().many, ...change } })
    const flow = readJobsWorkflow(repo, rt, {
      status(text, run) {
        runId = run.id
        many({ step: text })
      },
      async readJob(input, _run, signal) {
        if (!('url' in input)) throw new StepFailed('gone')
        const r = await readOneJob(repo, rt, input, signal)
        if ('stopped' in r) throw new StepFailed('cancelled')
        if ('text' in r) {
          set({ notice: { tone: 'error', text: r.text } })
          throw new StepFailed(r.code)
        }
        return r.target.id
      },
      ask: () => Promise.resolve(false),
      today: () => new Date()
    })

    return {
      ...asyncSlice(set),
      many: { step: null, running: false, summary: null },
      targets: [],
      fits: new Map(),
      records: [],
      answers: [],
      direction: null,
      contacts: [],
      resumes: [],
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
      async readMany(urls) {
        if (get().many.running || !urls.length) return false
        runner ??= createRunner(repo, [flow as Workflow<unknown>])
        set({ notice: null })
        many({ running: true, summary: null, step: null })
        try {
          const out = await runner.start(
            flow,
            urls.map((url) => ({ url }))
          )
          if (out.kind === 'busy') {
            many({ step: MANY_BUSY })
            return false
          }
          if (out.kind !== 'ended') return false
          const { total, tried, read } = jobsOf(out.run)
          const stopped = out.run.status === 'stopped'
          many({
            step: readDone(read.length, total),
            summary: { total, tried, targetIds: read, ...(stopped ? { stopped: true } : {}) }
          })
          return read.length === total
        } finally {
          runId = null
          many({ running: false })
          await refresh().catch(() => undefined)
        }
      },
      stopMany() {
        if (runId) runner?.stop(runId)
      },
      edit: (id, edit) => write(() => editTarget(repo, id, edit), { rowId: id }),
      remove: (id) => write(() => removeTarget(repo, id), { rowId: id })
    }
  })
}
