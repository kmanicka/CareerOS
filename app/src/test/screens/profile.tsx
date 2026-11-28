// Shared setup for the Profile screen tests: Jordan's resume and Claude's reading of it. Only tests import this file.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, screen, within } from '@testing-library/react'
import fixture from '../../../fixtures/ai/readResume.jordan.json'
import { createRepo, type Repo } from '../../model/repo'
import type { Rec } from '../../model/types'
import { ProfileScreen } from '../../features/profile'
import { fakeRuntime } from '../builders'
import { renderWithStore } from '../render'

export { fixture }
export const resume = readFileSync(join(__dirname, '../../../fixtures/jordan/resume.txt'), 'utf8')
/** How many records Claude reads from the resume. */
export const N = fixture.records.length

/** The Profile screen, open, over an empty store, with Claude's answer to readResume. */
export function setup(
  ai: unknown = JSON.parse(JSON.stringify(fixture)),
  opts: { add?: string; bridge?: { id: string; for?: string } } = {}
) {
  const rt = fakeRuntime({ ai: { readResume: ai } })
  return renderWithStore({ rt, repo: createRepo(rt.store) }, ({ repo, rt }) => (
    <ProfileScreen repo={repo} rt={rt} add={opts.add} bridge={opts.bridge} />
  ))
}
export const paste = async (text = resume) => {
  fireEvent.change(await screen.findByLabelText('Paste your resume'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Read pasted text' }))
}
export const addPasted = async () => {
  await paste()
  await screen.findByText(/Added \d+ records/)
}
export const region = (name: string) => screen.getByRole('region', { name })
export const open = (name: RegExp | string, within_: HTMLElement | undefined = undefined) => {
  const scope = within_ ? within(within_) : screen
  fireEvent.click(scope.getByRole('button', { name }))
}
export const byKind = async (repo: Repo, kind: Rec['kind']) => (await repo.records.all()).filter((r) => r.kind === kind)
