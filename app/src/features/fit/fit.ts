import { AiError } from '../../ai/errors'
import { assessFit, cap, tierFor, type FitAnswer } from '../../ai/tasks/assessFit'
import { readPosting } from '../../ai/tasks/readPosting'
import { runTask } from '../../ai/task'
import { MAX_CHARS, MIN_CHARS } from '../../ingest/pageText'
import { newId } from '../../model/ids'
import type { Repo } from '../../model/repo'
import type { FitRead, FitResult, Rec, ReqTier, Requirement, Target, Verdict } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { POSTING_TOO_SHORT } from '../targets/targetLogic'

export const VERDICT_WORDS: Record<Verdict, string> = {
  apply: 'Apply',
  'apply-with-referral': 'Apply, with a referral',
  skip: 'Skip this one'
}
export const RESULT_LABELS: Record<FitResult, string> = {
  met: 'You have this', partly: 'Partly', transferable: 'Transferable', new: 'New to you'
}
export const GROUPS: { tier: Exclude<ReqTier, 'boilerplate'>; heading: string }[] = [
  { tier: 'gate', heading: 'Must have' },
  { tier: 'core', heading: 'Core' },
  { tier: 'listed', heading: 'Also listed' }
]
export const NO_PROFILE = 'Add your resume first, so there is something to compare this job with.'
export const NO_REQUIREMENTS = 'Paste the posting text to get a fit read.'
export const NOT_FOUND = "This job isn't here any more."
export const NOTHING_TO_DO = 'Nothing to do'
export const DEFAULT_APPLY = 'Tailor your resume and apply'

/** Why a fit read was not made, in words to show the person. Nothing was saved. */
export class FitError extends Error {
  constructor(public code: 'no-target' | 'no-profile' | 'no-requirements' | 'posting', message: string) {
    super(message)
  }
}

export const usable = (records: Rec[]): Rec[] => records.filter((r) => r.prov.review !== 'rejected')

/** Requirements by heading. Boilerplate is returned apart, because it is never counted. */
export function groupRequirements(reqs: Requirement[]) {
  return {
    groups: GROUPS.map((g) => ({ ...g, reqs: reqs.filter((r) => r.tier === g.tier) })).filter((g) => g.reqs.length > 0),
    boilerplate: reqs.filter((r) => r.tier === 'boilerplate')
  }
}

/** True when any record was changed after the read was made. */
export const profileChanged = (records: Rec[], fit: Pick<FitRead, 'createdAt'>): boolean =>
  records.some((r) => r.updatedAt > fit.createdAt)

/** The next step to keep on the target. Claude's own words, except where the rules say otherwise. */
export function nextStepFor(verdict: Verdict, company: string, answered: string): string {
  const said = answered.trim()
  if (verdict === 'skip') return NOTHING_TO_DO
  if (verdict === 'apply') return said || DEFAULT_APPLY
  return said.startsWith('Find someone at') ? said : cap(`Find someone at ${company} who can refer you`)
}

/**
 * Reads how well the profile fits one job, keeps the read (earlier ones stay), and, when the app set the target's tier,
 * sets its tier, reason and next step. A tier the person chose is never touched.
 */
export async function runFit(repo: Repo, rt: Runtime, targetId: string): Promise<FitRead> {
  const target = await repo.targets.get(targetId)
  if (!target) throw new FitError('no-target', NOT_FOUND)
  if (target.requirements.length === 0) throw new FitError('no-requirements', NO_REQUIREMENTS)
  const records = usable(await repo.records.all())
  if (records.length === 0) throw new FitError('no-profile', NO_PROFILE)
  const input = { target, records, direction: await repo.direction() }
  if (assessFit.prompt(input).length > (await rt.ai.maxPromptBytes())) throw new AiError('too-long')
  const answer: FitAnswer = await runTask(rt, assessFit, input)

  const { nextStep, ...rest } = answer
  const fit: FitRead = { id: newId('fit'), targetId, createdAt: new Date().toISOString(), ...rest }
  await repo.fitReads.put(fit)
  if (target.tierSetBy === 'app') {
    const next: Target = { ...target, tier: tierFor(fit.verdict), reason: fit.reason, nextStep: nextStepFor(fit.verdict, target.company, nextStep) }
    await repo.targets.put(next)
  }
  return fit
}

/** Reads pasted posting text into a job that has no requirements yet. Company, role and what is already set stay. */
export async function readPastedPosting(repo: Repo, rt: Runtime, targetId: string, text: string): Promise<Target> {
  const target = await repo.targets.get(targetId)
  if (!target) throw new FitError('no-target', NOT_FOUND)
  if (text.length > MAX_CHARS) throw new AiError('too-long')
  if (text.trim().length < MIN_CHARS) throw new FitError('posting', POSTING_TOO_SHORT)
  const source = (await repo.sources.get(target.sourceId)) ?? {
    id: target.sourceId, kind: 'posting' as const, name: `${target.company} · ${target.role}`, text, addedAt: target.addedAt
  }
  const fresh = { ...source, text }
  if (readPosting.prompt({ source: fresh }).length > (await rt.ai.maxPromptBytes())) throw new AiError('too-long')
  const read = await runTask(rt, readPosting, { source: fresh })
  await repo.sources.put(fresh)
  const next: Target = {
    ...target,
    ...(!target.location && read.location ? { location: read.location } : {}),
    ...(!target.pay && read.pay ? { pay: read.pay } : {}),
    ...(!target.postedOn && read.postedOn ? { postedOn: read.postedOn } : {}),
    requirements: read.requirements.map((r) => ({ ...r, id: newId('req') })),
    knockouts: read.knockouts
  }
  await repo.targets.put(next)
  return next
}
