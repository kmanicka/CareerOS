// The Skill map card (docs/specs/skills.md, #305), through the whole app: offered from "What can you do?", its two
// groups, the facts behind each skill, Open and Make a learning plan.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { App } from '../../App'
import type { FitRead, Rec, Target } from '../../model/types'
import { AT, aRecord, fakeRuntime, seededRepo, type StoreData } from '../../test/builders'
import { RECORDS, TARGET } from '../../test/fixtures/fitFixtures'

const K8S = 'Kubernetes in production'
const globex: Target = {
  ...TARGET,
  id: 'tgt_globex',
  sourceId: 'src_globex',
  company: 'Globex',
  role: 'Platform Product Manager',
  addedAt: '2026-11-02T00:00:00.000Z',
  requirements: [
    { id: 'g_sql', text: 'Strong SQL', tier: 'core', quote: 'q' },
    { id: 'g_k8s', text: K8S, tier: 'core', quote: 'q' }
  ]
}
const globexFit: FitRead = {
  id: 'fit_globex',
  targetId: globex.id,
  createdAt: AT,
  items: [
    { requirementId: 'g_sql', result: 'met', recordIds: ['rec_skill_sql'], note: 'n' },
    // A rejected skill is never what a requirement was met with.
    { requirementId: 'g_k8s', result: 'new', recordIds: [], note: 'n' }
  ],
  gaps: ['g_k8s'],
  verdict: 'apply',
  reason: 'r'
}
const dash = aRecord('achievement', { id: 'rec_ach_sql', text: 'Built SQL dashboards for sales' })
const JOBS: StoreData = { targets: [globex], fitReads: [globexFit] }

beforeEach(() => {
  location.hash = ''
  window.innerWidth = 1280
})
afterEach(cleanup)

async function askMap(data: StoreData = JOBS, records: Rec[] = [...RECORDS, dash]) {
  location.hash = '#/c/new'
  const rt = fakeRuntime()
  await seededRepo(rt, { records, ...data })
  render(<App boot={() => Promise.resolve(rt)} />)
  await screen.findByRole('log', { name: 'Conversation' })
  fireEvent.click(await screen.findByRole('button', { name: 'What can you do?' }))
  fireEvent.click(await screen.findByRole('button', { name: 'What skills do my jobs ask for?' }))
}
const log = () => screen.getByRole('log', { name: 'Conversation' })
const lastCard = (kind: string) => {
  const c = within(log())
    .queryAllByText(kind, { selector: '.ui-card-kind' })
    .map((k) => k.closest('.ui-card') as HTMLElement)
    .at(-1)
  if (!c) throw new Error(`No ${kind} card yet`)
  return c
}
const rows = (card: HTMLElement, group: string) =>
  within(within(card).getByRole('list', { name: group }))
    .getAllByRole('listitem')
    .map((r) => r.querySelector('.ui-row-main > div')?.textContent)

describe('the skill map', () => {
  it('groups the skills from facts, with the facts behind each and the jobs that ask, and leaves out a rejected one', async () => {
    await askMap()
    const card = await waitFor(() => lastCard('Skill map'))
    expect(within(card).getByRole('heading', { name: '2 skills from your facts' })).toBeTruthy()
    expect(rows(card, 'Your jobs ask for these')).toEqual(['SQL'])
    expect(rows(card, 'In your facts, not asked for yet')).toEqual(['Stakeholder management'])
    // The rejected Kubernetes skill is not on the map.
    expect(within(card).queryByText('Kubernetes')).toBeNull()
    const sql = within(within(card).getByRole('list', { name: 'Your jobs ask for these' })).getByRole('listitem')
    expect(within(sql).getByText('Asked for by Globex')).toBeTruthy()
    // The chips: the skill, and the achievement whose words name it.
    expect(within(sql).getAllByRole('button')).toHaveLength(2)
  })

  it('Make a learning plan starts one for the most-asked gap learnable in weeks; Open shows the map in Details', async () => {
    await askMap()
    const card = await waitFor(() => lastCard('Skill map'))
    expect(within(card).getByText(`The most-asked gap you could learn in weeks: ${K8S}.`)).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: 'Open the skill map in Details' }))
    expect(await screen.findByRole('heading', { name: '2 skills from your facts', level: 2 })).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: `Make a learning plan: ${K8S}` }))
    const plan = await waitFor(() => lastCard('Learning path'))
    expect(within(plan).getByRole('heading', { name: K8S })).toBeTruthy()
  })

  it('with no skills in the facts, says where skills come from and offers Profile', async () => {
    await askMap(
      {},
      RECORDS.filter((r) => r.kind !== 'skill')
    )
    const card = await waitFor(() => lastCard('Skill map'))
    expect(within(card).getByText('No skills in your facts yet')).toBeTruthy()
    expect(within(card).getByRole('button', { name: 'Open Profile' })).toBeTruthy()
    expect(within(card).queryByRole('button', { name: /Make a learning plan/ })).toBeNull()
  })
})
