import { AiError } from '../../ai/errors'
import { runTask } from '../../ai/task'
import { fitsPrompt } from '../../ai/size'
import {
  checkEdits,
  writeLinkedInEdits,
  type LinkedInEdit,
  type LinkedInInput
} from '../../ai/tasks/writeLinkedInEdits'
import type { Repo } from '../../model/repo'
import type { Id, Rec, Target } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { FitError, NO_PROFILE, usable } from '../../domain/profile'
import type { FolioProfile } from './folio/types'

// The person's current LinkedIn text, and the edits written for it. Nothing here reads or writes LinkedIn:
// the snapshot is filled when an import finishes (or by pasting), and the edits are text for the person to copy.

export const NEED_LINKEDIN = 'Import your LinkedIn profile first, or paste your current headline and About here.'
export const NEED_TARGET = "Add a job you're aiming for first."
export const CHANGED = 'Your LinkedIn text has changed since these were written.'
export const FOOTNOTE = 'Applying these to LinkedIn for you is coming in an update.'
export const GONE = 'Your profile no longer supports this. Write the edits again before using it.'
export const COPY_FAILED = "Copy didn't work. Select the text and copy it yourself."

export interface SnapshotPosition {
  recordId?: Id
  title: string
  organization: string
  description: string
}
export interface Snapshot {
  headline: string
  about: string
  positions: SnapshotPosition[]
  takenAt: string
  sourceId: Id
}
export interface StoredEdits {
  edits: LinkedInEdit[]
  createdAt: string
  takenAt: string
}

export const SNAPSHOT_ID = 'linkedin'
export const EDITS_ID = 'linkedinEdits'

/** Why edits were not written, in words to show the person. Nothing was saved. */
export class EditsError extends Error {
  constructor(
    public code: 'no-snapshot' | 'no-targets',
    message: string
  ) {
    super(message)
  }
}

const norm = (s: string | undefined) => (s ?? '').trim().toLowerCase()
const clean = (s: string | undefined) => (s ?? '').replace(/[^\S\n]+/g, ' ').trim()

/**
 * The profile as it was read: headline, About and each position's description. A position is matched to its record by
 * organisation and title, ignoring case and spaces; a record that is rejected, or that an earlier position took, is not matched.
 */
export function snapshotFrom(
  profile: FolioProfile,
  records: Rec[],
  sourceId: Id,
  takenAt = new Date().toISOString()
): Snapshot {
  const taken = new Set<Id>()
  const positions = profile.experience
    .filter((e) => clean(e.title) && clean(e.company))
    .map((e): SnapshotPosition => {
      const hit = records.find(
        (r) =>
          r.kind === 'position' &&
          r.prov.review !== 'rejected' &&
          !taken.has(r.id) &&
          norm(r.organization) === norm(e.company) &&
          norm(r.title) === norm(e.title)
      )
      if (hit) taken.add(hit.id)
      return {
        ...(hit ? { recordId: hit.id } : {}),
        title: clean(e.title),
        organization: clean(e.company),
        description: (e.description ?? '').trim()
      }
    })
  return { headline: clean(profile.intro.headline), about: (profile.about ?? '').trim(), positions, takenAt, sourceId }
}

/** Saves a snapshot. Its time always moves forward, so a newer one is never taken for the old one. */
export async function saveSnapshot(repo: Repo, snap: Snapshot): Promise<Snapshot> {
  const earlier = await repo.meta.get<Snapshot>(SNAPSHOT_ID)
  const takenAt =
    earlier && snap.takenAt <= earlier.takenAt ? new Date(Date.parse(earlier.takenAt) + 1).toISOString() : snap.takenAt
  const saved = { ...snap, takenAt }
  await repo.meta.put(SNAPSHOT_ID, saved)
  return saved
}

/** A headline and About the person typed in. There are no position descriptions to match. */
export const pastedSnapshot = (headline: string, about: string): Snapshot => ({
  headline: headline.trim(),
  about: about.trim(),
  positions: [],
  takenAt: new Date().toISOString(),
  sourceId: ''
})

export const readSnapshot = (repo: Repo) => repo.meta.get<Snapshot>(SNAPSHOT_ID)
export const readEdits = (repo: Repo) => repo.meta.get<StoredEdits>(EDITS_ID)

/** Every tier 1 job; when none is tier 1, every job. */
export const chooseTargets = (targets: Target[]): Target[] => {
  const top = targets.filter((t) => t.tier === 1)
  return top.length > 0 ? top : targets
}

const inputFor = (snap: Snapshot, targets: Target[], records: Rec[]): LinkedInInput => {
  const seen = new Set<Id>()
  const positions = snap.positions.flatMap((p) => {
    if (!p.recordId || seen.has(p.recordId)) return []
    seen.add(p.recordId)
    return [{ id: p.recordId, description: p.description }]
  })
  return {
    current: { headline: snap.headline, about: snap.about, positions },
    targets: chooseTargets(targets),
    records
  }
}

/**
 * The saved edits that still pass the honesty check against the records and the LinkedIn text as they are now (by field).
 * A record rejected or removed since the edits were written takes its edits out; the job wording is not checked again.
 */
export function stillSupported(snap: Snapshot, edits: LinkedInEdit[], records: Rec[]): Set<string> {
  return new Set(checkEdits(edits, inputFor(snap, [], records)).edits.map((e) => e.field))
}

/**
 * Asks Claude for edits aimed at the top jobs, keeps only those the records support, and saves them.
 * Claude can take a minute: afterwards the snapshot, the jobs and the records are read again and the check runs against what is stored now.
 * Edits written for a snapshot that has changed meanwhile are not saved (`stale`).
 */
export async function buildEdits(repo: Repo, rt: Runtime): Promise<{ stale: boolean; dropped: number }> {
  const snap = await readSnapshot(repo)
  if (!snap) throw new EditsError('no-snapshot', NEED_LINKEDIN)
  const targets = await repo.targets.all()
  if (targets.length === 0) throw new EditsError('no-targets', NEED_TARGET)
  const records = await repo.records.all()
  if (usable(records).length === 0) throw new FitError('no-profile', NO_PROFILE)
  const input = inputFor(snap, targets, records)
  if (!(await fitsPrompt(rt, writeLinkedInEdits.prompt(input)))) throw new AiError('too-long')
  const answer = await runTask(rt, writeLinkedInEdits, input)

  const now = await readSnapshot(repo)
  if (!now || now.takenAt !== snap.takenAt) return { stale: true, dropped: 0 }
  const again = checkEdits(answer.edits, inputFor(now, await repo.targets.all(), await repo.records.all()))
  const earlier = await readEdits(repo)
  let createdAt = new Date().toISOString()
  if (earlier && createdAt <= earlier.createdAt) createdAt = new Date(Date.parse(earlier.createdAt) + 1).toISOString()
  await repo.meta.put<StoredEdits>(EDITS_ID, { edits: again.edits, createdAt, takenAt: snap.takenAt })
  return { stale: false, dropped: (answer.dropped ?? 0) + again.dropped }
}
