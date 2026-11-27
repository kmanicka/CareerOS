import { AiError } from '../../ai/errors'
import { checkLines, writeResume } from '../../ai/tasks/writeResume'
import { runTask } from '../../ai/task'
import { fitsPrompt } from '../../ai/size'
import { versionsFor } from '../../export/resumeModel'
import { newId } from '../../model/ids'
import type { Repo } from '../../model/repo'
import type { ResumeDoc } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { FitError, NOT_FOUND, NO_PROFILE, usable } from '../../domain/profile'

export const NEED_FIT = 'Read the fit first.'

/** Why a resume was not built, in words to show the person. Nothing was saved. */
export class ResumeError extends Error {
  constructor(
    public code: 'no-fit',
    message: string
  ) {
    super(message)
  }
}

/**
 * Asks Claude for lines aimed at one job, keeps only those the records support, and saves the result as a new version. Earlier versions stay.
 */
export async function buildResume(
  repo: Repo,
  rt: Runtime,
  targetId: string
): Promise<{ doc: ResumeDoc; dropped: number }> {
  const target = await repo.targets.get(targetId)
  if (!target) throw new FitError('no-target', NOT_FOUND)
  const fit = await repo.latestFit(targetId)
  if (!fit) throw new ResumeError('no-fit', NEED_FIT)
  const records = await repo.records.all()
  if (usable(records).length === 0) throw new FitError('no-profile', NO_PROFILE)
  const input = { target, fit, records }
  if (!(await fitsPrompt(rt, writeResume.prompt(input)))) throw new AiError('too-long')
  const answer = await runTask(rt, writeResume, input)

  // Claude can take a minute. The job may be gone and the records may have changed, so check again against what is stored now.
  if (!(await repo.targets.get(targetId))) throw new FitError('no-target', NOT_FOUND)
  const now = await repo.records.all()
  const again = checkLines(answer.lines, now)
  const dropped = (answer.dropped ?? 0) + again.dropped

  const earlier = versionsFor(await repo.resumes.all(), targetId)[0]
  let createdAt = new Date().toISOString()
  if (earlier && createdAt <= earlier.createdAt) createdAt = new Date(Date.parse(earlier.createdAt) + 1).toISOString()
  const lines = again.lines.map((l) => ({ ...l, id: newId('line') }))
  const doc: ResumeDoc = { id: newId('res'), targetId, lines, createdAt }
  await repo.resumes.put(doc)
  await repo.pruneVersions(targetId)
  return { doc, dropped }
}
