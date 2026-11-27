// Shared setup for the Targets screen tests. Only tests import this file.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import acme from '../../../fixtures/ai/readPosting.acme.json'
import { createRepo, type Repo } from '../../model/repo'
import type { Target } from '../../model/types'
import { TargetsScreen } from '../../features/targets'
import { aTarget, fakeRuntime } from '../builders'
import { renderWithStore } from '../render'

const fx = (n: string) => readFileSync(join(__dirname, '../../../fixtures/postings', n), 'utf8')
export const ACME = fx('acme-senior-pm.txt')
export const HOSTILE = fx('hostile.txt')
export const ACME_URL = 'https://boards.acme.example.test/jobs/4012'
export const TODAY = new Date('2026-11-26T12:00:00Z')
export { acme }

let remount = () => {}

/** The Targets screen, open, over a store with Claude's posting answer and the Acme page. */
export function setup(o: { ai?: unknown; pages?: Record<string, string> } = {}) {
  const ai = 'ai' in o ? o.ai : JSON.parse(JSON.stringify(acme))
  const rt = fakeRuntime({
    ai: ai === undefined ? {} : { readPosting: ai },
    pages: o.pages ?? { [ACME_URL]: ACME }
  })
  const view = renderWithStore({ rt, repo: createRepo(rt.store) }, ({ repo, rt }) => (
    <TargetsScreen repo={repo} rt={rt} today={() => TODAY} />
  ))
  remount = view.remount
  return view
}

/** Save these jobs, as tgt_0, tgt_1 and so on, and open the screen again so it reads them. */
export async function seed(repo: Repo, ts: Partial<Target>[]) {
  for (const [i, t] of ts.entries()) {
    await repo.targets.put(
      aTarget({ id: `tgt_${i}`, sourceId: `src_${i}`, addedAt: `2026-11-0${i + 1}T00:00:00.000Z`, ...t })
    )
  }
  remount()
}
export const target = (id: string, over: Partial<Target> = {}): Target => aTarget({ id, ...over })

// The add form sits behind "Add job" once there are jobs.
const openAdd = async () => {
  await waitFor(() => {
    if (!screen.queryByLabelText('Add a job link') && !screen.queryByRole('button', { name: 'Add job' }))
      throw new Error('not ready')
  })
  const b = screen.queryByRole('button', { name: 'Add job' })
  if (b) fireEvent.click(b)
}
export const addLink = async (url: string) => {
  await openAdd()
  fireEvent.change(await screen.findByLabelText('Add a job link'), { target: { value: url } })
  fireEvent.click(screen.getByRole('button', { name: 'Read job link' }))
}
export const addText = async (text: string) => {
  await openAdd()
  fireEvent.change(await screen.findByLabelText('Paste the job posting'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Read pasted posting' }))
}
// A row's title is a link to the job; its chevron button, named "Edit <title>", opens the inline editor.
export const openRow = async (title: string | RegExp) => {
  const has = (n: string) => (typeof title === 'string' ? n.includes(title) : title.test(n))
  await screen.findByText((_, el) => el?.classList.contains('entry-title') === true && has(el.textContent ?? ''))
  const row = screen
    .getAllByRole('button')
    .find((b) => b.hasAttribute('aria-expanded') && has(b.getAttribute('aria-label') ?? ''))!
  fireEvent.click(row)
}
