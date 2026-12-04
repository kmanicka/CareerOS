import { AiError } from '../../ai/errors'
import { assessFit, cap, tierFor, type FitAnswer } from '../../ai/tasks/assessFit'
import { readPosting } from '../../ai/tasks/readPosting'
import { runTask, stamp } from '../../ai/task'
import { byteLength, assertFits, MAX_SOURCE_BYTES } from '../../ai/size'
import { MAX_CHARS, MIN_CHARS } from '../../ingest/pageText'
import { newId } from '../../model/ids'
import type { Repo } from '../../model/repo'
import type { EligibilityAnswer, FitRead, GateAnswer, Id, Rec, Requirement, Target, Verdict } from '../../model/types'
import { answerKey, applyAnswers, gateKind, jobKey } from '../../domain/eligibility'
import { jobVerdict } from '../../domain/dealBreakers'
import type { Runtime } from '../../runtime/types'
import { FitError, NOT_FOUND, NO_PROFILE, usable } from '../../domain/profile'
import { POSTING_TOO_SHORT, dealBreakerReason } from '../messages'
import { DEFAULT_APPLY, GROUPS, NOTHING_TO_DO, NO_REQUIREMENTS, answerFirst, findReferrer } from './copy'

/** Requirements by heading. Boilerplate is returned apart, because it is never counted. */
export function groupRequirements(reqs: Requirement[]) {
  return {
    groups: GROUPS.map((g) => ({ ...g, reqs: reqs.filter((r) => r.tier === g.tier) })).filter((g) => g.reqs.length > 0),
    boilerplate: reqs.filter((r) => r.tier === 'boilerplate')
  }
}

/** True when any record was changed after the read was made, or a record the read cites is gone or rejected. */
export function profileChanged(records: Rec[], fit: Pick<FitRead, 'createdAt' | 'items'>): boolean {
  if (records.some((r) => r.updatedAt > fit.createdAt)) return true
  const byId = new Map(records.map((r) => [r.id, r]))
  return fit.items.some((i) =>
    i.recordIds.some((id) => {
      const r = byId.get(id)
      return !r || r.prov.review === 'rejected'
    })
  )
}

/**
 * The next step to keep on the target. Always one of the fixed steps: never Claude's words, because the prompt holds the
 * posting and a posting must not be able to put an instruction on the person's Today list.
 * @internal test seam
 */
export function nextStepFor(verdict: Verdict, company: string, asks = 0): string {
  if (verdict === 'skip') return NOTHING_TO_DO
  if (asks > 0) return cap(answerFirst(company, asks))
  if (verdict === 'apply') return DEFAULT_APPLY
  return cap(findReferrer(company))
}

/**
 * Reads how well the profile fits one job, keeps the read (earlier ones stay), and, when the app set the target's tier,
 * sets its tier, reason and next step. A tier the person chose is never touched.
 */
export async function runFit(repo: Repo, rt: Runtime, targetId: string): Promise<FitRead | undefined> {
  const target = await repo.targets.get(targetId)
  if (!target) throw new FitError('no-target', NOT_FOUND)
  if (target.requirements.length === 0) throw new FitError('no-requirements', NO_REQUIREMENTS)
  const records = usable(await repo.records.all())
  if (records.length === 0) throw new FitError('no-profile', NO_PROFILE)
  const input = { target, records, direction: await repo.direction(), answers: await repo.answers() }
  await assertFits(rt, assessFit.prompt(input))
  const answer: FitAnswer = await runTask(rt, assessFit, input)
  const gen = stamp(assessFit)

  // Claude can take a minute. The person may have changed or removed the job meanwhile, so work from what is stored now.
  const now = await repo.targets.get(targetId)
  if (!now) return undefined
  const read: FitRead = { id: newId('fit'), targetId, createdAt: new Date().toISOString(), ...answer, gen }
  // The person's answers are applied here, never sent to Claude.
  const fit: FitRead = { ...read, ...applyAnswers(read, now.requirements, await repo.answers()) }
  await repo.fitReads.put(fit)
  await repo.pruneVersions(targetId)
  await settleTarget(repo, targetId)
  return fit
}

/**
 * Sets the job's tier, reason and next step from the one verdict every screen shows (`jobVerdict`): a failed
 * deal-breaker is a Skip whatever the read said, an unknown one is to answer first, else the latest read decides.
 * Only when the app set the tier; past "To apply" the next step follows the status and is left alone.
 */
export async function settleTarget(repo: Repo, targetId: Id, today = new Date()): Promise<void> {
  const t = await repo.targets.get(targetId)
  if (!t || t.tierSetBy !== 'app') return
  const fit = await repo.latestFit(targetId)
  const v = jobVerdict(t, fit, await repo.records.all(), await repo.answers(), await repo.direction(), today)
  if (!fit && !v.failed) return
  // A step the person typed stays theirs (nextStepBy); the stored app step only fills the edit form's history.
  const toApply = t.status === 'To apply' && t.nextStepBy !== 'person'
  const next: Target = v.failed
    ? { ...t, tier: 4, reason: dealBreakerReason(v.failed), nextStep: toApply ? NOTHING_TO_DO : t.nextStep }
    : {
        ...t,
        tier: tierFor(fit!.verdict),
        reason: fit!.reason,
        nextStep: !toApply
          ? t.nextStep
          : v.unknown
            ? cap(answerFirst(t.company, 1 + (fit!.asks?.length ?? 0)))
            : nextStepFor(fit!.verdict, t.company, fit!.asks?.length ?? 0)
      }
  if (next.tier !== t.tier || next.reason !== t.reason || next.nextStep !== t.nextStep) await repo.targets.put(next)
}

/** Saves a read with the person's answers applied, and moves the job's tier, reason and next step with it when the app set them. */
async function keepApplied(repo: Repo, target: Target, fit: FitRead, answers: EligibilityAnswer[]): Promise<void> {
  await repo.fitReads.put({ ...fit, ...applyAnswers(fit, target.requirements, answers) })
}

/** Applies the saved answers to every job's latest read again: after an answer is given, changed or removed. */
async function reapplyAnswers(repo: Repo): Promise<void> {
  const answers = await repo.answers()
  for (const t of await repo.targets.all()) {
    const fit = await repo.latestFit(t.id)
    if (fit) await keepApplied(repo, t, fit, answers)
    await settleTarget(repo, t.id)
  }
}

/** The person's answer about one must-have of one job. It is kept for every job with the same kind of must-have. */
export async function answerGate(repo: Repo, targetId: Id, requirementId: Id, answer: GateAnswer): Promise<void> {
  const target = await repo.targets.get(targetId)
  const req = target?.requirements.find((r) => r.id === requirementId)
  if (!target || !req) throw new FitError('no-target', NOT_FOUND)
  await keepAnswer(repo, { key: answerKey(req), kind: gateKind(req.text), asked: req.text, answer }, targetId)
}

/**
 * Keeps an answer the job conversation asked for (a deal-breaker, PRD 9.9), under its own key, and applies it to every
 * job's latest read, as an answer given on the job screen is.
 */
/**
 * Keeps an answer. With the job it was given for, "Yes, with adjustments" is kept for that job alone (PRD 9.7), and any
 * other answer replaces that job's own one, so it is used for every job again.
 */
export async function keepAnswer(repo: Repo, a: Omit<EligibilityAnswer, 'updatedAt'>, targetId?: Id): Promise<void> {
  const updatedAt = new Date().toISOString()
  const base = a.key.split('@')[0]
  if (targetId && a.answer === 'with-adjustments')
    await repo.setAnswer({ ...a, key: jobKey(base, targetId), updatedAt })
  else {
    if (targetId && base === a.key) await repo.removeAnswer(jobKey(base, targetId))
    await repo.setAnswer({ ...a, updatedAt })
  }
  await reapplyAnswers(repo)
}

/** Forgets an answer, so the jobs that rested on it ask again. */
export async function forgetAnswer(repo: Repo, key: string): Promise<void> {
  await repo.removeAnswer(key)
  await reapplyAnswers(repo)
}

/** Reads pasted posting text into a job that has no requirements yet. Company, role and what is already set stay. */
export async function readPastedPosting(
  repo: Repo,
  rt: Runtime,
  targetId: string,
  text: string
): Promise<Target | undefined> {
  const target = await repo.targets.get(targetId)
  if (!target) throw new FitError('no-target', NOT_FOUND)
  if (text.length > MAX_CHARS || byteLength(text) > MAX_SOURCE_BYTES) throw new AiError('too-long')
  if (text.trim().length < MIN_CHARS) throw new FitError('posting', POSTING_TOO_SHORT)
  const source = (await repo.sources.get(target.sourceId)) ?? {
    id: target.sourceId,
    kind: 'posting' as const,
    name: `${target.company} · ${target.role}`,
    text,
    addedAt: target.addedAt
  }
  const fresh = { ...source, text }
  await assertFits(rt, readPosting.prompt({ source: fresh }))
  const read = await runTask(rt, readPosting, { source: fresh })
  const gen = stamp(readPosting)
  const now = await repo.targets.get(targetId)
  if (!now) return undefined
  await repo.sources.put(fresh)
  const next: Target = {
    ...now,
    ...(!now.company.trim() && read.company ? { company: read.company } : {}),
    ...(!now.role.trim() && read.role ? { role: read.role } : {}),
    ...(!now.location && read.location ? { location: read.location } : {}),
    ...(!now.pay && read.pay ? { pay: read.pay } : {}),
    ...(!now.postedOn && read.postedOn ? { postedOn: read.postedOn } : {}),
    requirements: read.requirements.map((r) => ({ ...r, id: newId('req') })),
    knockouts: read.knockouts,
    gen
  }
  await repo.targets.put(next)
  return next
}
