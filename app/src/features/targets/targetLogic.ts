import { AiError, type AiErrorCode } from '../../ai/errors'
import { readPosting, type PostingRead } from '../../ai/tasks/readPosting'
import { runTask } from '../../ai/task'
import { byteLength, fitsPrompt, MAX_SOURCE_BYTES } from '../../ai/size'
import { MAX_CHARS, MIN_CHARS, PageTextError, checkPageLength, readPageText } from '../../ingest/pageText'
import { newId } from '../../model/ids'
import type { Repo } from '../../model/repo'
import type { Source, Status, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { BROWSER_UNAVAILABLE, LINK_FAILED } from '../messages'
import { LINK_NEEDS_APP, checkLink } from '../links'

export const DUPLICATE = 'You already have this job'
export const POSTING_TOO_SHORT = `We couldn't read a posting from that. Paste the whole job posting: it needs at least ${MIN_CHARS} characters.`
export const STATUSES: Status[] = [
  'To apply',
  'Applied',
  'Recruiter screen',
  'Interviewing',
  'Offer',
  'Rejected',
  'Withdrawn',
  'Skipped'
]
export const TIER_HEADINGS: Record<Target['tier'], string> = {
  1: '1 · Apply this week',
  2: '2 · Next 2 weeks',
  3: '3 · Opportunistic',
  4: '4 · Deprioritize'
}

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
    return `${u.hostname.toLowerCase().replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}${keep.length ? `?${keep.join('&')}` : ''}`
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
}

/**
 * Reads a posting and saves it as a target at tier 3, "To apply". Throws TargetError when the input is refused
 * and NeedsDetails when Claude could not read it; in both cases nothing is saved.
 */
export async function addTarget(repo: Repo, rt: Runtime, input: TargetInput): Promise<Target> {
  let url: string | undefined
  let host = 'Pasted posting'
  if (input.url !== undefined) {
    const link = checkLink(input.url)
    if (!link.ok) throw new TargetError(link.text)
    url = link.url
    host = link.host
    const want = normalizeUrl(url)
    if ((await repo.targets.all()).some((t) => t.url && normalizeUrl(t.url) === want)) throw new TargetError(DUPLICATE)
  }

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
  } else if (text.length > MAX_CHARS || byteLength(text) > MAX_SOURCE_BYTES) {
    throw new TargetError(new PageTextError('long').message)
  } else if (text.trim().length < MIN_CHARS) {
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
  const by = { company: input.company?.trim() ?? '', role: input.role?.trim() ?? '' }
  let read: PostingRead
  if (by.company && by.role) {
    read = { company: by.company, role: by.role, requirements: [], knockouts: [] }
  } else {
    try {
      if (!(await fitsPrompt(rt, readPosting.prompt({ source })))) throw new AiError('too-long')
      read = await runTask(rt, readPosting, { source })
    } catch (e) {
      throw new NeedsDetails(e instanceof AiError ? e.code : 'failed', text, url)
    }
  }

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
    nextStep: 'Read the fit',
    status: 'To apply',
    addedAt: source.addedAt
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
  return target
}

export type TargetEdit = Partial<Pick<Target, 'tier' | 'status' | 'reason' | 'nextStep' | 'contact'>>

/** One write. Choosing a tier marks it as set by the person. */
export async function editTarget(repo: Repo, id: string, edit: TargetEdit): Promise<void> {
  const t = await repo.targets.get(id)
  if (!t) return
  const next: Target = { ...t, ...edit }
  if (edit.tier !== undefined) next.tierSetBy = 'person'
  if (next.contact === '') delete next.contact
  await repo.targets.put(next)
}

/** Removes the target with its posting source, fit reads and resumes. The target goes last, so a failed remove can be tried again. */
export async function removeTarget(repo: Repo, id: string): Promise<void> {
  const t = await repo.targets.get(id)
  if (!t) return
  for (const f of await repo.fitReads.all()) if (f.targetId === id) await repo.fitReads.remove(f.id)
  for (const r of await repo.resumes.all()) if (r.targetId === id) await repo.resumes.remove(r.id)
  await repo.sources.remove(t.sourceId)
  await repo.targets.remove(id)
}
