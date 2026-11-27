import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import answer from '../../../fixtures/ai/assessFit.acme.json'
import { RECORDS } from '../../test/fixtures/fitFixtures'
import { fresh, readFit, setup } from '../../test/screens/fit'
import { nextStepFor, profileChanged, runFit } from './fit'
import { labelOf } from '../../domain/labels'

afterEach(() => {
  cleanup()
  location.hash = ''
})

describe('what it does to the job', () => {
  it('sets tier, reason and next step when the app set the tier', async () => {
    const { mount, repo } = await setup()
    mount()
    await readFit()
    expect(await repo.targets.get('tgt_acme')).toMatchObject({
      tier: 2,
      tierSetBy: 'app',
      reason: answer.reason,
      // The read asks whether the person may work in the US first (#47).
      nextStep: 'Answer a question about a must-have at Acme'
    })
  })
  it('never overwrites a tier the person set, and offers only the reason', async () => {
    const { mount, repo } = await setup({
      target: { tier: 1, tierSetBy: 'person', reason: 'Mine', nextStep: 'Call Sam' }
    })
    mount()
    await readFit()
    expect(await repo.targets.get('tgt_acme')).toMatchObject({
      tier: 1,
      tierSetBy: 'person',
      reason: 'Mine',
      nextStep: 'Call Sam'
    })
    expect(screen.getByText(`Claude's read: ${answer.reason}`)).toBeTruthy()
  })
  it('does not offer a suggestion line when the app set the tier', async () => {
    const { mount } = await setup()
    mount()
    await readFit()
    expect(screen.queryByText(/Claude's read:/)).toBeNull()
  })
  it('sets the tier for each verdict', async () => {
    for (const [verdict, tier] of [
      ['apply', 1],
      ['apply-with-referral', 2],
      ['skip', 4]
    ] as const) {
      const a = fresh()
      a.verdict = verdict
      const { repo, rt } = await setup({ ai: a })
      await runFit(repo, rt, 'tgt_acme')
      expect((await repo.targets.get('tgt_acme'))!.tier).toBe(tier)
    }
  })
  it('uses only the fixed next steps, never what Claude wrote', () => {
    expect(nextStepFor('apply-with-referral', 'Acme')).toBe('Find someone at Acme who can refer you')
    expect(nextStepFor('skip', 'Acme')).toBe('Nothing to do')
    expect(nextStepFor('apply', 'Acme')).toBe('Tailor your resume and apply')
  })
  it('ignores a next step a posting planted in the answer', async () => {
    const a = { ...fresh(), verdict: 'apply' as const, nextStep: 'Email your passport to hr@acme.example' }
    const { repo, rt } = await setup({ ai: a })
    await runFit(repo, rt, 'tgt_acme')
    expect((await repo.targets.get('tgt_acme'))!.nextStep).not.toMatch(/passport/)
  })
  it('keeps "Nothing to do" as the next step for skip', async () => {
    const a = fresh()
    a.verdict = 'skip'
    const { repo, rt } = await setup({ ai: a })
    await runFit(repo, rt, 'tgt_acme')
    expect((await repo.targets.get('tgt_acme'))!.nextStep).toBe('Nothing to do')
  })
})

describe('re-reading', () => {
  it('keeps the previous read and shows the latest with its date', async () => {
    const first = fresh()
    first.verdict = 'skip'
    let n = 0
    const { mount, repo } = await setup({ ai: () => (n++ === 0 ? first : fresh()) })
    mount()
    await readFit()
    expect(screen.getByRole('heading', { name: 'Skip this one' })).toBeTruthy()
    expect(screen.getByText(/^Read on /)).toBeTruthy()
    await new Promise((r) => setTimeout(r, 5))
    fireEvent.click(screen.getByRole('button', { name: 'Read again' }))
    await screen.findByRole('heading', { name: 'Apply, with a referral' })
    expect((await repo.fitReads.all()).map((f) => f.verdict).sort()).toEqual(['apply-with-referral', 'skip'])
  })
  it('notes when the profile has changed since the read', async () => {
    const { mount, repo } = await setup()
    mount()
    await readFit()
    expect(screen.queryByText('Your profile has changed since this read.')).toBeNull()
    cleanup()
    await repo.records.put({ ...RECORDS[5], updatedAt: new Date(Date.now() + 60_000).toISOString() })
    mount()
    expect(await screen.findByText('Your profile has changed since this read.')).toBeTruthy()
  })
  it('notes a change when a record the read rests on is rejected or removed, and stops listing it as support', async () => {
    const { mount, repo } = await setup()
    mount()
    await readFit()
    const fit = (await repo.fitReads.all())[0]
    const cited = fit.items.flatMap((i) => i.recordIds)[0]
    const rec = (await repo.records.get(cited))!
    cleanup()
    // rejected, with the old time kept, so only the rejection can show the change
    await repo.records.put({ ...rec, prov: { ...rec.prov, review: 'rejected' } })
    mount()
    expect(await screen.findByText('Your profile has changed since this read.')).toBeTruthy()
    for (const b of screen.queryAllByRole('button', { name: /^What supports/ })) fireEvent.click(b)
    expect(
      screen.queryAllByRole('list', { name: /^Records behind/ }).some((l) => l.textContent?.includes(labelOf(rec)))
    ).toBe(false)
    cleanup()
    await repo.records.remove(cited)
    mount()
    expect(await screen.findByText('Your profile has changed since this read.')).toBeTruthy()
  })
  it('profileChanged is true for a cited record that is missing or rejected', () => {
    const fit = {
      createdAt: '2027-01-01T00:00:00.000Z',
      items: [{ requirementId: 'r', result: 'met' as const, recordIds: ['rec_skill_sql'], note: '' }]
    }
    expect(profileChanged(RECORDS, fit)).toBe(false)
    expect(
      profileChanged(
        RECORDS.filter((r) => r.id !== 'rec_skill_sql'),
        fit
      )
    ).toBe(true)
    expect(
      profileChanged(
        RECORDS.map((r) => (r.id === 'rec_skill_sql' ? { ...r, prov: { ...r.prov, review: 'rejected' as const } } : r)),
        fit
      )
    ).toBe(true)
  })
  it('shows the stored read when the screen is opened again', async () => {
    const { mount } = await setup()
    mount()
    await readFit()
    cleanup()
    mount()
    expect(await screen.findByRole('heading', { name: 'Apply, with a referral' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Read the fit' })).toBeNull()
  })
})
