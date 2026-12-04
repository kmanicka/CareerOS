import { AiError, type AiErrorCode } from '../../ai/errors'
import { readPosting, type PostingRead } from '../../ai/tasks/readPosting'
import { runTask, stamp } from '../../ai/task'
import { byteLength, assertFits, MAX_SOURCE_BYTES } from '../../ai/size'
import { MAX_CHARS, MIN_CHARS, PageTextError, checkPageLength, readPageText } from '../../ingest/pageText'
import { newId } from '../../model/ids'
import type { Repo } from '../../model/repo'
import type { Generated, Source, Status, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { BROWSER_UNAVAILABLE, LINK_FAILED, POSTING_TOO_SHORT } from '../messages'
import { LINK_NEEDS_APP, checkLink } from '../links'
import { localDay } from '../../domain/days'
import { logActivity } from '../../state/activity'
import { trimEndOf } from '../../honesty/text'
import { DUPLICATE, FIRST_STEP, PASTED_POSTING, STATUS_STEP } from './copy'

export const STATUSES: Status[] = [
  'To apply',
  'Applied',
  'Recruiter screen',
  'Interviewing',
  'Offer',
  'Accepted',
  'Declined',
  'Rejected',
  'Withdrawn',
  'Skipped'
]

/** A reason to refuse the input, in words to show the person. Nothing was saved. */
export class TargetError extends Error {}

/** Claude could not read the posting. The person can still add the job by giving company and role. */
export class NeedsDetails extends Error {
  constructor(
    public code: AiErrorCode,
    public text: string,
    public url?: string
  ) {
    super(code)
  }
}

export function sortTargets(ts: Target[]): Target[] {
  return [...ts].sort(
    (a, b) =>
      a.tier - b.tier || STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || b.addedAt.localeCompare(a.addedAt)
  )
}

// A job id in the query is part of the job's identity; everything else in the query is not.
const ID_PARAMS = new Set(['gh_jid', 'jobid', 'job_id', 'id'])

/** The same job at the same address, ignoring case, `www.`, a trailing slash, the fragment and tracking in the query. */
export function normalizeUrl(url: string): string {
  try {
    const u = new URL(url.trim())
    const keep = [...u.searchParams.entries()]
      .filter(([k]) => ID_PARAMS.has(k.toLowerCase()))
      .map(([k, v]) => `${k.toLowerCase()}=${v}`)
      .sort()
    return `${u.hostname.toLowerCase().replace(/^www\./, '')}${trimEndOf(u.pathname, '/')}${keep.length ? `?${keep.join('&')}` : ''}`
  } catch {
    return url.trim().toLowerCase()
  }
}

export interface TargetInput {
  url?: string
  /** Posting text. With a url, the page is not read again. */
  text?: string
  /** Given by hand when Claude could not read the posting. */
  company?: string
  role?: string
  /** With company and role, the posting's own location and day (an inbox job, #534). */
  location?: string
  postedOn?: string
}

/**
 * Reads a posting and saves it as a target at tier 3, "To apply". Throws TargetError when the input is refused
 * and NeedsDetails when Claude could not read it; in both cases nothing is saved.
 */
export async function addTarget(repo: Repo, rt: Runtime, input: TargetInput, signal?: AbortSignal): Promise<Target> {
  let url: string | undefined
  let host = PASTED_POSTING
  if (input.url !== undefined) {
    const link = checkLink(input.url)
    if (!link.ok) throw new TargetError(link.text)
    url = link.url
    host = link.host
    const want = normalizeUrl(url)
    if ((await repo.targets.all()).some((t) => t.url && normalizeUrl(t.url) === want)) throw new TargetError(DUPLICATE)
  }

  // A posting read from its page and one pasted are held to the same size limits before anything is saved.
  const tooLong = (t: string) => t.length > MAX_CHARS || byteLength(t) > MAX_SOURCE_BYTES
  const by = { company: input.company?.trim() ?? '', role: input.role?.trim() ?? '' }
  // With company and role given, Claude reads nothing from the text, so it may be short (an inbox job, #534).
  const given = !!(by.company && by.role)
  let text = input.text
  if (text === undefined) {
    if (!url) throw new TargetError(POSTING_TOO_SHORT)
    if (!(await rt.browser.available())) throw new TargetError(LINK_NEEDS_APP)
    try {
      text = checkPageLength(await readPageText(rt, url))
    } catch (e) {
      throw new TargetError(
        e instanceof PageTextError
          ? e.message
          : e instanceof Error && e.message === 'browser-unavailable'
            ? BROWSER_UNAVAILABLE
            : LINK_FAILED
      )
    }
    if (tooLong(text)) throw new TargetError(new PageTextError('long').message)
    if (signal?.aborted) throw new NeedsDetails('cancelled', text, url)
  } else if (tooLong(text)) {
    throw new TargetError(new PageTextError('long').message)
  } else if (!given && text.trim().length < MIN_CHARS) {
    throw new TargetError(POSTING_TOO_SHORT)
  }

  const source: Source = {
    id: newId('src'),
    kind: 'posting',
    name: host,
    ...(url ? { url } : {}),
    text,
    addedAt: new Date().toISOString()
  }
  let read: PostingRead
  let gen: Generated | undefined
  if (given) {
    read = {
      company: by.company,
      role: by.role,
      requirements: [],
      knockouts: [],
      ...(input.location ? { location: input.location } : {}),
      ...(input.postedOn ? { postedOn: input.postedOn } : {})
    }
  } else {
    try {
      await assertFits(rt, readPosting.prompt({ source }))
      read = await runTask(rt, readPosting, { source }, signal)
      gen = stamp(readPosting)
    } catch (e) {
      throw new NeedsDetails(e instanceof AiError ? e.code : 'failed', text, url)
    }
    // A company or role the posting does not write is left empty by the check; the person gives both.
    if (!read.company || !read.role) throw new NeedsDetails('failed', text, url)
  }

  // Stopped while Claude read: nothing is saved.
  if (signal?.aborted) throw new NeedsDetails('cancelled', text, url)
  source.name = `${read.company} · ${read.role}`
  const target: Target = {
    id: newId('tgt'),
    sourceId: source.id,
    ...(url ? { url } : {}),
    company: read.company,
    role: read.role,
    ...(read.location ? { location: read.location } : {}),
    ...(read.pay ? { pay: read.pay } : {}),
    ...(read.postedOn ? { postedOn: read.postedOn } : {}),
    requirements: read.requirements.map((r) => ({ ...r, id: newId('req') })),
    knockouts: read.knockouts,
    tier: 3,
    tierSetBy: 'app',
    reason: '',
    nextStep: FIRST_STEP,
    status: 'To apply',
    statusSince: localDay(new Date()),
    addedAt: source.addedAt,
    ...(gen ? { gen } : {})
  }
  await repo.sources.put(source)
  try {
    await repo.targets.put(target)
  } catch (e) {
    try {
      await repo.sources.remove(source.id)
    } catch {
      /* the save error is what matters */
    }
    throw e
  }
  await logActivity(repo, { kind: 'job-added', ref: { collection: 'targets', id: target.id } })
  return target
}

export type TargetEdit = Partial<Pick<Target, 'tier' | 'status' | 'reason' | 'nextStep' | 'contact' | 'dueOn'>>

const DAY_SHAPE = /^\d{4}-\d{2}-\d{2}$/

/**
 * One write. Choosing a tier marks it as set by the person, and so does typing a next step. A new status records today
 * as the day it changed, clears the date that belonged to the old status, and, past "To apply", sets the next step that
 * status starts with. An empty date clears it; anything that is not a 'YYYY-MM-DD' day is not saved.
 */
export async function editTarget(repo: Repo, id: string, edit: TargetEdit): Promise<void> {
  const t = await repo.targets.get(id)
  if (!t) return
  const next: Target = { ...t, ...edit }
  if (edit.tier !== undefined) next.tierSetBy = 'person'
  // A step the person typed is theirs, and wins on every screen (domain/nextStep.ts); emptying it gives it back.
  if (edit.nextStep !== undefined && edit.nextStep.trim() !== t.nextStep.trim()) {
    if (edit.nextStep.trim() === '') delete next.nextStepBy
    else next.nextStepBy = 'person'
  }
  if (edit.status !== undefined && edit.status !== t.status) {
    next.statusSince = localDay(new Date())
    if (edit.dueOn === undefined) delete next.dueOn
    const step = STATUS_STEP[edit.status]
    // A new status starts from its own step, so a step typed for the old one no longer wins.
    if (step !== undefined && edit.nextStep === undefined) {
      next.nextStep = step
      delete next.nextStepBy
    }
  }
  if (next.contact === '') delete next.contact
  if (next.dueOn !== undefined && !DAY_SHAPE.test(next.dueOn)) {
    if (next.dueOn !== '' && t.dueOn) next.dueOn = t.dueOn
    else delete next.dueOn
  }
  await repo.targets.put(next)
  if (next.status !== t.status)
    await logActivity(repo, { kind: 'job-status', ref: { collection: 'targets', id }, from: t.status, to: next.status })
}

/** Removes the target with its posting source, fit reads and resumes. The target goes last, so a failed remove can be tried again. */
export async function removeTarget(repo: Repo, id: string): Promise<void> {
  const t = await repo.targets.get(id)
  if (!t) return
  for (const f of await repo.fitReads.all()) if (f.targetId === id) await repo.fitReads.remove(f.id)
  for (const r of await repo.resumes.all()) if (r.targetId === id) await repo.resumes.remove(r.id)
  await repo.sources.remove(t.sourceId)
  await repo.targets.remove(id)
  await logActivity(repo, { kind: 'job-removed', ref: { collection: 'targets', id } })
}
