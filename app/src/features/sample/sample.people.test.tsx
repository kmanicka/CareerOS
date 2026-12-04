// The us-tech design (#508): see someone like me. Three made-up people in tech, each reaching a fit read, and nothing
// is sent to Claude.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { jobVerdict } from '../../domain/dealBreakers'
import { buildOthers } from './sample'
import { SAMPLE_PEOPLE } from './samplePeople'
import { SampleScreen } from './index'

afterEach(cleanup)

const rows = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((li) => li.textContent)

describe('see someone like me', () => {
  it('starts on Jordan Lee, the laid-off backend engineer, with the three people in the picker', () => {
    render(<SampleScreen />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'A sample: Jordan Lee, a backend engineer, made up' })
    ).toBeTruthy()
    const picker = screen.getByRole('group', { name: 'See someone like me' })
    expect(
      within(picker)
        .getAllByRole('button')
        .map((b) => [b.textContent, b.getAttribute('aria-pressed')])
    ).toEqual([
      ['A laid-off backend engineer', 'true'],
      ['A product manager', 'false'],
      ['A new grad on OPT', 'false']
    ])
    expect(
      screen.getByText(
        'This is a sample. Jordan Lee and this job are made up. Nothing here was sent to Claude, and nothing is saved.'
      )
    ).toBeTruthy()
    expect(
      screen.getByText(
        'Jordan was a senior backend engineer at a large tech company for eight years, and was laid off in October.'
      )
    ).toBeTruthy()
  })

  it('reads the Stripe job as worth applying to with a referral, with what it asks for', () => {
    render(<SampleScreen />)
    const job = screen.getByRole('region', { name: 'Staff Backend Engineer, Payments at Stripe' })
    expect(within(job).getByText('Seattle, or remote in the US')).toBeTruthy()
    expect(within(job).getByText('Apply, with a referral')).toBeTruthy()
    expect(within(job).getByText(/Jordan Lee has run payment systems at this scale/)).toBeTruthy()
    expect(rows(within(job).getByRole('list', { name: 'What the job asks for' }))).toEqual([
      'Designed and ran high-volume payment or ledger servicesLed the ledger service rewrite, 40,000 requests a secondYou have this',
      '5 or more years at staff level or aboveStaff engineer since 2024Partly',
      'Go or Java in productionGo, 6 yearsYou have this'
    ])
    // No deal-breakers: the job is remote in the US and asks nothing about work authorisation.
    expect(within(job).queryByRole('list', { name: 'Deal-breakers' })).toBeNull()
  })

  it('leads the new grad on OPT with deal-breakers and sponsorship, then the verdict', () => {
    render(<SampleScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'A new grad on OPT' }))
    expect(
      screen.getByRole('heading', { level: 1, name: 'A sample: Wei Chen, a new grad on OPT, made up' })
    ).toBeTruthy()
    const job = screen.getByRole('region', { name: 'Data Engineer I at Datadog' })
    expect(within(job).getByText('New York, hybrid')).toBeTruthy()
    expect(within(job).getByRole('heading', { level: 3, name: 'Deal-breakers first' })).toBeTruthy()
    expect(rows(within(job).getByRole('list', { name: 'Deal-breakers' }))).toEqual([
      'Work authorisationOn OPT now, with the STEM extension to comeMet',
      'Sponsorship“We sponsor visas for this role.”Sponsors',
      'Location and office daysNew York, 3 days a weekMet'
    ])
    expect(within(job).getByText('Apply')).toBeTruthy()
    // The must-haves asked above are not asked again under what the job asks for.
    const asks = rows(within(job).getByRole('list', { name: 'What the job asks for' }))
    expect(asks).toHaveLength(3)
    expect(asks.some((r) => r?.includes('Authorized to work'))).toBe(false)
  })

  it('shows the product manager with a tailored resume and a job to skip', () => {
    render(<SampleScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'A product manager' }))
    expect(
      screen.getByRole('heading', { level: 1, name: 'A sample: Maya Patel, a product manager, made up' })
    ).toBeTruthy()
    expect(
      screen.getByText(
        'This is a sample. Maya Patel and both jobs are made up. Nothing here was sent to Claude, and nothing is saved.'
      )
    ).toBeTruthy()
    const harbor = screen.getByRole('region', { name: 'Senior Product Manager, Billing at Harbor Pay' })
    expect(within(harbor).getByRole('region', { name: 'Tailored resume' })).toBeTruthy()
    const globex = screen.getByRole('region', { name: 'Group Product Manager, Logistics Platform at Globex' })
    expect(within(globex).getByText('Skip this one')).toBeTruthy()
  })
})

describe('the people behind it', () => {
  const others = buildOthers()

  it('reads every example through the same checks as a real answer, with no call to Claude', () => {
    expect(others.map((o) => o.id)).toEqual(['eng', 'opt'])
    for (const o of others) expect(o.jobs[0].fit.items.length).toBeGreaterThan(0)
  })

  it('keeps every note and reason as written: the check finds nothing to change', () => {
    for (const p of SAMPLE_PEOPLE) {
      const raw = p.fit as { reason: string; verdict: string; items: { requirementId: string; note: string }[] }
      const fit = others.find((o) => o.id === p.id)!.jobs[0].fit
      expect(fit.reason).toBe(raw.reason)
      expect(fit.verdict).toBe(raw.verdict)
      for (const it of raw.items.filter((i) => i.note))
        expect(fit.items.find((i) => i.requirementId === it.requirementId)?.note).toBe(it.note)
    }
  })

  it('settles the OPT deal-breakers by code, from the posting and what Wei said', () => {
    const opt = others.find((o) => o.id === 'opt')!.jobs[0]
    expect(opt.verdict.dealBreakers.map((d) => [d.check, d.state])).toEqual([
      ['work', 'met'],
      ['sponsor', 'met'],
      ['place', 'met']
    ])
    expect(opt.verdict.verdict).toBe('apply')
    // A posting that won't sponsor turns the same answers into a Skip the employer caused.
    const p = SAMPLE_PEOPLE.find((x) => x.id === 'opt')!
    const noSponsor = {
      ...p.target,
      requirements: p.target.requirements.map((r) =>
        r.id === 'so_req_auth' ? { ...r, quote: 'We do not sponsor visas for this role.' } : r
      )
    }
    const v = jobVerdict(noSponsor, opt.fit, p.records, p.answers ?? [], null, new Date('2026-11-01'))
    expect(v.verdict).toBe('skip')
    expect(v.failed?.check).toBe('work')
  })
})
