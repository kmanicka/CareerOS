import type {
  Contact,
  Direction,
  EligibilityAnswer,
  FitResult,
  FitRead,
  Id,
  Rec,
  Status,
  Target,
  Verdict
} from '../model/types'
import { jobVerdict } from './dealBreakers'
import { localDay } from './days'
import { nextStep, type NextStepKind } from './nextStep'

// The person's jobs as a coach may read them (PRD 10 listJobs, getJob, getFitRead): ids, tiers, statuses, dates, the
// kind of the next step and the fit read's own verdict. Never the person's answers to deal-breakers or must-haves (the
// verdict is the read's own, before them), never a contact's name (the name typed on Jobs is left out, and a next step
// through a contact is only its kind), and never a rejected fact.

export interface JobsInput {
  targets: Target[]
  /** Each job's latest fit read. */
  fits: Map<Id, FitRead>
  records: Rec[]
  answers: EligibilityAnswer[]
  direction?: Direction | null
  contacts?: Contact[]
  today: Date
}

export interface JobItem {
  id: Id
  company: string
  role: string
  tier: 1 | 2 | 3 | 4
  status: Status
  addedAt: string
  statusSince?: string
  dueOn?: string
  postedOn?: string
  /** The kind of the one next step (domain/nextStep.ts); its words are each screen's. */
  next: NextStepKind
  /** The latest fit read: when, and its own verdict before the person's answers. */
  fit?: { createdAt: string; verdict: Verdict }
}

function itemOf(t: Target, i: JobsInput): JobItem {
  const fit = i.fits.get(t.id)
  const verdict = jobVerdict(t, fit, i.records, i.answers, i.direction ?? null, i.today)
  const step = nextStep({
    target: t,
    fit,
    verdict,
    contacts: i.contacts,
    records: i.records,
    today: localDay(i.today)
  })
  return {
    id: t.id,
    company: t.company,
    role: t.role,
    tier: t.tier,
    status: t.status,
    addedAt: t.addedAt,
    ...(t.statusSince ? { statusSince: t.statusSince } : {}),
    ...(t.dueOn ? { dueOn: t.dueOn } : {}),
    ...(t.postedOn ? { postedOn: t.postedOn } : {}),
    next: step.kind,
    ...(fit ? { fit: { createdAt: fit.createdAt, verdict: fit.baseVerdict ?? fit.verdict } } : {})
  }
}

/** Every saved job, in the order it was saved. */
export const listJobs = (i: JobsInput): JobItem[] =>
  [...i.targets].sort((a, b) => a.addedAt.localeCompare(b.addedAt)).map((t) => itemOf(t, i))

/** One saved job, or null when it isn't saved. */
export function getJob(i: JobsInput & { id: Id }): JobItem | null {
  const t = i.targets.find((x) => x.id === i.id)
  return t ? itemOf(t, i) : null
}

interface FitReadItem {
  requirementId: Id
  result: FitResult
  /** The facts it rests on, none rejected. */
  recordIds: Id[]
}

export interface FitReadView {
  targetId: Id
  createdAt: string
  /** The read's own verdict and reason, before the person's answers. */
  verdict: Verdict
  reason: string
  items: FitReadItem[]
  gaps: Id[]
}

/**
 * A job's latest fit read, as the read itself said it: a must-have the profile didn't show stays "new" whatever the
 * person answered, and the notes, which say what they answered, are left out. Null with no read.
 */
export function getFitRead({
  targetId,
  targets,
  fits,
  records
}: {
  targetId: Id
  targets: Target[]
  fits: Map<Id, FitRead>
  records: Rec[]
}): FitReadView | null {
  const fit = fits.get(targetId)
  if (!fit) return null
  const gates = new Set(
    (targets.find((t) => t.id === targetId)?.requirements ?? []).filter((q) => q.tier === 'gate').map((q) => q.id)
  )
  const live = new Set(records.filter((r) => r.prov.review !== 'rejected').map((r) => r.id))
  return {
    targetId,
    createdAt: fit.createdAt,
    verdict: fit.baseVerdict ?? fit.verdict,
    reason: fit.baseReason ?? fit.reason,
    items: fit.items.map((it) => ({
      requirementId: it.requirementId,
      // A gate with no fact behind it is decided only by the person's answer: the read itself found it new.
      result: gates.has(it.requirementId) && it.recordIds.length === 0 ? 'new' : it.result,
      recordIds: it.recordIds.filter((id) => live.has(id))
    })),
    gaps: fit.gaps
  }
}
