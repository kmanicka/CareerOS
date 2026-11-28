import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import answer from '../../../fixtures/ai/assessFit.acme.json'
import type { FitAnswer } from '../../ai/tasks/assessFit'
import type { Requirement } from '../../model/types'
import { App } from '../../App'
import { TargetsScreen } from '../targets'
import { aSource } from '../../test/builders'
import { fresh, readFit, setup } from '../../test/screens/fit'
import { NOT_FOUND } from '../../domain/profile'

afterEach(() => {
  cleanup()
  location.hash = ''
})

describe('reading the fit', () => {
  it('shows the verdict in words with the one-sentence reason', async () => {
    const { mount } = await setup()
    mount()
    await readFit()
    expect(screen.getByRole('heading', { name: 'Apply, with a referral' })).toBeTruthy()
    expect(screen.getByText(answer.reason)).toBeTruthy()
  })
  it.each([
    ['apply', 'Apply'],
    ['apply-with-referral', 'Apply, with a referral'],
    ['skip', 'Skip this one']
  ] as const)('says %s as "%s"', async (verdict, words) => {
    const a = fresh()
    a.verdict = verdict
    const { mount } = await setup({ ai: a })
    mount()
    await readFit()
    expect(screen.getByRole('heading', { name: words })).toBeTruthy()
  })

  it('shows each requirement under its heading with its result label, and standard wording collapsed', async () => {
    const { mount } = await setup()
    mount()
    await readFit()
    // Work authorization is the person's to answer, so the read asks instead of judging it.
    expect(within(screen.getByRole('region', { name: 'Must have' })).getByText('New to you')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Must have' })).getByText('Can you meet this?')).toBeTruthy()
    const core = within(screen.getByRole('region', { name: 'Core' }))
    expect(core.getByText('You have this')).toBeTruthy()
    expect(core.getByText('Transferable')).toBeTruthy()
    expect(
      within(screen.getByRole('region', { name: 'Also listed' })).getByText('Comfort with SQL and dashboards')
    ).toBeTruthy()
    // Standard wording is not counted or judged on screen until opened, and then it has no result.
    expect(screen.queryByText('Excellent communication skills')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Standard wording' }))
    expect(screen.getByText('Excellent communication skills')).toBeTruthy()
  })

  it('opens the records behind a requirement on click', async () => {
    const { mount } = await setup()
    mount()
    await readFit()
    expect(screen.queryByText(/Statement|Senior Product Manager, Monetization at Northwind Labs/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'What supports 5 or more years in product management' }))
    const list = screen.getByRole('list', { name: 'Records behind 5 or more years in product management' })
    expect(within(list).getByText(/Position: Senior Product Manager, Monetization at Northwind Labs/)).toBeTruthy()
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
  })

  it('shows a "New to you" item as plainly as the rest, with no records to open', async () => {
    const a = fresh()
    a.items[2] = {
      requirementId: 'req_payments',
      result: 'new',
      recordIds: [],
      note: 'Nothing in your profile shows payments software.'
    }
    const { mount } = await setup({ ai: a })
    mount()
    await readFit()
    const core = within(screen.getByRole('region', { name: 'Core' }))
    expect(core.getByText('New to you')).toBeTruthy()
    expect(core.getByText('Nothing in your profile shows payments software.')).toBeTruthy()
    expect(core.queryByRole('button', { name: /What supports Experience shipping/ })).toBeNull()
  })

  it('lists at most three gaps under "Work on these", core first, never a must-have', async () => {
    const reqs: Requirement[] = [
      { id: 'l1', text: 'Listed one', tier: 'listed', quote: 'q' },
      { id: 'c1', text: 'Core one', tier: 'core', quote: 'q' },
      { id: 'c2', text: 'Core two', tier: 'core', quote: 'q' },
      { id: 'g1', text: 'Must one', tier: 'gate', quote: 'q' },
      { id: 'c3', text: 'Core three', tier: 'core', quote: 'q' }
    ]
    const a: FitAnswer = {
      items: reqs.map((r) => ({
        requirementId: r.id,
        result: r.id === 'g1' ? 'partly' : 'new',
        recordIds: r.id === 'g1' ? ['rec_person'] : [],
        note: ''
      })),
      gaps: ['l1', 'c1', 'c2', 'c3'],
      verdict: 'apply-with-referral',
      reason: 'Some of it fits.'
    }
    const { mount } = await setup({ ai: a, target: { requirements: reqs } })
    mount()
    await readFit()
    const gaps = within(screen.getByRole('region', { name: 'Work on these' }))
    expect(gaps.getAllByRole('listitem').map((li) => li.textContent?.replace(/(Partly|New to you)$/, ''))).toEqual([
      'Core one ',
      'Core two ',
      'Core three '
    ])
  })

  it('shows no percentage, score or count out of a total anywhere', async () => {
    const a = fresh()
    a.reason = 'You are a 92% match, a high score.'
    a.items[1].note = 'You meet 3 of 5 years, a 60% match.'
    const { mount } = await setup({ ai: a })
    mount()
    await readFit()
    expect(screen.queryByText(/%|score/i)).toBeNull()
    expect(screen.queryByText(/\d+ of \d+/)).toBeNull()
    expect(document.body.textContent).not.toMatch(/%|\bscor|match rate|\bATS\b|\d+ of \d+/i)
    expect(screen.getByText('This looks worth applying to if someone there can refer you.')).toBeTruthy()
  })
})

describe('what Claude is sent', () => {
  it('never sends a rejected record, and sends unreviewed ones', async () => {
    const { mount, prompts } = await setup()
    mount()
    await readFit()
    expect(prompts).toHaveLength(1)
    expect(prompts[0]).not.toContain('Kubernetes')
    expect(prompts[0]).toContain('rec_pos_senior')
  })
  it('sends what the person wants when they said', async () => {
    const { mount, prompts } = await setup({
      direction: { wants: 'Payments work', limits: 'No relocation', skipped: false }
    })
    mount()
    await readFit()
    expect(prompts[0]).toContain('Limits: No relocation')
  })
})

describe('getting there', () => {
  it('links a job row to its screen', async () => {
    const { repo, rt } = await setup()
    render(<TargetsScreen repo={repo} rt={rt} />)
    // The row's title is the link; its chevron opens the inline editor.
    expect(
      (await screen.findByRole('link', { name: 'Acme · Senior Product Manager, Payments' })).getAttribute('href')
    ).toBe('#/targets/tgt_acme')
    expect(
      screen.getByRole('button', { name: 'Edit Acme · Senior Product Manager, Payments' }).getAttribute('aria-expanded')
    ).toBe('false')
  })
  it('opens at #/targets/<id> from the app, and its back link goes to the list', async () => {
    location.hash = '#/targets/tgt_unknown'
    const { repo, rt } = await setup()
    await repo.sources.put(aSource({ id: 'src_any', kind: 'typed', name: 'Typed by you', text: 'x' })) // not a first run
    render(<App boot={() => Promise.resolve(rt)} />)
    expect(await screen.findByText(NOT_FOUND)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to jobs' }).getAttribute('href')).toBe('#/targets')
  })
})

describe('asking about a must-have (#47)', () => {
  it('answers in place, keeps the answer for other jobs, and changes the verdict without asking Claude again', async () => {
    let calls = 0
    const { mount, repo } = await setup({ ai: () => (calls++, fresh()) })
    mount()
    await readFit()
    const must = within(screen.getByRole('region', { name: 'Must have' }))
    expect(must.getByRole('button', { name: /^With sponsorship: / })).toBeTruthy()
    fireEvent.click(must.getByRole('button', { name: /^No: / }))
    await screen.findByRole('heading', { name: 'Skip this one' })
    expect((await repo.answers()).map((a) => [a.kind, a.answer])).toEqual([['work-authorization', 'no']])
    expect((await repo.targets.get('tgt_acme'))!.tier).toBe(4)
    expect(calls).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: /^Change your answer: / }))
    await screen.findByRole('heading', { name: 'Apply, with a referral' })
    expect(await repo.answers()).toEqual([])
    fireEvent.click(within(screen.getByRole('region', { name: 'Must have' })).getByRole('button', { name: /^Yes: / }))
    await waitFor(async () =>
      expect((await repo.targets.get('tgt_acme'))!.nextStep).toBe('Find someone at Acme who can refer you')
    )
    expect(screen.getByText('You said you can meet this.')).toBeTruthy()
  })
})

describe('your words from the fit read (#54)', () => {
  it('links a transferable requirement to "Describe this in your own words" on the fact behind it', async () => {
    const { mount } = await setup()
    mount()
    await readFit()
    const link = screen.getByRole('link', { name: /^Describe this in your own words, for: / })
    expect(link.getAttribute('href')).toMatch(/^#\/profile\?bridge=rec_ach_pricing&for=/)
  })
})
