import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { createRepo } from '../../model/repo'
import type { Target } from '../../model/types'
import { localRuntime } from '../../runtime/local'
import { TodayScreen } from './index'

afterEach(cleanup)
const T = '2026-11-01T00:00:00.000Z'
const target = (id: string, over: Partial<Target> = {}): Target => ({
  id,
  sourceId: `src_${id}`,
  company: 'Acme',
  role: 'Product lead',
  requirements: [{ id: 'r', text: 'SQL', tier: 'core', quote: 'SQL' }],
  knockouts: [],
  tier: 3,
  tierSetBy: 'app',
  reason: '',
  nextStep: 'Read the fit',
  status: 'To apply',
  addedAt: T,
  ...over
})
const open = async (ts: Target[]) => {
  const repo = createRepo(localRuntime().store)
  for (const t of ts) await repo.targets.put(t)
  render(<TodayScreen repo={repo} />)
  return repo
}

it('has the heading Today and lists each action as a link to where it happens', async () => {
  const repo = await open([target('a'), target('b', { tier: 1, nextStep: 'Send the note', company: 'Globex' })])
  await repo.records.put({
    id: 'k1',
    kind: 'skill',
    name: 'SQL',
    updatedAt: T,
    prov: { sourceId: 's', quote: 'SQL', review: 'unreviewed' }
  })
  await repo.resumes.put({
    id: 'u',
    targetId: 'b',
    createdAt: T,
    lines: [{ id: 'l', section: 'skills', text: 'SQL', restsOn: ['k1'], needsConfirm: false }]
  })
  await repo.fitReads.put({ id: 'f', targetId: 'b', items: [], gaps: [], verdict: 'apply', reason: 'x', createdAt: T })
  cleanup()
  render(<TodayScreen repo={repo} />)
  expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeTruthy()
  const facts = await screen.findByRole('link', { name: 'Confirm 1 fact your resume for Globex relies on' })
  expect(facts.getAttribute('href')).toBe('#/profile')
  expect(screen.getByRole('link', { name: 'Send the note · Globex' }).getAttribute('href')).toBe('#/targets/b')
  expect(screen.getByRole('link', { name: 'Read the fit for Product lead at Acme' }).getAttribute('href')).toBe(
    '#/targets/a'
  )
  expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(3)
})

it('says nothing needs you when there are jobs and no actions', async () => {
  await open([target('a', { status: 'Rejected' })])
  expect(await screen.findByText('Nothing needs you right now.')).toBeTruthy()
})

it('points to adding a job when there are none', async () => {
  await open([])
  expect(await screen.findByText("Add a job you're aiming for")).toBeTruthy()
  expect(screen.getByRole('link', { name: /Add a job/ }).getAttribute('href')).toBe('#/targets')
})

it('never shows a count as a score', async () => {
  await open([target('a'), target('b'), target('c')])
  await screen.findByRole('list')
  expect(document.body.textContent).not.toMatch(/\d+\s*(%|of \d+|\/ ?\d+)/)
})
