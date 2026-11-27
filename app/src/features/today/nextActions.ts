import { versionsFor } from '../../export/resumeModel'
import type { FitRead, Id, Rec, ResumeDoc, Status, Target } from '../../model/types'

export interface Action {
  kind: 'review-facts' | 'run-fit' | 'build-resume' | 'next-step'
  targetId?: Id
  text: string
}

export const MAX_ACTIONS = 7
const DONE_WITH: Status[] = ['Rejected', 'Withdrawn', 'Skipped', 'Offer']
const UNREAD = 'Read the fit'

/**
 * What to do next, in order: facts a resume relies on that are not yet confirmed; then each live job's one action,
 * tier 1 first, then 2, then 3 (tier 3 only to read the fit). Tier 4 and finished jobs give nothing. At most seven.
 * `fits` says which jobs have a fit read; without it, a job still on its first next step ("Read the fit") counts as unread
 * and tier 4 as a skip.
 */
export function nextActions(
  targets: Target[],
  recs: Rec[],
  resumes: ResumeDoc[],
  _today: string,
  fits?: FitRead[]
): Action[] {
  const live = targets
    .filter((t) => !DONE_WITH.includes(t.status) && t.tier !== 4)
    .map((t, order) => ({ t, order }))
    .sort((a, b) => a.t.tier - b.t.tier || a.order - b.order)
    .map(({ t }) => t)
  const unreviewed = new Set(recs.filter((r) => r.prov.review === 'unreviewed').map((r) => r.id))
  const latestFit = (t: Target): FitRead | undefined =>
    fits
      ?.filter((f) => f.targetId === t.id)
      .reduce<FitRead | undefined>((a, b) => (!a || b.createdAt > a.createdAt ? b : a), undefined)
  const unread = (t: Target) => (fits ? !latestFit(t) : t.nextStep === UNREAD)
  const skips = (t: Target) => (fits ? latestFit(t)?.verdict === 'skip' : t.tier === 4)

  const facts: Action[] = []
  const rest: Action[] = []
  for (const t of live) {
    const doc = versionsFor(resumes, t.id)[0]
    const n = doc ? new Set(doc.lines.flatMap((l) => l.restsOn).filter((id) => unreviewed.has(id))).size : 0
    if (n > 0)
      facts.push({
        kind: 'review-facts',
        targetId: t.id,
        text: `Confirm ${n} ${n === 1 ? 'fact' : 'facts'} your resume for ${t.company} relies on`
      })

    if (t.requirements.length > 0 && unread(t)) {
      rest.push({ kind: 'run-fit', targetId: t.id, text: `Read the fit for ${t.role} at ${t.company}` })
    } else if (t.tier === 3) {
      continue
    } else if (!doc && !unread(t) && !skips(t) && t.requirements.length > 0) {
      rest.push({ kind: 'build-resume', targetId: t.id, text: `Write your resume for ${t.company}` })
    } else if (t.nextStep.trim() !== '') {
      rest.push({ kind: 'next-step', targetId: t.id, text: `${t.nextStep.trim()} · ${t.company}` })
    }
  }
  return [...facts, ...rest].slice(0, MAX_ACTIONS)
}
