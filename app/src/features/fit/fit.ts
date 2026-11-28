import { AiError } from '../../ai/errors'
import { assessFit, cap, tierFor, type FitAnswer } from '../../ai/tasks/assessFit'
import { readPosting } from '../../ai/tasks/readPosting'
import { runTask } from '../../ai/task'
import { byteLength, assertFits, MAX_SOURCE_BYTES } from '../../ai/size'
import { MAX_CHARS, MIN_CHARS } from '../../ingest/pageText'
import { newId } from '../../model/ids'
import type { Repo } from '../../model/repo'
import type { EligibilityAnswer, FitRead, GateAnswer, Id, Rec, Requirement, Target, Verdict } from '../../model/types'
import { answerKey, applyAnswers, gateKind } from '../../domain/eligibility'
import type { Runtime } from '../../runtime/types'
import { FitError, NOT_FOUND, NO_PROFILE, usable } from '../../domain/profile'
import { POSTING_TOO_SHORT } from '../messages'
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

  // Claude can take a minute. The person may have changed or removed the job meanwhile, so work from what is stored now.
  const now = await repo.targets.get(targetId)
  if (!now) return undefined
  const fit: FitRead = { id: newId('fit'), targetId, createdAt: new Date().toISOString(), ...answer }
  await repo.fitReads.put(fit)
  await repo.pruneVersions(targetId)
  if (now.tierSetBy === 'app') {
    await repo.targets.put({
      ...now,
      tier: tierFor(fit.verdict),
      reason: fit.reason,
      nextStep: nextStepFor(fit.verdict, now.company, fit.asks?.length ?? 0)
    })
  }
  return fit
}

/** Saves a read with the person's answers applied, and moves the job's tier, reason and next step with it when the app set them. */
async function keepApplied(repo: Repo, target: Target, fit: FitRead, answers: EligibilityAnswer[]): Promise<void> {
  const next = { ...fit, ...applyAnswers(fit, target.requirements, answers) }
  await repo.fitReads.put(next)
  if (target.tierSetBy === 'app') {
    await repo.targets.put({
      ...target,
      tier: tierFor(next.verdict),
      reason: next.reason,
      nextStep: nextStepFor(next.verdict, target.company, next.asks?.length ?? 0)
    })
  }
}

/** Applies the saved answers to every job's latest read again: after an answer is given, changed or removed. */
async function reapplyAnswers(repo: Repo): Promise<void> {
  const answers = await repo.answers()
  for (const t of await repo.targets.all()) {
    const fit = await repo.latestFit(t.id)
    if (fit) await keepApplied(repo, t, fit, answers)
  }
}

/** The person's answer about one must-have of one job. It is kept for every job with the same kind of must-have. */
export async function answerGate(repo: Repo, targetId: Id, requirementId: Id, answer: GateAnswer): Promise<void> {
  const target = await repo.targets.get(targetId)
  const req = target?.requirements.find((r) => r.id === requirementId)
  if (!target || !req) throw new FitError('no-target', NOT_FOUND)
  await repo.setAnswer({
    key: answerKey(req),
    kind: gateKind(req.text),
    asked: req.text,
    answer,
    updatedAt: new Date().toISOString()
  })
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
    knockouts: read.knockouts
  }
  await repo.targets.put(next)
  return next
}
