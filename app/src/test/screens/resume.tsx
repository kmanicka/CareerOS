// Shared setup for the resume tests: the job screen for Jordan and the Acme job, with Claude's resume answer.
// Only tests import this file.
import { ToastHost } from '../../ui'
import { fireEvent, render, screen } from '@testing-library/react'
import answer from '../../../fixtures/ai/writeResume.acme.json'
import type { WriteAnswer } from '../../ai/tasks/writeResume'
import type { Repo } from '../../model/repo'
import type { Rec } from '../../model/types'
import { TargetScreen } from '../../features/fit'
import { fakeRuntime, seededRepo } from '../builders'
import { FIT, RESUME_RECORDS, TARGET } from '../fixtures/resumeFixtures'

/** A fresh copy of Claude's resume answer for the Acme job. */
export const fresh = () => JSON.parse(JSON.stringify(answer)) as WriteAnswer
export type Line = WriteAnswer['lines'][number]

interface Opts {
  /** Claude's answer: the Acme answer unless given. */
  ai?: unknown
  records?: Rec[]
  /** Save the fit read first; true unless false. */
  fit?: boolean
}
export async function setup(o: Opts = {}) {
  const rt = fakeRuntime({ ai: { writeResume: 'ai' in o ? o.ai : fresh() } })
  const repo = await seededRepo(rt, {
    targets: [TARGET],
    records: o.records ?? RESUME_RECORDS,
    fitReads: o.fit !== false ? [FIT] : []
  })
  const mount = () =>
    render(
      <>
        <TargetScreen repo={repo} rt={rt} targetId={TARGET.id} />
        <ToastHost />
      </>
    )
  return { rt, repo, prompts: rt.prompts, mount }
}
/** The newest resume version. */
export const latest = async (repo: Repo) => {
  const all = (await repo.resumes.all()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  return all[0]
}
export const write = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Write resume' }))
  await screen.findByRole('region', { name: 'Experience' })
}
export const lineItem = (text: string | RegExp) => screen.getByText(text).closest('li') as HTMLElement
export const asBlob = (data: Blob | string): Blob => (typeof data === 'string' ? new Blob([data]) : data)
