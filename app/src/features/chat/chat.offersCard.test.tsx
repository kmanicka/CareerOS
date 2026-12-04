// The Offer comparison card and form for an executive offer (#476): target bonus, strike price, share class and the
// terms, each as the person typed it, with labelled inputs; a term is a row for every offer once any offer has it.
// Total compensation (#509): level, a bonus as a percent of base, an RSU grant on a schedule, sign-on apart.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Offer } from '../../model/types'
import { AT } from '../../test/builders'
import type { MessageActions } from './actions'
import {
  AMOUNT_NOT_NUMBER,
  NOT_GIVEN,
  OFFERS_AT_TARGET,
  OFFERS_LEVELS,
  OFFERS_REFRESHERS,
  OFFERS_RSU,
  OFFERS_TERMS
} from './copy'
import { OfferFormCard, OffersCard } from './OfferCards'

afterEach(cleanup)

const EXEC: Offer = {
  id: 'offer_exec',
  company: 'Initech',
  role: 'CFO',
  items: [
    { kind: 'base', amount: 400000, currency: 'USD', period: 'year' },
    { kind: 'target-bonus', amount: 200000, currency: 'USD', period: 'year' },
    { kind: 'equity', amount: 100000, period: 'once', strike: 'USD 12.40', shareClass: 'Class B common' }
  ],
  severance: '12 months base',
  createdAt: AT,
  updatedAt: AT
}
const PLAIN: Offer = {
  id: 'offer_plain',
  company: 'Acme',
  role: 'VP Finance',
  items: [{ kind: 'base', amount: 300000, currency: 'USD', period: 'year' }],
  createdAt: AT,
  updatedAt: AT
}
const actions = (offers: Offer[], extra: Partial<MessageActions> = {}) =>
  ({
    offers: new Map(offers.map((o) => [o.id, o])),
    targets: new Map(),
    busy: false,
    ...extra
  }) as unknown as MessageActions

const cellOf = (row: string, col: number) =>
  within(screen.getByRole('rowheader', { name: row }).closest('tr')!).getAllByRole('cell')[col].textContent

it('shows the target bonus apart from cash promised, equity terms as typed, and a severance row for both offers', () => {
  render(<OffersCard a={actions([EXEC, PLAIN])} />)
  // Cash you're promised in year 1 leaves the target bonus out; the sums at target count it.
  expect(cellOf('Year 1 cash you’re promised', 0)).toBe('$400,000Base')
  expect(cellOf('Year 1', 0)).toBe('$600,000')
  expect(screen.getByText(OFFERS_AT_TARGET)).toBeTruthy()
  expect(screen.getByText(/strike USD 12\.40, Class B common/)).toBeTruthy()
  expect(screen.getByText('12 months base')).toBeTruthy()
  expect(cellOf('Severance', 1)).toBe(NOT_GIVEN)
  expect(screen.getByText(OFFERS_TERMS)).toBeTruthy()
  // No offer has change-of-control or retention terms, so there are no rows for them.
  expect(screen.queryByText('Change of control')).toBeNull()
  expect(screen.queryByText('Retention')).toBeNull()
})

it('shows no term rows and no term note when no offer has terms', () => {
  render(<OffersCard a={actions([PLAIN])} />)
  expect(screen.queryByText('Severance')).toBeNull()
  expect(screen.queryByText(OFFERS_TERMS)).toBeNull()
})

it('the form has labelled inputs for strike price, share class and each term, and saves them as typed', () => {
  const onSaveOffer = vi.fn(async () => null)
  const msg = { id: 'm1', at: '', from: 'coach', blocks: [] } as never
  render(<OfferFormCard msg={msg} card={{ offerId: EXEC.id }} a={actions([EXEC], { onSaveOffer })} />)
  expect((screen.getByLabelText('Strike price, in your words (optional)') as HTMLInputElement).value).toBe('USD 12.40')
  expect((screen.getByLabelText('Share class, in your words (optional)') as HTMLInputElement).value).toBe(
    'Class B common'
  )
  expect((screen.getByLabelText('Severance, in your words') as HTMLInputElement).value).toBe('12 months base')
  fireEvent.change(screen.getByLabelText('Change of control, in your words'), {
    target: { value: 'double trigger, 18 months' }
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save offer' }))
  expect(onSaveOffer).toHaveBeenCalledWith(
    'm1',
    expect.objectContaining({
      severance: '12 months base',
      changeOfControl: 'double trigger, 18 months',
      items: expect.arrayContaining([
        expect.objectContaining({ kind: 'target-bonus', amount: 200000 }),
        expect.objectContaining({ kind: 'equity', strike: 'USD 12.40', shareClass: 'Class B common' })
      ])
    })
  )
  expect(onSaveOffer.mock.calls[0]).not.toHaveProperty('1.retention')
})

const STRIPE: Offer = {
  id: 'offer_stripe',
  company: 'Stripe',
  role: 'Staff Backend Engineer',
  level: 'L4',
  refreshers: 'Yearly, based on performance',
  items: [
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
    { kind: 'sign-on', amount: 40000, currency: 'USD', period: 'once', payback: 'in full within 12 months' }
  ],
  createdAt: AT,
  updatedAt: AT
}
const DATADOG: Offer = {
  id: 'offer_datadog',
  company: 'Datadog',
  role: 'Senior Software Engineer',
  level: 'Senior II',
  items: [
    { kind: 'base', amount: 215000, currency: 'USD', period: 'year' },
    { kind: 'rsu', amount: 600000, currency: 'USD', period: 'once', schedule: '5-15-40-40', every: 'half-year' },
    { kind: 'sign-on', amount: 75000, currency: 'USD', period: 'once' }
  ],
  createdAt: AT,
  updatedAt: AT
}

it('draws the offers as a table: one column each, the person’s figures, then the sums by year at target (#509)', () => {
  render(<OffersCard a={actions([STRIPE, DATADOG])} />)
  const table = screen.getByRole('table', { name: /Figures are yours; sums are made from them/ })
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent)
  ).toEqual(['StripeStaff Backend Engineer', 'DatadogSenior Software Engineer'])
  expect(screen.getByRole('region', { name: 'Your offers side by side' }).tabIndex).toBe(0)
  expect(cellOf('Level', 0)).toBe('L4As the letter says it')
  expect(cellOf('Bonus', 0)).toBe('10% target$23,500 a year at target')
  expect(cellOf('Bonus', 1)).toBe(NOT_GIVEN)
  expect(cellOf('RSU grant', 1)).toBe('$600,000Over 4 years: 5%, 15%, 40%, 40%')
  expect(cellOf('Vesting', 0)).toBe('Every quarter, after a cliff of 1 year')
  expect(cellOf('Refreshers', 0)).toBe('Yearly, based on performanceYour words')
  expect(cellOf('Sign-on, one-off', 0)).toBe('$40,000Year 1 only. Paid back if you leave: in full within 12 months')
  expect(cellOf('Year 1', 0)).toBe('$428,500With $40,000 sign-on and $130,000 of RSUs')
  expect(cellOf('Year 3', 1)).toBe('$455,000')
  expect(cellOf('Four years', 0)).toBe('$1,594,000')
  expect(cellOf('Four years', 1)).toBe('$1,535,000')
  expect(cellOf('Year 1 cash you’re promised', 1)).toBe('$290,000Base and sign-on')
  for (const note of [OFFERS_AT_TARGET, OFFERS_RSU, OFFERS_REFRESHERS, OFFERS_LEVELS])
    expect(screen.getByText(note)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Edit Stripe' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Remove Datadog' })).toBeTruthy()
})

it('the form starts with the four groups in dollars, splits the grant as it is typed, and saves the person’s figures', () => {
  const onSaveOffer = vi.fn(async () => null)
  const msg = { id: 'm1', at: '', from: 'coach', blocks: [] } as never
  render(<OfferFormCard msg={msg} card={{}} a={actions([], { onSaveOffer })} />)
  expect(
    screen.getAllByRole('group').map((g) => g.getAttribute('aria-label') ?? g.querySelector('legend')?.textContent)
  ).toEqual(expect.arrayContaining(['Base pay', 'Bonus', 'RSU grant', 'Sign-on, paid once']))
  expect(screen.queryByLabelText(/Currency/)).toBeNull()
  fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Stripe' } })
  fireEvent.change(screen.getByLabelText('Level (optional)'), { target: { value: 'L4' } })
  fireEvent.change(screen.getByLabelText('Amount a year, in US dollars'), { target: { value: '235,000' } })
  fireEvent.change(screen.getByLabelText('Percent of base'), { target: { value: '10' } })
  expect(screen.getByText('$23,500 a year at target, from your figures.')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Grant value, as the letter says it, in US dollars'), {
    target: { value: '520,000' }
  })
  expect(
    screen.getByText('Year 1 $130,000 · Year 2 $130,000 · Year 3 $130,000 · Year 4 $130,000, at the grant’s value.')
  ).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Cliff (optional)'), { target: { value: '1 year' } })
  fireEvent.change(screen.getByLabelText('Refreshers, in your words (optional)'), {
    target: { value: 'Yearly, based on performance' }
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save offer' }))
  // The sign-on group was left empty, so it isn't saved.
  expect(onSaveOffer).toHaveBeenCalledWith('m1', {
    company: 'Stripe',
    role: '',
    level: 'L4',
    refreshers: 'Yearly, based on performance',
    items: [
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
      }
    ]
  })
})

it('a schedule in words asks for the words; an amount that isn’t a number is marked and says what to write', () => {
  const onSaveOffer = vi.fn(async () => 'Each amount needs to be a number, such as 180000.')
  const msg = { id: 'm1', at: '', from: 'coach', blocks: [] } as never
  render(<OfferFormCard msg={msg} card={{}} a={actions([], { onSaveOffer })} />)
  fireEvent.change(screen.getByLabelText('Vesting schedule'), { target: { value: 'words' } })
  expect(screen.getByLabelText('The schedule, in your words')).toBeTruthy()
  const base = screen.getByLabelText('Amount a year, in US dollars')
  fireEvent.change(base, { target: { value: '235k' } })
  expect(base.getAttribute('aria-invalid')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Save offer' }))
  expect(base.getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByText(AMOUNT_NOT_NUMBER).id).toBe(base.getAttribute('aria-describedby'))
})

it('an offer saved before 2.5 keeps its currency and monthly period when edited (#509)', () => {
  const onSaveOffer = vi.fn(async () => null)
  const msg = { id: 'm1', at: '', from: 'coach', blocks: [] } as never
  const london: Offer = {
    ...PLAIN,
    id: 'offer_london',
    items: [{ kind: 'base', amount: 8000, currency: 'GBP', period: 'month' }]
  }
  render(<OfferFormCard msg={msg} card={{ offerId: london.id }} a={actions([london], { onSaveOffer })} />)
  expect((screen.getByLabelText('How often') as HTMLSelectElement).value).toBe('month')
  fireEvent.click(screen.getByRole('button', { name: 'Save offer' }))
  expect(onSaveOffer).toHaveBeenCalledWith(
    'm1',
    expect.objectContaining({ items: [{ kind: 'base', amount: 8000, currency: 'GBP', period: 'month' }] })
  )
})
