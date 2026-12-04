import type {
  Direction,
  EligibilityAnswer,
  FitRead,
  GateAnswer,
  GateKind,
  Id,
  Rec,
  Requirement,
  Target,
  Verdict
} from '../model/types'
import { answerFor, answerIn, answerKey, gateKind, meets, sponsorshipOf, type SponsorshipSays } from './eligibility'

// The three deal-breakers a recruiter checks before anything else (PRD 9.9), checked by code in this order, before any
// verdict, with the sponsorship question beside work authorisation. Years of experience are a gap, not a deal-breaker
// (design decision 1). None of this calls Claude. The words for each are the chat feature's; this returns only what
// code found.

export type DealBreakerCheck = 'work' | 'sponsor' | 'place' | 'pay'

type DealBreakerState = 'met' | 'not-met' | 'unknown'

interface Base {
  check: DealBreakerCheck
  state: DealBreakerState
  /** The key the person's answer is kept under, so it carries over to other jobs that ask the same. */
  key: string
  kind: GateKind
  /** What the job asks, in its own words, as the answer keeps it. */
  asked: string
  /** The person's answer, when there is one. */
  answer?: GateAnswer
}

/** One deal-breaker: what the job asks, what code found, and how. */
export type DealBreaker =
  | (Base & { check: 'work'; requirementId?: Id })
  | (Base & { check: 'place'; requirementId?: Id })
  /** "Will you need them to sponsor you?", and what the posting says about it, in its own words. */
  | (Base & { check: 'sponsor'; says: SponsorshipSays; quote?: string })
  | (Base & {
      check: 'pay'
      /** The person's lowest figure, as they wrote it, when they gave one. */
      floor?: string
      /** The floor and the range are in different currencies: never converted or compared (#340). */
      currencies?: 'differ'
    })

const plain = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

// "5 or more years", "8+ years", "3-5 years" (the lower end), "at least 4 years".
const YEARS = /(\d{1,2})\s*(?:\+|plus|or more|(?:-|–|to)\s*\d{1,2})?\s*years?\b/i

/**
 * The minimum years a requirement asks for ("5 or more years", "8+ years"), or undefined.
 * @internal test seam
 */
export function yearsWanted(text: string): number | undefined {
  const m = YEARS.exec(text)
  const n = m ? Number(m[1]) : NaN
  return n > 0 && n < 60 ? n : undefined
}

/** A position date ('YYYY', 'YYYY-MM' or 'present') as a month count, or undefined. */
function month(d: string | undefined, today: Date, end: boolean): number | undefined {
  if (!d) return undefined
  if (/^(present|current|now)$/i.test(d.trim())) return today.getFullYear() * 12 + today.getMonth()
  const m = /^(\d{4})(?:-(\d{2}))?$/.exec(d.trim())
  if (!m) return undefined
  const mm = m[2] ? Number(m[2]) - 1 : end ? 11 : 0
  return Number(m[1]) * 12 + mm
}

/**
 * Whole years of work counted from the dates of the person's roles that are not rejected, with overlaps counted once.
 * A role with a start and no end counts to today only when it says "present"; one with no start is not counted. With
 * `only`, just the roles the person picked count (a years requirement in a field).
 */
export function countYears(
  records: Rec[],
  today: Date,
  only?: Id[]
): { years: number; months: number; recordIds: Id[]; undated: number } {
  const spans: [number, number, Id][] = []
  let undated = 0
  for (const r of records) {
    if (r.kind !== 'position' || r.prov.review === 'rejected') continue
    if (only && !only.includes(r.id)) continue
    const a = month(r.start, today, false)
    const b = month(r.end, today, true)
    if (a === undefined || b === undefined || b < a) {
      undated++
      continue
    }
    spans.push([a, b + 1, r.id])
  }
  spans.sort((x, y) => x[0] - y[0])
  let months = 0
  let reach = -Infinity
  for (const [a, b] of spans) {
    const from = Math.max(a, reach)
    if (b > from) months += b - from
    reach = Math.max(reach, b)
  }
  return { years: Math.floor(months / 12), months, recordIds: spans.map((s) => s[2]), undated }
}

interface Money {
  low: number
  high: number
  currency: string
  hourly: boolean
}

const AMOUNT = /([$£€₹])?\s?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s?(k|K|m|M)?\b/g

/** The money figures in some words: "$150,000 - $180,000", "£60k", "120k". Bare small numbers are not money. */
function money(text: string): Money | undefined {
  const found: { n: number; currency: string }[] = []
  for (const m of text.matchAll(AMOUNT)) {
    const [, cur, digits, unit] = m
    let n = Number(digits.replace(/,/g, ''))
    if (unit === 'k' || unit === 'K') n *= 1000
    if (unit === 'm' || unit === 'M') n *= 1_000_000
    // A figure with no currency and no thousands is not pay ("2 days a week", "5 years").
    if (!cur && !unit && n < 1000) continue
    found.push({ n, currency: cur ?? '' })
  }
  if (!found.length) return undefined
  const currencies = new Set(found.map((f) => f.currency).filter(Boolean))
  if (currencies.size > 1) return undefined
  const ns = found.map((f) => f.n)
  return {
    low: Math.min(...ns),
    high: Math.max(...ns),
    currency: [...currencies][0] ?? '',
    hourly: /\b(?:an? hour|per hour|hourly|\/\s?h(?:ou)?r)\b/i.test(text)
  }
}

/**
 * The lowest pay figure the person gave in what they won't accept ("nothing under $120k"), as they wrote it. Only
 * their own words are read; the posting never sets it (PRD 9.5). A figure with no currency mark is in US dollars.
 * @internal test seam
 */
export function payFloor(direction: Direction | null): { text: string; money: Money } | undefined {
  const limits = direction && !direction.skipped ? direction.limits : ''
  const found = limits ? money(limits) : undefined
  if (!found) return undefined
  const m = found.currency ? found : { ...found, currency: '$' }
  const shown = new Intl.NumberFormat('en-US').format(m.low)
  return { text: `${m.currency}${shown}`, money: m }
}

/** The job's place and office policy, from a must-have about it or from where the job says it is. */
function placeOf(target: Target): { requirementId?: Id; asked: string; kind: GateKind; key: string } | undefined {
  const req = target.requirements.find(
    (r) => r.tier === 'gate' && ['relocation', 'onsite', 'location'].includes(gateKind(r.text))
  )
  if (req) return { requirementId: req.id, asked: req.text, kind: gateKind(req.text), key: answerKey(req) }
  const where = target.location?.trim()
  // A fully remote job has no place to be; anything else does.
  if (!where || (/\bremote\b/i.test(where) && !/hybrid|on-?site|in[- ]office|days? (?:a|per|in)/i.test(where)))
    return undefined
  return { asked: where, kind: 'location', key: `location:${plain(where)}` }
}

const fromAnswer = (asked: Pick<Requirement, 'text'>, a: EligibilityAnswer | undefined): DealBreakerState =>
  !a ? 'unknown' : meets(asked, a.answer) ? 'met' : 'not-met'

/** The key the sponsorship answer is kept under: one answer for every job. */
export const SPONSOR_KEY = 'sponsorship'
export const SPONSOR_ASKED = 'Will you need them to sponsor you?'
/** The key the work authorisation answer is kept under: one answer for every job (`answerKey` of such a must-have). */
export const WORK_KEY = 'work-authorization'

/**
 * The deal-breakers this job raises, in PRD 9.9 order: work authorisation (with the sponsorship question), place and
 * office policy, pay. A check the job does not raise is left out. Work and place are things only the person can say,
 * so their answer decides them; someone who needs sponsorship is decided by what the posting says about it. Pay is
 * compared with the lowest figure the person gave, and asked when they gave none or it can't be compared. The work
 * question is about the US (PRD v2.5 D2).
 */
export function dealBreakers(
  target: Target,
  records: Rec[],
  answers: EligibilityAnswer[],
  direction: Direction | null,
  _today: Date
): DealBreaker[] {
  const out: DealBreaker[] = []
  const said = (key: string) => answerIn(answers, key, target.id)

  // Sponsorship is its own question, asked wherever the job asks about work authorisation or the posting mentions it.
  const work = target.requirements.find((r) => r.tier === 'gate' && gateKind(r.text) === 'work-authorization')
  const posting = sponsorshipOf(target)
  const a = work ? answerFor(work, answers, target.id) : undefined
  // Someone who said they can work there doesn't need sponsorship; "with sponsorship" (from before) says they do.
  const implied: GateAnswer | undefined =
    a?.answer === 'with-sponsorship' ? 'yes' : a && meets(work!, a.answer) ? 'no' : undefined
  const asked = work || posting.says !== 'unknown' ? said(SPONSOR_KEY) : undefined
  const sponsor = asked?.answer ?? implied
  const needs = sponsor === 'yes'
  if (work) {
    // Someone who needs sponsorship is not asked whether they are authorised: the posting's own words decide it.
    const state: DealBreakerState = needs ? (posting.says === 'no-sponsor' ? 'not-met' : 'met') : fromAnswer(work, a)
    out.push({
      check: 'work',
      requirementId: work.id,
      key: answerKey(work),
      kind: 'work-authorization',
      asked: work.text,
      state,
      ...(a && !needs ? { answer: a.answer } : {})
    })
  }
  if (work || posting.says !== 'unknown')
    out.push({
      check: 'sponsor',
      key: SPONSOR_KEY,
      kind: 'sponsorship',
      asked: SPONSOR_ASKED,
      says: posting.says,
      ...(posting.quote ? { quote: posting.quote } : {}),
      state: !sponsor ? 'unknown' : needs && posting.says === 'no-sponsor' ? 'not-met' : 'met',
      ...(sponsor ? { answer: sponsor } : {})
    })

  const place = placeOf(target)
  if (place) {
    const a = said(place.key)
    out.push({
      check: 'place',
      ...place,
      state: fromAnswer({ text: place.asked }, a),
      ...(a ? { answer: a.answer } : {})
    })
  }

  const pay = target.pay?.trim()
  const range = pay ? money(pay) : undefined
  if (pay) {
    const floor = payFloor(direction)
    const key = `pay:${plain(pay)}`
    const a = said(key)
    const comparable =
      floor &&
      range &&
      floor.money.hourly === range.hourly &&
      // A range with no currency mark is read as US dollars, like the floor.
      (!range.currency || floor.money.currency === range.currency)
    const state: DealBreakerState = comparable
      ? range.high >= floor.money.low
        ? 'met'
        : 'not-met'
      : fromAnswer({ text: pay }, a)
    const differ = !!floor && !!range?.currency && !!floor.money.currency && floor.money.currency !== range.currency
    out.push({
      check: 'pay',
      key,
      kind: 'other',
      asked: pay,
      state,
      ...(comparable ? { floor: floor.text } : a ? { answer: a.answer } : {}),
      ...(differ ? { currencies: 'differ' as const } : {})
    })
  }

  return out
}

/** What every screen shows for a job: its deal-breakers, the first failed and first unknown one, and the verdict. */
export interface JobVerdict {
  dealBreakers: DealBreaker[]
  failed?: DealBreaker
  unknown?: DealBreaker
  /** True when the person needs sponsorship and the posting doesn't say: Met, but ask the recruiter first (#431). */
  askSponsor?: true
  /** Skip when a deal-breaker is not met; none while one is unknown; else the fit read's own, or none without one. */
  verdict: Verdict | null
}

/**
 * The one verdict for a job, wherever it is shown (the conversation's Fit read card, the job screen, Jobs and Today):
 * deal-breakers first (PRD 9.9), so a failed one is Skip whatever the read said, and an unknown one is asked before any
 * verdict. Rejected records are left out here.
 */
export function jobVerdict(
  target: Target,
  fit: Pick<FitRead, 'verdict'> | null | undefined,
  records: Rec[],
  answers: EligibilityAnswer[],
  direction: Direction | null,
  today: Date
): JobVerdict {
  const dbs = dealBreakers(
    target,
    records.filter((r) => r.prov.review !== 'rejected'),
    answers,
    direction,
    today
  )
  const failed = dbs.find((d) => d.state === 'not-met')
  const unknown = failed ? undefined : dbs.find((d) => d.state === 'unknown')
  const sponsor = dbs.find((d) => d.check === 'sponsor')
  const askSponsor = sponsor?.check === 'sponsor' && sponsor.answer === 'yes' && sponsor.says === 'unknown'
  return {
    dealBreakers: dbs,
    ...(failed ? { failed } : {}),
    ...(unknown ? { unknown } : {}),
    ...(askSponsor ? { askSponsor: true as const } : {}),
    verdict: failed ? 'skip' : unknown ? null : (fit?.verdict ?? null)
  }
}

/** The deal-breakers still to answer for a job: none once one has failed, since the job is a Skip whatever they say. */
export const openQuestions = (v: JobVerdict): DealBreaker[] =>
  v.failed ? [] : v.dealBreakers.filter((d) => d.state === 'unknown')

/** One question across several jobs: a deal-breaker unknown for each of them, kept under one answer key. */
export interface BatchQuestion {
  check: DealBreakerCheck
  key: string
  /** The jobs that ask it, in the order given. */
  targetIds: Id[]
  /** The deal-breaker as the first of those jobs asks it. */
  first: DealBreaker
}

/**
 * The unknown deal-breakers across several jobs (a batch, PRD 9.9), merged by the key their answer is kept under, so
 * each is asked once and its answer applies to every job that asks it: work authorisation and sponsorship are one
 * question for all of them. A job that already fails a deal-breaker asks nothing. Sponsorship first, then work, place
 * and pay. Code only: nothing here calls Claude.
 */
export function batchQuestions(
  targets: Target[],
  records: Rec[],
  answers: EligibilityAnswer[],
  direction: Direction | null,
  today: Date = new Date()
): BatchQuestion[] {
  const found = new Map<string, BatchQuestion>()
  for (const t of targets)
    for (const d of openQuestions(jobVerdict(t, null, records, answers, direction, today))) {
      const q = found.get(d.key)
      if (q) {
        if (!q.targetIds.includes(t.id)) q.targetIds.push(t.id)
      } else found.set(d.key, { check: d.check, key: d.key, targetIds: [t.id], first: d })
    }
  const ORDER: DealBreakerCheck[] = ['sponsor', 'work', 'place', 'pay']
  return [...found.values()].sort((a, b) => ORDER.indexOf(a.check) - ORDER.indexOf(b.check))
}
