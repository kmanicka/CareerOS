// Shared setup for the LinkedIn edits tests: Jordan's records, the Acme job and Jordan's LinkedIn text.
// Only tests import this file.
import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import answer from '../../../fixtures/ai/writeLinkedInEdits.jordan.json'
import type { Repo } from '../../model/repo'
import type { Rec, Target } from '../../model/types'
import { EditsPanel } from '../../features/linkedin/EditsPanel'
import type { Snapshot, StoredEdits } from '../../features/linkedin/edits'
import { fakeRuntime, seededRepo } from '../builders'
import { RESUME_RECORDS, TARGET } from '../fixtures/resumeFixtures'

/** A fresh copy of Claude's edits answer for Jordan. */
export const fresh = () =>
  JSON.parse(JSON.stringify(answer)) as { edits: { field: string; proposed: string; restsOn: string[] }[] }
export const T1: Target = { ...TARGET, tier: 1 }
export const T2: Target = { ...TARGET, id: 'tgt_init', company: 'Initech', role: 'Product Lead, Billing', tier: 2 }
export const SNAP: Snapshot = {
  headline: 'Senior Product Manager, Monetization at Northwind Labs',
  about:
    'Senior product manager with eight years in B2B software.\n\nI grow teams through coaching and ship pricing changes that move revenue.',
  positions: [
    {
      recordId: 'rec_pos_senior',
      title: 'Senior Product Manager, Monetization',
      organization: 'Northwind Labs',
      description:
        'Own pricing and packaging for the self-serve and sales-led plans. Led the move to usage-based pricing for 4,100 accounts.'
    },
    {
      recordId: 'rec_pos_dash',
      title: 'Product Manager, Dashboards',
      organization: 'Acme Analytics',
      description: 'Built dashboards for analysts.'
    }
  ],
  takenAt: '2026-11-10T00:00:00.000Z',
  sourceId: 'src_li'
}

interface Opts {
  /** Claude's answer: a fresh copy of Jordan's edits for each call unless given. */
  reply?: unknown
  records?: Rec[]
  targets?: Target[]
  /** The saved LinkedIn text; SNAP unless given, none when null. */
  snapshot?: Snapshot | null
}
export async function setup(o: Opts = {}) {
  const rt = fakeRuntime({ ai: { writeLinkedInEdits: 'reply' in o ? o.reply : () => fresh() } })
  const repo = await seededRepo(rt, {
    records: o.records ?? RESUME_RECORDS,
    targets: o.targets ?? [T1],
    meta: o.snapshot !== null ? { linkedin: o.snapshot ?? SNAP } : {}
  })
  const mount = () => render(<EditsPanel repo={repo} rt={rt} />)
  return { rt, repo, prompts: rt.prompts, mount }
}
export const write = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
  await screen.findByRole('list', { name: 'LinkedIn edits' })
}
export const row = (name: string) => screen.getByRole('heading', { name }).closest('li') as HTMLElement
export const stored = async (repo: Repo) => (await repo.meta.get<StoredEdits>('linkedinEdits'))!

/** A clipboard that accepts every write, in place of the browser's. */
export function stubClipboard(): { writeText: ReturnType<typeof vi.fn> } {
  const clipboard = { writeText: vi.fn(async () => {}) }
  Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true })
  return clipboard
}
