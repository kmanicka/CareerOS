import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRepo } from '../../model/repo'
import { NO_PROFILE } from '../../domain/profile'
import { RESUME_RECORDS } from '../../test/fixtures/resumeFixtures'
import { PROFILE_URL, linkedInRuntime } from '../../test/fixtures/linkedinFixtures'
import { SAVE_FAILED } from '../../test/builders'
import { SNAP, T1, T2, setup, stubClipboard, write } from '../../test/screens/linkedinEdits'
import { ProfileScreen } from '../profile'
import { NEED_LINKEDIN, NEED_TARGET } from './copy'
import { snapshotFrom, type Snapshot } from './edits'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

beforeEach(() => {
  stubClipboard()
})

describe('the snapshot of the current LinkedIn text', () => {
  const profile = {
    vanity: 'x',
    url: PROFILE_URL,
    intro: { firstName: 'Jordan', lastName: 'Rivera', headline: ' Senior PM ', location: '' },
    about: 'About me',
    experience: [
      { title: 'senior product manager, monetization ', company: ' NORTHWIND LABS', description: 'Own pricing.' },
      { title: 'Product Manager, Growth', company: 'Northwind Labs', description: 'Raised conversion.' },
      { title: 'Product Manager, Growth', company: 'Northwind Labs', description: 'A second stint.' },
      { title: 'Astronaut', company: 'Nowhere Inc', description: 'Flew.' }
    ]
  } as never
  it('keeps the headline, About and each description, and matches positions by organisation and title, ignoring case and spaces', () => {
    const snap = snapshotFrom(profile, RESUME_RECORDS, 'src_li', '2026-11-10T00:00:00.000Z')
    expect(snap).toMatchObject({
      headline: 'Senior PM',
      about: 'About me',
      takenAt: '2026-11-10T00:00:00.000Z',
      sourceId: 'src_li'
    })
    expect(snap.positions.map((p) => [p.recordId, p.description])).toEqual([
      ['rec_pos_senior', 'Own pricing.'],
      ['rec_pos_growth', 'Raised conversion.'],
      [undefined, 'A second stint.'],
      [undefined, 'Flew.']
    ])
  })
  it('does not match a position record that is rejected', () => {
    const records = RESUME_RECORDS.map((r) =>
      r.id === 'rec_pos_senior' ? { ...r, prov: { ...r.prov, review: 'rejected' as const } } : r
    )
    expect(snapshotFrom(profile, records, 'src_li').positions[0].recordId).toBeUndefined()
  })
})

describe('a LinkedIn import saves the snapshot', () => {
  it('writes headline, About and position descriptions with the records they match, and the source', async () => {
    const rt = linkedInRuntime()
    const repo = createRepo(rt.store)
    render(<ProfileScreen repo={repo} rt={rt} pause={async () => {}} />)
    fireEvent.change(await screen.findByLabelText('Add a link'), { target: { value: PROFILE_URL } })
    fireEvent.click(screen.getByRole('button', { name: 'Read link' }))
    await screen.findByText(/Added 11 records from your LinkedIn profile/)
    const snap = (await repo.meta.get<Snapshot>('linkedin'))!
    const src = (await repo.sources.all())[0]
    const recs = await repo.records.all()
    expect(snap.sourceId).toBe(src.id)
    expect(snap.headline).toContain('Senior Product Manager, Monetization')
    expect(snap.about).toContain('eight years in B2B software')
    const senior = snap.positions.find((p) => p.title === 'Senior Product Manager, Monetization')!
    expect(senior.description).toContain('usage-based pricing for 4,100 accounts')
    expect(senior.organization).toBe('Northwind Labs')
    expect(recs.find((r) => r.id === senior.recordId)).toMatchObject({
      kind: 'position',
      title: 'Senior Product Manager, Monetization'
    })
    expect(snap.positions.every((p) => p.recordId && recs.some((r) => r.id === p.recordId))).toBe(true)
    expect(Date.parse(snap.takenAt)).not.toBeNaN()
  })
  it('shows the panel under a "LinkedIn" heading on the Profile screen, and the panel sees the new snapshot without a reload', async () => {
    const rt = linkedInRuntime()
    const repo = createRepo(rt.store)
    render(<ProfileScreen repo={repo} rt={rt} pause={async () => {}} />)
    const section = await screen.findByRole('region', { name: 'LinkedIn' })
    expect(within(section).getByRole('heading', { name: 'LinkedIn' })).toBeTruthy()
    expect(within(section).getByText(NEED_LINKEDIN)).toBeTruthy()
    fireEvent.change(await screen.findByLabelText('Add a link'), { target: { value: PROFILE_URL } })
    fireEvent.click(screen.getByRole('button', { name: 'Read link' }))
    await screen.findByText(/Added 11 records/)
    await waitFor(() =>
      expect(within(screen.getByRole('region', { name: 'LinkedIn' })).queryByText(NEED_LINKEDIN)).toBeNull()
    )
    expect(within(screen.getByRole('region', { name: 'LinkedIn' })).getByText(NEED_TARGET)).toBeTruthy()
  })
})

describe('with no LinkedIn text yet', () => {
  it('asks for an import or a paste, and makes no call', async () => {
    const { mount, prompts } = await setup({ snapshot: null })
    mount()
    expect(await screen.findByText(NEED_LINKEDIN)).toBeTruthy()
    expect(NEED_LINKEDIN).toBe('Import your LinkedIn profile first, or paste your current headline and About here.')
    expect(screen.queryByRole('button', { name: 'Write edits for my target jobs' })).toBeNull()
    expect(prompts).toEqual([])
  })
  it('saves a pasted headline and About as the snapshot, with no position descriptions', async () => {
    const { mount, repo } = await setup({ snapshot: null })
    mount()
    const save = await screen.findByRole('button', { name: 'Save your LinkedIn text' })
    expect((save as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Your current headline'), { target: { value: 'Product manager' } })
    fireEvent.change(screen.getByLabelText('Your current About'), { target: { value: 'I build products.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save your LinkedIn text' }))
    await screen.findByRole('button', { name: 'Write edits for my target jobs' })
    expect(await repo.meta.get('linkedin')).toMatchObject({
      headline: 'Product manager',
      about: 'I build products.',
      positions: []
    })
    expect(screen.queryByText(NEED_LINKEDIN)).toBeNull()
  })
  it('shows the save banner when the paste does not save', async () => {
    const { mount, repo } = await setup({ snapshot: null })
    repo.meta.put = async () => {
      throw new Error('disk full')
    }
    mount()
    fireEvent.change(await screen.findByLabelText('Your current headline'), { target: { value: 'Product manager' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save your LinkedIn text' }))
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy()
    expect(screen.getByText(NEED_LINKEDIN)).toBeTruthy()
  })
})

describe('the jobs Claude is given', () => {
  it('says to add a job first, and makes no call, when there are no jobs', async () => {
    const { mount, prompts } = await setup({ targets: [] })
    mount()
    expect(await screen.findByText("Add a job you're aiming for first.")).toBeTruthy()
    expect(NEED_TARGET).toBe("Add a job you're aiming for first.")
    expect(screen.queryByRole('button', { name: 'Write edits for my target jobs' })).toBeNull()
    expect(prompts).toEqual([])
  })
  it('sends every tier 1 job and no other', async () => {
    const { mount, prompts } = await setup({ targets: [T1, T2] })
    mount()
    await write()
    expect(prompts).toHaveLength(1)
    expect(prompts[0]).toContain('Senior Product Manager, Payments at Acme')
    expect(prompts[0]).not.toContain('Initech')
  })
  it('sends every job when none is tier 1', async () => {
    const { mount, prompts } = await setup({ targets: [{ ...T1, tier: 3 }, T2] })
    mount()
    await write()
    expect(prompts[0]).toContain('Acme')
    expect(prompts[0]).toContain('Initech')
  })
  it('sends only non-rejected records, and only positions the snapshot matches', async () => {
    const snapshot = { ...SNAP, positions: [{ ...SNAP.positions[0] }, { ...SNAP.positions[1], recordId: undefined }] }
    const { mount, prompts } = await setup({ snapshot })
    mount()
    await write()
    expect(prompts[0]).not.toContain('rec_rejected')
    expect(prompts[0]).not.toContain('Kubernetes')
    expect(prompts[0]).toContain('Led the move to usage-based pricing for 4,100 accounts.')
    expect(prompts[0]).not.toContain('Built dashboards for analysts.')
  })
  it('says the profile is empty, and makes no call, when no record is usable', async () => {
    const { mount, prompts } = await setup({ records: [] })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Write edits for my target jobs' }))
    expect(await screen.findByText(NO_PROFILE)).toBeTruthy()
    expect(prompts).toEqual([])
  })
})
