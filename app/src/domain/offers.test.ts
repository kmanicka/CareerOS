import { describe, expect, it } from 'vitest'
import type { Offer } from '../model/types'
import { compareOffers, offerProblem, ownFigures, parseAmount } from './offers'

const AT = '2026-11-30T00:00:00.000Z'
const offer = (id: string, items: Offer['items']): Offer => ({
  id,
  company: id,
  role: 'PM',
  items,
  createdAt: AT,
  updatedAt: AT
})

describe('compareOffers (#358): plain sums of the person’s own figures', () => {
  it('sums base for a year, a yearly bonus and sign-on per currency; a monthly figure counts twelve times', () => {
    const c = compareOffers([
      offer('acme', [
        { kind: 'base', amount: 180000, currency: 'USD', period: 'year' },
        { kind: 'bonus', amount: 18000, currency: 'USD', period: 'year' },
        { kind: 'sign-on', amount: 10000, currency: 'USD', period: 'once' }
      ]),
      offer('globex', [{ kind: 'base', amount: 15000, currency: 'USD', period: 'month' }])
    ])
    expect(c.columns.map((x) => x.firstYear)).toEqual([{ USD: 208000 }, { USD: 180000 }])
    // The sign-on is one-off, shown apart so year one isn't read as every year.
    expect(c.columns[0].oneOff).toEqual({ USD: 10000 })
    expect(c.mixedCurrencies).toBe(false)
  })

  it('never converts currencies, never sums an hourly figure, and never values equity', () => {
    const c = compareOffers([
      offer('london', [
        { kind: 'base', amount: 95000, currency: 'GBP', period: 'year' },
        { kind: 'bonus', amount: 500, currency: 'USD', period: 'once' }
      ]),
      offer('contract', [{ kind: 'base', amount: 85, currency: 'USD', period: 'hour' }]),
      offer('startup', [
        { kind: 'base', amount: 150000, currency: 'USD', period: 'year' },
        { kind: 'equity', amount: 4000, period: 'once', vesting: '4 years, monthly', cliff: '1 year' }
      ])
    ])
    expect(c.columns[0].firstYear).toEqual({ GBP: 95000, USD: 500 })
    expect(c.mixedCurrencies).toBe(true)
    expect(c.columns[1]).toMatchObject({ firstYear: {}, hourly: true })
    expect(c.columns[2].firstYear).toEqual({ USD: 150000 })
    expect(c.columns[2].equity).toEqual([
      { kind: 'equity', amount: 4000, period: 'once', vesting: '4 years, monthly', cliff: '1 year' }
    ])
  })

  it('lists the person’s figures and code’s sums, the only pay figures a coach may repeat', () => {
    const f = ownFigures([
      offer('acme', [
        { kind: 'base', amount: 180000, currency: 'USD', period: 'year' },
        { kind: 'bonus', amount: 18000, currency: 'USD', period: 'year' }
      ])
    ])
    expect(f.slice(0, 4)).toEqual(['acme PM', 'USD 180000', 'USD 18000', 'USD 198000'])
    // The yearly sums are code's too: the same 198,000 each year, 792,000 over four.
    expect(f).toContain('USD 792000')
  })

  it('refuses an offer with no company, a bad amount, a currency that isn’t a code, or an unnamed other item', () => {
    const base = { kind: 'base' as const, amount: 1, currency: 'USD', period: 'year' as const }
    expect(offerProblem({ company: ' ', items: [base] })).toBe('company')
    expect(offerProblem({ company: 'A', items: [{ ...base, amount: NaN }] })).toBe('amount')
    expect(offerProblem({ company: 'A', items: [{ ...base, currency: 'dollars' }] })).toBe('currency')
    expect(offerProblem({ company: 'A', items: [{ ...base, kind: 'other' }] })).toBe('label')
    expect(offerProblem({ company: 'A', items: [base] })).toBeNull()
    expect(parseAmount('180,000')).toBe(180000)
    expect(parseAmount('lots')).toBeNaN()
  })
})

describe('executive offers (#476): target bonus, strike price, share class and terms as typed', () => {
  const exec = offer('exec', [
    { kind: 'base', amount: 400000, currency: 'USD', period: 'year' },
    { kind: 'target-bonus', amount: 200000, currency: 'USD', period: 'year', includes: '50% of base' },
    { kind: 'sign-on', amount: 50000, currency: 'USD', period: 'once' },
    { kind: 'equity', amount: 100000, period: 'once', strike: 'USD 12.40', shareClass: 'Class B common' }
  ])
  const terms = {
    ...exec,
    severance: '12 months base',
    changeOfControl: 'double trigger, 18 months',
    retention: 'USD 75,000 after 2 years'
  }

  it('keeps a target bonus out of first-year cash, and the sign-on apart as one-off', () => {
    const [col] = compareOffers([terms]).columns
    expect(col.firstYear).toEqual({ USD: 450000 })
    expect(col.oneOff).toEqual({ USD: 50000 })
    expect(col.targetBonus).toBe(true)
  })

  it('lets a coach repeat the target bonus, the strike price and the terms as typed, and never sums the terms', () => {
    const f = ownFigures([terms])
    expect(f).toEqual(
      expect.arrayContaining([
        'USD 200000',
        'USD 12.40',
        'Class B common',
        '12 months base',
        'double trigger, 18 months',
        'USD 75,000 after 2 years'
      ])
    )
    // The target bonus is in the year's sum at target (#509), 650,000; the retention term and the equity never are.
    expect(f).toContain('USD 650000')
    expect(f).not.toContain('USD 725000')
    expect(f).not.toContain('USD 750000')
  })

  it('refuses words too long to keep', () => {
    expect(offerProblem({ company: 'A', items: exec.items, severance: 'x'.repeat(401) })).toBe('long')
    const [, , , equity] = exec.items
    expect(offerProblem({ company: 'A', items: [{ ...equity, shareClass: 'x'.repeat(81) }] })).toBe('long')
    expect(offerProblem(terms)).toBeNull()
  })
})

describe('total compensation (#509): level, a bonus as a percent of base, RSUs on a schedule, sign-on once', () => {
  // The board's two offers (docs/design/2.5/us-tech.html, section 3).
  const stripe: Offer = {
    ...offer('Stripe', [
      { kind: 'base', amount: 235000, currency: 'USD', period: 'year' },
      { kind: 'target-bonus', amount: 23500, percent: 10, currency: 'USD', period: 'year' },
      {
        kind: 'rsu',
        amount: 520000,
        currency: 'USD',
        period: 'once',
        schedule: 'even',
        every: 'quarter',
        cliff: '1 year'
      },
      { kind: 'sign-on', amount: 40000, currency: 'USD', period: 'once', payback: 'In full within 12 months' }
    ]),
    level: 'L4',
    refreshers: 'Yearly, based on performance'
  }
  const datadog: Offer = {
    ...offer('Datadog', [
      { kind: 'base', amount: 215000, currency: 'USD', period: 'year' },
      { kind: 'rsu', amount: 600000, currency: 'USD', period: 'once', schedule: '5-15-40-40', every: 'half-year' },
      { kind: 'sign-on', amount: 75000, currency: 'USD', period: 'once' }
    ]),
    level: 'Senior II'
  }

  it('sums each year at target: base, the target bonus, the year’s vest at the grant’s value, and sign-on in year 1', () => {
    const [s, d] = compareOffers([stripe, datadog]).columns
    expect(s.targetPay).toEqual({ USD: 23500 })
    expect(s.rsuByYear).toEqual([{ USD: 130000 }, { USD: 130000 }, { USD: 130000 }, { USD: 130000 }])
    expect(s.years.map((y) => y.USD)).toEqual([428500, 388500, 388500, 388500])
    expect(s.fourYears).toEqual({ USD: 1594000 })
    expect(d.years.map((y) => y.USD)).toEqual([320000, 305000, 455000, 455000])
    expect(d.fourYears).toEqual({ USD: 1535000 })
    // Cash you're promised in year 1 is base and sign-on, as before: no target bonus, no RSUs.
    expect(s.firstYear).toEqual({ USD: 275000 })
    expect(d.firstYear).toEqual({ USD: 290000 })
  })

  it('works a percent of base out from the base pay each time, and gives no dollars without a base', () => {
    const raised = { ...stripe, items: stripe.items.map((i) => (i.kind === 'base' ? { ...i, amount: 250000 } : i)) }
    expect(compareOffers([raised]).columns[0].targetPay).toEqual({ USD: 25000 })
    const noBase = offer('x', [{ kind: 'target-bonus', amount: 0, percent: 10, currency: 'USD', period: 'year' }])
    expect(compareOffers([noBase]).columns[0].targetPay).toEqual({})
  })

  it('never splits a schedule in words, and never sums refreshers', () => {
    const words = offer('w', [
      { kind: 'base', amount: 100000, currency: 'USD', period: 'year' },
      { kind: 'rsu', amount: 400000, currency: 'USD', period: 'once', schedule: 'words', vesting: 'Front-loaded' }
    ])
    const [col] = compareOffers([{ ...words, refreshers: 'USD 50,000 a year' }]).columns
    expect(col.rsuInWords).toBe(true)
    expect(col.years.map((y) => y.USD)).toEqual([100000, 100000, 100000, 100000])
    expect(col.fourYears).toEqual({ USD: 400000 })
  })

  it('lets a coach repeat the level, the percent, the dollars it comes to, each vest and each sum; nothing else', () => {
    const f = ownFigures([stripe, datadog])
    expect(f).toEqual(
      expect.arrayContaining([
        'L4',
        'Senior II',
        '10%',
        'USD 23500',
        'USD 130000',
        'USD 428500',
        'USD 1594000',
        'USD 1535000',
        'In full within 12 months',
        'Yearly, based on performance'
      ])
    )
    expect(f.join(' ')).not.toMatch(/3,?000,?000/)
  })

  it('refuses an RSU grant with no schedule, or a schedule in words with no words, and words too long', () => {
    const [, , rsu, signOn] = stripe.items
    expect(offerProblem({ company: 'A', items: [{ ...rsu, schedule: undefined }] })).toBe('vesting')
    expect(offerProblem({ company: 'A', items: [{ ...rsu, schedule: 'words' }] })).toBe('vesting')
    expect(offerProblem({ company: 'A', items: [{ ...rsu, schedule: 'words', vesting: 'Front-loaded' }] })).toBeNull()
    expect(offerProblem({ company: 'A', items: [rsu], level: 'x'.repeat(41) })).toBe('long')
    expect(offerProblem({ company: 'A', items: [rsu], refreshers: 'x'.repeat(201) })).toBe('long')
    expect(offerProblem({ company: 'A', items: [{ ...signOn, payback: 'x'.repeat(201) }] })).toBe('long')
    expect(offerProblem({ company: 'A', items: [{ ...stripe.items[1], percent: NaN }] })).toBe('amount')
    expect(offerProblem(stripe)).toBeNull()
  })
})
