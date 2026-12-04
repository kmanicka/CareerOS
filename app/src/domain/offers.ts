// Comparing offers (#358, docs/specs/offers.md): code, never Claude. Only plain sums of the person's own figures, per
// currency. Different currencies are never converted, an hourly figure is never summed, and equity is never valued.
// Total compensation (#509): a target bonus (a percent of base turned into dollars) and an RSU grant split by its
// fixed schedule at the grant's value go into the sums "at target"; refreshers and a schedule in words never do.
// CareerOS has no salary data (PRD 9.5). An executive offer's target bonus, strike price, share class and terms
// (severance, change of control, retention; #476) are the person's own: shown as typed, never summed or valued.
import type { Offer, OfferItem, RSU_SCHEDULES } from '../model/types'

/** The years an RSU grant is split over (#509): every fixed schedule is four years. */
export const GRANT_YEARS = 4
/** The percent of a grant in each year, for each fixed schedule (#509). A schedule in words is never split. */
const RSU_SPLITS: Record<Exclude<(typeof RSU_SCHEDULES)[number], 'words'>, readonly number[]> = {
  even: [25, 25, 25, 25],
  '5-15-40-40': [5, 15, 40, 40],
  '33-33-22-12': [33, 33, 22, 12]
}

type ByCurrency = Record<string, number>

/** One offer as the comparison shows it. */
interface OfferColumn {
  offer: Offer
  /**
   * Cash you're promised in year 1, by currency: base for a year, a set yearly bonus, and sign-on. From the person's
   * figures only; a target bonus and RSUs aren't in it.
   */
  firstYear: ByCurrency
  /** The one-off part of the first year (sign-on), by currency: it won't come again in year two. */
  oneOff: ByCurrency
  /** It has a target bonus, which is in the sums "at target" but not in cash you're promised (#476, #509). */
  targetBonus: boolean
  /** A target bonus for a year in dollars (#509), by currency: a set target, or a percent of the base pay. */
  targetPay: ByCurrency
  /** It has an hourly figure, which isn't summed: the hours aren't known. */
  hourly: boolean
  /** Equity as typed (options or units): the grant, the vesting and the cliff. Never a value. */
  equity: OfferItem[]
  /** The RSU grants' vests in each of the four years, at the grant's value, by currency (#509). */
  rsuByYear: ByCurrency[]
  /** It has an RSU grant whose schedule is in words, so it isn't in the yearly sums (#509). */
  rsuInWords: boolean
  /**
   * The sums at target for each of the four years, by currency (#509): base, a set bonus, the target bonus as if it
   * pays in full, the year's RSU vest at the grant's value, and sign-on in year 1. Refreshers are never in them.
   */
  years: ByCurrency[]
  /** The four years together, by currency. */
  fourYears: ByCurrency
}

export interface Comparison {
  columns: OfferColumn[]
  /** The offers use more than one currency, so they aren't compared on one scale. */
  mixedCurrencies: boolean
}

/** A cash figure for one year: a monthly figure times 12, a yearly or one-off figure as it is; hourly gives null. */
function forYear(item: OfferItem): number | null {
  if (item.period === 'hour') return null
  return item.period === 'month' ? item.amount * 12 : item.amount
}

/** Whole cents, so a percent of a figure never shows float noise. */
const cents = (n: number) => Math.round(n * 100) / 100
const add = (to: ByCurrency, cur: string, n: number) => {
  to[cur] = cents((to[cur] ?? 0) + n)
}

/** The base pay for a year, by currency, from the person's figures; an hourly base isn't counted. */
function basePay(items: OfferItem[]): ByCurrency {
  const out: ByCurrency = {}
  for (const i of items) {
    const n = i.kind === 'base' && i.currency ? forYear(i) : null
    if (n !== null && i.currency) add(out, i.currency, n)
  }
  return out
}

/** A target bonus for a year by currency (#509): a percent of the base pay, or the amount the person typed. */
export function targetPayOf(item: OfferItem, items: OfferItem[]): ByCurrency {
  if (item.percent !== undefined) {
    const out: ByCurrency = {}
    for (const [cur, n] of Object.entries(basePay(items))) add(out, cur, (n * item.percent) / 100)
    return out
  }
  const n = item.currency ? forYear(item) : null
  return n === null || !item.currency ? {} : { [item.currency]: n }
}

/** An RSU grant's vest in each of the four years at its value (#509); null for a schedule in words or no value. */
export function rsuSplit(item: OfferItem): number[] | null {
  if (item.kind !== 'rsu' || !item.schedule || item.schedule === 'words') return null
  return RSU_SPLITS[item.schedule].map((p) => cents((item.amount * p) / 100))
}

/** Lines the offers up, and sums each one's figures per currency: cash promised in year 1, and each year at target. */
export function compareOffers(offers: Offer[]): Comparison {
  const columns = offers.map((offer): OfferColumn => {
    const firstYear: ByCurrency = {}
    const oneOff: ByCurrency = {}
    const targetPay: ByCurrency = {}
    const rsuByYear: ByCurrency[] = Array.from({ length: GRANT_YEARS }, () => ({}))
    let hourly = false
    let rsuInWords = false
    for (const item of offer.items) {
      if (item.kind === 'target-bonus') {
        for (const [cur, n] of Object.entries(targetPayOf(item, offer.items))) add(targetPay, cur, n)
        if (item.period === 'hour') hourly = true
        continue
      }
      if (item.kind === 'rsu') {
        const split = rsuSplit(item)
        if (!split || !item.currency) rsuInWords = true
        else split.forEach((n, y) => add(rsuByYear[y], item.currency!, n))
        continue
      }
      if (item.kind === 'equity' || item.kind === 'other' || !item.currency) continue
      // A bonus paid more often than once a year counts for the year; a sign-on once.
      const amount = forYear(item)
      if (amount === null) {
        hourly = true
        continue
      }
      add(firstYear, item.currency, amount)
      if (item.kind === 'sign-on') add(oneOff, item.currency, amount)
    }
    // Each year at target: year 1's promised cash less its one-off part, plus the target bonus and the year's vest.
    const years = rsuByYear.map((vest, y) => {
      const year: ByCurrency = {}
      for (const [cur, n] of Object.entries(firstYear)) add(year, cur, n - (y === 0 ? 0 : (oneOff[cur] ?? 0)))
      for (const [cur, n] of Object.entries(targetPay)) add(year, cur, n)
      for (const [cur, n] of Object.entries(vest)) add(year, cur, n)
      return year
    })
    const fourYears: ByCurrency = {}
    for (const year of years) for (const [cur, n] of Object.entries(year)) add(fourYears, cur, n)
    return {
      offer,
      firstYear,
      oneOff,
      targetBonus: offer.items.some((i) => i.kind === 'target-bonus'),
      targetPay,
      hourly,
      equity: offer.items.filter((i) => i.kind === 'equity'),
      rsuByYear,
      rsuInWords,
      years,
      fourYears
    }
  })
  const currencies = new Set(columns.flatMap((c) => [...Object.keys(c.firstYear), ...Object.keys(c.fourYears)]))
  return { columns, mixedCurrencies: currencies.size > 1 }
}

/** An executive offer's terms, each in the person's own words (#476). */
export const OFFER_TERMS = ['severance', 'changeOfControl', 'retention'] as const

/**
 * Every figure the person typed and every sum code made from them, with each offer's company and role: the pay figures
 * and names a coach may repeat about the person's offers.
 */
export function ownFigures(offers: Offer[]): string[] {
  const c = compareOffers(offers)
  const sums = (b: ByCurrency) => Object.entries(b).map(([cur, n]) => `${cur} ${n}`)
  return [
    ...offers.map((o) => `${o.company} ${o.role}`.trim()),
    ...offers.flatMap((o) => (o.level ? [o.level] : [])),
    ...offers.flatMap((o) => o.items.map((i) => `${i.currency ?? ''} ${i.amount}`)),
    ...offers.flatMap((o) => o.items.flatMap((i) => (i.percent !== undefined ? [`${i.percent}%`] : []))),
    ...offers.flatMap((o) =>
      o.items.flatMap((i) => [i.strike ?? '', i.shareClass ?? '', i.payback ?? '']).filter(Boolean)
    ),
    ...offers.flatMap((o) => [...OFFER_TERMS.map((t) => o[t] ?? ''), o.refreshers ?? ''].filter(Boolean)),
    ...c.columns.flatMap((col) => [
      ...sums(col.firstYear),
      ...sums(col.targetPay),
      ...col.rsuByYear.flatMap(sums),
      ...col.years.flatMap(sums),
      ...sums(col.fourYears)
    ])
  ]
}

/** Why an offer's fields can't be saved, or null. Amounts are the person's own numbers, as typed. */
export function offerProblem(
  o: Pick<Offer, 'company' | 'items' | 'level' | 'refreshers' | (typeof OFFER_TERMS)[number]>
): 'company' | 'items' | 'amount' | 'currency' | 'label' | 'vesting' | 'long' | null {
  if (!o.company.trim()) return 'company'
  if (!o.items.length) return 'items'
  if (OFFER_TERMS.some((t) => (o[t]?.trim().length ?? 0) > 400)) return 'long'
  if ((o.level?.trim().length ?? 0) > 40 || (o.refreshers?.trim().length ?? 0) > 200) return 'long'
  if (o.items.some((i) => (i.strike?.length ?? 0) > 80 || (i.shareClass?.length ?? 0) > 80)) return 'long'
  if (o.items.some((i) => (i.payback?.length ?? 0) > 200)) return 'long'
  for (const i of o.items) {
    if (!Number.isFinite(i.amount) || i.amount < 0) return 'amount'
    if (i.percent !== undefined && (!Number.isFinite(i.percent) || i.percent < 0 || i.percent > 1000)) return 'amount'
    if (i.kind === 'rsu' && (!i.schedule || (i.schedule === 'words' && !i.vesting?.trim()))) return 'vesting'
    if (i.kind !== 'equity' && !/^[A-Z]{3}$/.test(i.currency ?? '')) return 'currency'
    if (i.kind === 'equity' && i.currency !== undefined && !/^[A-Z]{3}$/.test(i.currency)) return 'currency'
    if (i.kind === 'other' && !i.label?.trim()) return 'label'
  }
  return null
}

/** A number as the person might type it: "180,000", "180000", "4 000". NaN when it isn't one. */
export function parseAmount(s: string): number {
  const t = s.replace(/[\s,_]/g, '').trim()
  return /^\d+(?:\.\d+)?$/.test(t) ? Number(t) : NaN
}
