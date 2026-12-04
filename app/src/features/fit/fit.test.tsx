import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import answer from '../../../fixtures/ai/assessFit.acme.json'
import type { FitAnswer } from '../../ai/tasks/assessFit'
import type { Requirement } from '../../model/types'
import { App } from '../../App'
import { TargetsScreen } from '../targets'
import { aSource } from '../../test/builders'
import { fresh, readFit, setup } from '../../test/screens/fit'
import { TARGET } from '../../test/fixtures/fitFixtures'
import { NOT_FOUND } from '../../domain/profile'
import { SKIP_LINE } from '../messages'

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
    // Work authorization is the person's to say: their answer, not a record, meets it.
    expect(within(screen.getByRole('region', { name: 'Must have' })).getByText('You have this')).toBeTruthy()
    expect(
      within(screen.getByRole('region', { name: 'Must have' })).getByText('You said you can meet this.')
    ).toBeTruthy()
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
    fireEvent.click(screen.getByRole('button', { name: 'What supports this: 5 or more years in product management' }))
    const list = screen.getByRole('list', { name: 'Facts behind 5 or more years in product management' })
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
    expect(core.queryByRole('button', { name: /What supports this: Experience shipping/ })).toBeNull()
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
    // Both the table row and the card link there.
    const links = await screen.findAllByRole('link', { name: 'Acme · Senior Product Manager, Payments' })
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['#/targets/tgt_acme', '#/targets/tgt_acme'])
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
  it('asks the deal-breakers first, keeps the answer for other jobs, and a No is a Skip without asking Claude', async () => {
    let calls = 0
    const { mount, repo } = await setup({ ai: () => (calls++, fresh()), answered: false })
    mount()
    // Before any verdict, the deal-breakers: work authorisation is asked first, and the fit can't be read yet.
    const first = within(await screen.findByRole('region', { name: 'Deal-breakers, checked first' }))
    // Work authorisation is Yes or No (#430); "with adjustments" is only for place and the like, and with sponsorship
    // is its own question now.
    expect(first.queryByRole('button', { name: /^Yes, with adjustments: Are you/ })).toBeNull()
    expect(first.queryByRole('button', { name: /^With sponsorship: / })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Read the fit' })).toBeNull()
    fireEvent.click(first.getByRole('button', { name: /^No: / }))
    await screen.findByRole('heading', { name: 'Skip this one' })
    expect(screen.getByText(SKIP_LINE)).toBeTruthy()
    expect((await repo.answers()).map((a) => [a.kind, a.answer])).toEqual([['work-authorization', 'no']])
    await waitFor(async () => expect((await repo.targets.get('tgt_acme'))!.tier).toBe(4))
    expect(calls).toBe(0)
    // Changing the answer asks again; then the place and office days; then the fit can be read.
    fireEvent.click(screen.getByRole('button', { name: /^Change your answer: Are you authorized/ }))
    const dbs = () => within(screen.getByRole('region', { name: 'Deal-breakers, checked first' }))
    fireEvent.click(await dbs().findByRole('button', { name: /^Yes: Are you authorized/ }))
    fireEvent.click(await dbs().findByRole('button', { name: /^Yes: Acme lists this/ }))
    await readFit()
    expect(screen.getByRole('heading', { name: 'Apply, with a referral' })).toBeTruthy()
    expect(calls).toBe(1)
    await waitFor(async () =>
      expect((await repo.targets.get('tgt_acme'))!.nextStep).toBe('Find someone at Acme who can refer you')
    )
  })
})

describe('a notice must-have (#505)', () => {
  it('is asked Yes or No, as is usual in the US, never the notice period', async () => {
    const notice: Requirement = {
      id: 'req_notice',
      text: 'Able to join within 30 days',
      tier: 'gate',
      quote: 'Able to join within 30 days'
    }
    const ai = fresh()
    ai.items.push({ requirementId: 'req_notice', result: 'new', recordIds: [], note: 'Not shown.' })
    const { mount } = await setup({
      ai,
      target: { requirements: [...TARGET.requirements, notice] }
    })
    mount()
    await readFit()
    expect(await screen.findByRole('button', { name: 'Yes: Able to join within 30 days' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: /^How soon could you start/ })).toBeNull()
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
