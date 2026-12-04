// readJobs@2 (docs/specs/chat.md, "Several links", #302): the workflow that reads several pasted jobs and their fit.
// It reads each posting, checks the deal-breakers in code, asks the whole batch's open questions once, then reads each
// job's fit. Chat and Jobs both run it; each gives it the few things that differ (how a read job shows, where questions go).
import { AiError, aiNotice } from '../../ai/errors'
import { assessFit } from '../../ai/tasks/assessFit'
import { readPosting } from '../../ai/tasks/readPosting'
import { batchQuestions, jobVerdict, type BatchQuestion } from '../../domain/dealBreakers'
import { FitError, usable } from '../../domain/profile'
import type { Repo } from '../../model/repo'
import type { Id, Run, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { StepFailed, type Step, type Workflow } from '../../workflows/workflow'
import { SAVE_FAILED } from '../messages'
import { profileChanged, runFit, settleTarget } from '../fit'
import { NeedsDetails, TargetError, addTarget, normalizeUrl } from '../targets'
import { CHECKING, LINK_NOT_READ, POSTING_NOT_READ, readingFitFor, readingJob } from './copy'
import type { JobRequest } from './engine'

/** What one step reads: a link, or where pasted posting text is (never the text itself). */
export type JobInput = { url: string } | { messageId: Id; block: number }

export const READ_JOBS = { id: 'readJobs', version: 2 } as const

const READ = `readPosting@${readPosting.version}`
const FIT = `assessFit@${assessFit.version}`
const CHECK = 'batch:dealBreakers@1'
const ASK = 'batch:questions@1'

/** A short, stable hash of a link (FNV-1a), so a step's key says what it reads without the whole address. */
function hashOf(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16).padStart(8, '0')
}
const jobKey = (input: JobInput) =>
  'url' in input ? hashOf(normalizeUrl(input.url)) : `${input.messageId}.${input.block}`
/** What a step works on: its key before the last `:`. */
const subject = (key: string) => key.slice(0, key.lastIndexOf(':'))

/** A step that reads a posting (this version's, or readJobs@1's `readJob@1`). */
const isReadStep = (key: string) => /:(readJob|readPosting)@\d+$/.test(key)

/** How far a run is in jobs, not steps: the jobs to read, those tried (read or failed), and the jobs read, in order. */
export function jobsOf(run: Run): { total: number; tried: number; done: number; read: Id[] } {
  const steps = run.steps.filter((s) => isReadStep(s.key))
  const read = steps.flatMap((s) => (s.status === 'done' ? s.resultIds : []))
  return {
    total: steps.length,
    tried: steps.filter((s) => s.status === 'done' || s.status === 'failed').length,
    done: steps.filter((s) => s.status === 'done').length,
    read
  }
}

/** The posting reads, in the order pasted, then the deal-breakers and questions for all of them, then each fit. */
function planJobs(jobs: JobInput[]): Step[] {
  return [
    ...jobs.map((input) => ({ key: `${jobKey(input)}:${READ}`, input })),
    { key: CHECK },
    { key: ASK },
    ...jobs.map((input) => ({ key: `${jobKey(input)}:${FIT}` }))
  ]
}

export type JobOutcome =
  { target: Target; existed: boolean } | { stopped: true } | { text: string; byHand: boolean; code: string }

/** Reads one job exactly as the Jobs screen does. A link to a job already saved is that job, and is not read again. */
export async function readOneJob(repo: Repo, rt: Runtime, job: JobRequest, signal: AbortSignal): Promise<JobOutcome> {
  if ('url' in job) {
    const want = normalizeUrl(job.url)
    const have = (await repo.targets.all()).find((t) => t.url && normalizeUrl(t.url) === want)
    if (have) return { target: have, existed: true }
  }
  try {
    return { target: await addTarget(repo, rt, job, signal), existed: false }
  } catch (e) {
    if (e instanceof TargetError) return { text: e.message, byHand: false, code: 'not-read' }
    if (e instanceof NeedsDetails) {
      if (e.code === 'cancelled') return { stopped: true }
      return {
        text: aiNotice(e.code) ?? ('url' in job ? LINK_NOT_READ : POSTING_NOT_READ),
        byHand: true,
        code: e.code
      }
    }
    return { text: SAVE_FAILED, byHand: false, code: 'save-failed' }
  }
}

/** What the screen running a batch decides. */
export interface BatchHooks {
  /** Reads one job: its target's id. Throws a StepFailed when it can't. */
  readJob(input: JobInput, run: Run, signal: AbortSignal): Promise<Id>
  /** The status line, as each step starts ("Reading job 2 of 4…"). */
  status(text: string, run: Run): void
  /** Shows the batch's open questions; true when the run waits for the answers, false to read the fits it can. */
  ask(questions: BatchQuestion[], run: Run): Promise<boolean>
  today(): Date
}

export function readJobsWorkflow(repo: Repo, rt: Runtime, hooks: BatchHooks): Workflow<JobInput[]> {
  /** The jobs this run has read so far, as they are now. */
  const readTargets = async (run: Run) => {
    const ids = jobsOf(run).read
    return (await Promise.all(ids.map((id) => repo.targets.get(id)))).filter((t): t is Target => !!t)
  }
  const context = async () => {
    const [records, answers, direction] = await Promise.all([repo.records.all(), repo.answers(), repo.direction()])
    return { records, answers, direction, today: hooks.today() }
  }
  const verdict = (t: Target, c: Awaited<ReturnType<typeof context>>) =>
    jobVerdict(t, null, usable(c.records), c.answers, c.direction, c.today)

  return {
    ...READ_JOBS,
    plan: planJobs,
    async runStep(step, { run }, signal) {
      if (isReadStep(step.key)) {
        const reads = run.steps.filter((s) => isReadStep(s.key))
        hooks.status(readingJob(reads.findIndex((s) => s.key === step.key) + 1, reads.length), run)
        if (!step.input || 'turn' in step.input) throw new StepFailed('gone')
        return { resultIds: [await hooks.readJob(step.input, run, signal)] }
      }
      if (step.key === CHECK) {
        hooks.status(CHECKING, run)
        const c = await context()
        // A failed deal-breaker is a Skip, by code, and the job on Jobs says so too. Claude is never asked.
        const failed = (await readTargets(run)).filter((t) => verdict(t, c).failed)
        for (const t of failed) await settleTarget(repo, t.id, c.today)
        return { resultIds: failed.map((t) => t.id) }
      }
      if (step.key === ASK) {
        const c = await context()
        const qs = batchQuestions(await readTargets(run), usable(c.records), c.answers, c.direction, c.today)
        if (qs.length && (await hooks.ask(qs, run))) return { waiting: true }
        return { resultIds: [] }
      }
      // A job's fit: only for a job read, with no deal-breaker failed or still open, and requirements to read.
      const readStep = run.steps.find((s) => isReadStep(s.key) && subject(s.key) === subject(step.key))
      const id = readStep?.status === 'done' ? readStep.resultIds[0] : undefined
      const t = id ? await repo.targets.get(id) : null
      if (!t || !t.requirements.length) return { resultIds: [] }
      const c = await context()
      const v = verdict(t, c)
      if (v.failed || v.unknown || !usable(c.records).length) return { resultIds: [] }
      // A read made by this version of the task, with the profile unchanged since, is kept: no new Claude call.
      const had = await repo.latestFit(t.id)
      if (
        had &&
        had.gen?.task === assessFit.name &&
        had.gen.version === assessFit.version &&
        !profileChanged(c.records, had)
      )
        return { resultIds: [had.id] }
      hooks.status(readingFitFor(t.company), run)
      try {
        const fit = await runFit(repo, rt, t.id)
        return { resultIds: fit ? [fit.id] : [] }
      } catch (e) {
        if (e instanceof FitError || e instanceof AiError) throw new StepFailed(e.code)
        throw e
      }
    }
  }
}
