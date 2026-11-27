// Shared setup for the fit tests: the job screen for the Acme job, with Claude's fit answer. Only tests import this file.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import answer from '../../../fixtures/ai/assessFit.acme.json'
import posting from '../../../fixtures/ai/readPosting.acme.json'
import type { FitAnswer } from '../../ai/tasks/assessFit'
import type { Direction, Target } from '../../model/types'
import { TargetScreen } from '../../features/fit'
import { aSource, fakeRuntime, seededRepo } from '../builders'
import { RECORDS, TARGET } from '../fixtures/fitFixtures'

export { posting }
export const ACME_TEXT = readFileSync(join(__dirname, '../../../fixtures/postings/acme-senior-pm.txt'), 'utf8')
/** A fresh copy of Claude's fit answer for the Acme job. */
export const fresh = () => JSON.parse(JSON.stringify(answer)) as FitAnswer
/** The Acme posting as saved when the job was added. */
export const ACME_SOURCE = aSource({
  id: 'src_acme',
  kind: 'posting',
  name: 'Acme · Senior Product Manager, Payments',
  text: 'old'
})

interface Opts {
  /** Claude's fit answer: the Acme answer unless given. */
  ai?: unknown
  /** Changes to the Acme job, or null for no job. */
  target?: Partial<Target> | null
  /** Save Jordan's records; true unless false. */
  records?: boolean
  direction?: Direction
}
export async function setup(o: Opts = {}) {
  const rt = fakeRuntime({
    ai: { assessFit: 'ai' in o ? o.ai : fresh(), readPosting: JSON.parse(JSON.stringify(posting)) }
  })
  const repo = await seededRepo(rt, {
    targets: o.target !== null ? [{ ...TARGET, ...o.target }] : [],
    records: o.records !== false ? RECORDS : []
  })
  if (o.direction) await repo.setDirection(o.direction)
  await repo.sources.put(ACME_SOURCE)
  const mount = (id = TARGET.id) => render(<TargetScreen repo={repo} rt={rt} targetId={id} />)
  return { rt, repo, prompts: rt.asked.assessFit, mount }
}
export const readFit = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Read the fit' }))
  await screen.findByRole('heading', { name: /Apply|Skip this one/ })
}
