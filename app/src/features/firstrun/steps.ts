import type { Repo } from '../../model/repo'
import type { Direction, Rec, Source, Target } from '../../model/types'

export const STEPS = ['What are you looking for?', 'Add your resume', 'Add one job']

/** Everything the steps are read from. Progress is never stored; it is worked out from this. */
export interface Progress {
  direction: Direction | null
  sources: Source[]
  records: Rec[]
  targets: Target[]
}

export const resumeDone = (sources: Source[], records: Rec[]): boolean =>
  sources.some((s) => s.kind === 'resume') || records.some((r) => r.prov.review !== 'rejected')

export const stepsDone = (p: Progress): [boolean, boolean, boolean] => [
  p.direction !== null,
  resumeDone(p.sources, p.records),
  p.targets.length > 0
]

/** The first step still to do (0, 1 or 2), or 3 when all are done. */
export const firstUndone = (p: Progress): number => {
  const i = stepsDone(p).indexOf(false)
  return i === -1 ? 3 : i
}

/** A first run is nothing at all, with setup not skipped. A direction alone does not end it. */
export const isFirstRun = (p: Progress, skipped: boolean): boolean =>
  !skipped && p.sources.length === 0 && p.records.length === 0 && p.targets.length === 0

export const SETUP_ID = 'setup'

export async function readProgress(repo: Repo): Promise<Progress & { skipped: boolean }> {
  const [direction, sources, records, targets, setup] = await Promise.all([
    repo.direction(),
    repo.sources.all(),
    repo.records.all(),
    repo.targets.all(),
    repo.meta.get<{ dismissed?: boolean }>(SETUP_ID)
  ])
  return { direction, sources, records, targets, skipped: setup?.dismissed === true }
}

/** "Skip setup": the direction is recorded as skipped (an answer already given stays) and the flow does not come back. */
export async function skipSetup(repo: Repo): Promise<void> {
  if (!(await repo.direction())) await repo.setDirection({ wants: '', limits: '', skipped: true })
  await repo.meta.put(SETUP_ID, { id: SETUP_ID, dismissed: true })
}
