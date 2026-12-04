import { doubled, dueOnOpen, dueRows } from '../../domain/briefings'
import { localDay } from '../../domain/days'
import { nextActions, type Action } from '../../domain/nextActions'
import { justBack } from '../../domain/pace'
import type { Repo } from '../../model/repo'
import { MAX_NEXT_STEPS, type Coach, type Id, type InboxItem } from '../../model/types'
import { INBOX_LIMITS } from '../../runtime/limits'
import type { Runtime } from '../../runtime/types'
import { briefingSteps } from '../chat'
import { CODE_WHY } from './copy'

// Briefings on open (PRD v2.5 9.5, #539), the fallback for a scheduled run that couldn't happen: Claude's schedule isn't
// set up, or the desktop app was closed. When CareerOS opens and a coach's run is due with no briefing, the page makes
// it, in the same shape, `via: 'open'`. Since last time is code's on Today, as for every briefing; Due and Found are
// code's; the next steps are Claude's where it can take chat turns here, else code's. Nothing changes a record.

type Briefing = Extract<InboxItem, { kind: 'briefing' }>
type Step = Briefing['next'][number]
/** A stored inbox document, read only as far as a briefing's run needs; anything else about it is unchecked. */
type Head = { id: Id; at: string; via: string; kind?: unknown; coach?: string; accepted?: unknown }

const heads = (docs: unknown[]): Head[] =>
  docs.filter((d): d is Head => {
    const h = d as Partial<Head> | null
    return typeof h?.id === 'string' && typeof h.at === 'string' && typeof h.via === 'string'
  })

/** A briefing's document id: one per coach and run (local time), so two windows opening at once make the same one. */
const idOf = (coach: Id, run: Date) => {
  const hm = [run.getHours(), run.getMinutes()].map((n) => String(n).padStart(2, '0')).join('')
  return `open-${coach}-${localDay(run).replace(/-/g, '')}-${hm}`.replace(/[^\w-]/g, '-').slice(-100)
}

/** Code's next steps, from what to do next across the jobs (domain/nextActions.ts), as far as the coach reads. */
export function codeSteps(actions: Action[], reads: readonly string[]): Step[] {
  const out: Step[] = []
  for (const a of actions) {
    const s: Step =
      a.kind === 'review-facts'
        ? { action: 'reviewFacts', why: CODE_WHY.reviewFacts }
        : a.kind === 'follow-up'
          ? { action: 'draftFollowUp', target: a.targetId, why: CODE_WHY.draftFollowUp }
          : a.kind === 'prepare'
            ? { action: 'prepInterview', target: a.targetId, why: CODE_WHY.prepInterview }
            : a.kind === 'run-fit'
              ? { action: 'readFit', target: a.targetId, why: CODE_WHY.readFit }
              : { action: 'openJob', target: a.targetId, why: CODE_WHY.openJob }
    if (!reads.includes(a.kind === 'review-facts' ? 'profile' : 'jobs')) continue
    if (!out.some((o) => o.action === s.action && o.target === s.target)) out.push(s)
  }
  return out.slice(0, MAX_NEXT_STEPS)
}

/** The briefing for one coach's run. */
async function briefingFor(
  repo: Repo,
  rt: Runtime,
  coach: Coach,
  run: Date,
  found: Id[],
  quiet: boolean,
  now: Date
): Promise<Briefing> {
  const today = localDay(now)
  const [targets, contacts, records, resumes, fits] = await Promise.all([
    repo.targets.all(),
    repo.contacts.all(),
    repo.records.all(),
    repo.resumes.all(),
    repo.fitReads.all()
  ])
  const due = dueRows(coach.reads, targets, contacts, today)
  let next = await briefingSteps(rt, repo, coach, quiet, now).catch(() => null)
  next ??= codeSteps(nextActions({ targets, records, resumes, fits, contacts, today }), coach.reads)
  return {
    id: idOf(coach.id, run),
    at: now.toISOString(),
    via: 'open',
    coach: coach.id,
    kind: 'briefing',
    due: quiet ? due.slice(0, 1) : due,
    next: quiet ? next.slice(0, 1) : next,
    found
  }
}

/**
 * On open: deletes a briefing made here that a scheduled run has since doubled (domain/briefings.ts `doubled`), then
 * makes a briefing for each coach whose run is due (`dueOnOpen`: on, not on a break). Found lists what came from that
 * coach since its last briefing and no briefing lists yet. Quieter mode, and the day back from a break, keep one row
 * and one step. Says how many it made.
 */
export async function briefOnOpen(repo: Repo, rt: Runtime, now = new Date()): Promise<number> {
  const [docs, coaches, prefs] = await Promise.all([repo.inbox.all(), repo.coaches.all(), repo.prefs()])
  const all = heads(docs)
  const gone = new Set(
    coaches.flatMap((c) =>
      doubled(
        c,
        all.filter((i) => i.kind === 'briefing')
      )
    )
  )
  for (const id of gone) await repo.inbox.remove(id)
  const items = all.filter((i) => !gone.has(i.id))
  const briefings = items.filter((i) => i.kind === 'briefing')
  const quiet = !!prefs.quiet || justBack(prefs, localDay(now))
  const listed = new Set(
    briefings.flatMap((b) => {
      const f = (b as { found?: unknown }).found
      return Array.isArray(f) ? f : []
    })
  )
  let made = 0
  for (const coach of coaches) {
    const run = dueOnOpen(coach, briefings, prefs, now)
    if (!run) continue
    const mine = briefings.filter((b) => b.coach === coach.id).map((b) => b.at)
    const since = mine.reduce((a, b) => (b > a ? b : a), '')
    const found = items
      .filter((i) => i.kind !== 'briefing' && i.coach === coach.id && !i.accepted && i.at > since && !listed.has(i.id))
      .map((i) => i.id)
      .filter((id) => /^[\w-]{1,100}$/.test(id))
      .slice(0, INBOX_LIMITS.found)
    try {
      await repo.inbox.put(await briefingFor(repo, rt, coach, run, found, quiet, now))
      made++
    } catch {
      // Another window made it first, or the write failed: the missed-run note says so if nothing came (#538).
    }
  }
  return made
}

const opening = new WeakMap<Repo, Promise<number>>()
/** briefOnOpen once for this repo, which is once per open of CareerOS; From Claude reads again when it made any. */
export function openBriefings(repo: Repo, rt: Runtime, now = new Date()): Promise<number> {
  let p = opening.get(repo)
  if (!p) {
    p = briefOnOpen(repo, rt, now).catch(() => 0)
    opening.set(repo, p)
  }
  return p
}
