// Comparing offers (#358, docs/specs/offers.md): the form for one offer's figures, and the comparison, drawn by code.
// Every figure is the person's; every sum is code's. Amounts are in US dollars (#509); an offer saved before 2.5 keeps
// its currency, and nothing is converted. Equity is never valued, and an RSU grant counts at the value the letter gives.
import { useId, useRef, useState, type ReactNode } from 'react'
import { AlertCircle } from 'lucide-react'
import { Aside, Button, Card, Field, focusSoon } from '../../ui'
import { GRANT_YEARS, OFFER_TERMS, compareOffers, parseAmount, rsuSplit, targetPayOf } from '../../domain/offers'
import {
  OFFER_ITEM_KINDS,
  PAY_PERIODS,
  RSU_SCHEDULES,
  VEST_EVERY,
  type Id,
  type Message,
  type Offer,
  type OfferItem
} from '../../model/types'
import type { MessageActions } from './actions'
import {
  ADD_ITEM,
  ADD_OFFER,
  AMOUNT_NOT_NUMBER,
  AS_THE_LETTER,
  BONUS_MODES,
  CANCEL,
  EVERY,
  FOUR_YEARS,
  NOTHING_SUMMED,
  NOT_GIVEN,
  NO_BASE,
  NO_OFFERS,
  OFFERS_AT_TARGET,
  OFFERS_CAPTION,
  OFFERS_CORNER,
  OFFERS_EQUITY,
  OFFERS_FIGURES,
  OFFERS_HOURLY,
  OFFERS_KIND,
  OFFERS_LEVELS,
  OFFERS_MIXED,
  OFFERS_NOTE,
  OFFERS_REFRESHERS,
  OFFERS_RSU,
  OFFERS_RSU_WORDS,
  OFFERS_SUMS,
  OFFERS_TERMS,
  OFFERS_TITLE,
  OFFER_AMOUNT,
  OFFER_AMOUNT_YEAR,
  OFFER_BONUS_KIND,
  OFFER_CANCELLED,
  OFFER_CLIFF,
  OFFER_COMPANY,
  OFFER_EVERY,
  OFFER_FORM_KIND,
  OFFER_GRANT,
  OFFER_INCLUDES,
  OFFER_ITEM,
  OFFER_JOB,
  OFFER_KINDS,
  OFFER_LABEL,
  OFFER_LEVEL,
  OFFER_LEVEL_HINT,
  OFFER_PAYBACK,
  OFFER_PERCENT,
  OFFER_PERIOD,
  OFFER_REFRESHERS,
  OFFER_REFRESHERS_HINT,
  OFFER_ROLE,
  OFFER_ROWS,
  OFFER_RSU_CLIFF,
  OFFER_SAVED,
  OFFER_SCHEDULE,
  OFFER_SCHEDULE_WORDS,
  OFFER_SHARE_CLASS,
  OFFER_STRIKE,
  OFFER_TERMS_LEGEND,
  OFFER_TERM_FIELDS,
  OFFER_TERM_LABELS,
  OFFER_UNITS,
  OFFER_VESTING,
  OFFER_YOUR_WORDS,
  PERCENT_NOT_NUMBER,
  PERCENT_NO_BASE,
  PERIODS,
  PROMISED,
  REMOVE_ITEM,
  SAVE_OFFER,
  SCHEDULES,
  UNDO,
  YEAR_ONE_ONLY,
  atTarget,
  editOffer,
  inCurrency,
  paidBack,
  percentHint,
  percentTarget,
  promisedMeta,
  removeOffer,
  rsuSplitLine,
  setBonus,
  targetAmount,
  vestingCell,
  yearN,
  yearOneMeta
} from './copy'

type BonusMode = keyof typeof BONUS_MODES
/**
 * One figure as the form holds it: the amount as typed, so "180,000" stays as the person wrote it until Save. A group
 * the form starts with (base, bonus, RSU, sign-on) is left out on Save if nothing is typed in it. `pick` marks a figure
 * added with "Add another figure", whose kind the person chooses.
 */
interface Row {
  kind: OfferItem['kind']
  pick: boolean
  label: string
  amount: string
  currency: string
  period: OfferItem['period']
  includes: string
  vesting: string
  cliff: string
  strike: string
  shareClass: string
  mode: BonusMode
  percent: string
  schedule: (typeof RSU_SCHEDULES)[number]
  every: (typeof VEST_EVERY)[number]
  payback: string
}
/** The period each kind is paid in; the form asks only for an "Other" figure, or one saved with another period. */
const USUAL_PERIOD: Record<OfferItem['kind'], OfferItem['period']> = {
  base: 'year',
  bonus: 'year',
  'target-bonus': 'year',
  rsu: 'once',
  equity: 'once',
  'sign-on': 'once',
  other: 'year'
}
const blankRow = (kind: OfferItem['kind'], o: Partial<Row> = {}): Row => ({
  kind,
  pick: false,
  label: '',
  amount: '',
  currency: kind === 'equity' ? '' : 'USD',
  period: USUAL_PERIOD[kind],
  includes: '',
  vesting: '',
  cliff: '',
  strike: '',
  shareClass: '',
  mode: kind === 'bonus' ? 'set' : 'percent',
  percent: '',
  schedule: 'even',
  every: 'quarter',
  payback: '',
  ...o
})
const isBonus = (k: OfferItem['kind']) => k === 'bonus' || k === 'target-bonus'
const rowOf = (i: OfferItem): Row =>
  blankRow(i.kind, {
    label: i.label ?? '',
    amount: i.percent !== undefined ? '' : String(i.amount),
    currency: i.currency ?? '',
    period: i.period,
    includes: i.includes ?? '',
    vesting: i.vesting ?? '',
    cliff: i.cliff ?? '',
    strike: i.strike ?? '',
    shareClass: i.shareClass ?? '',
    mode: i.kind === 'bonus' ? 'set' : i.percent !== undefined ? 'percent' : 'target',
    percent: i.percent !== undefined ? String(i.percent) : '',
    schedule: i.schedule ?? (i.kind === 'rsu' && i.vesting ? 'words' : 'even'),
    every: i.every ?? 'quarter',
    payback: i.payback ?? ''
  })
/** The four groups the form starts with, in the design's order; a bonus of either kind fills the bonus group. */
const SLOTS = ['base', 'bonus', 'rsu', 'sign-on'] as const
const slotOf = (k: OfferItem['kind']) => (k === 'target-bonus' ? 'bonus' : k)
function startRows(had?: Offer): Row[] {
  const items = had?.items ?? []
  const groups = SLOTS.flatMap((slot) => {
    const mine = items.filter((i) => slotOf(i.kind) === slot)
    return mine.length ? mine.map(rowOf) : [blankRow(slot === 'bonus' ? 'target-bonus' : slot)]
  })
  return [...groups, ...items.filter((i) => !(SLOTS as readonly string[]).includes(slotOf(i.kind))).map(rowOf)]
}
/** The field that holds a row's number: the percent for a bonus as a percent of base, else the amount. */
const usesPercent = (r: Row) => isBonus(r.kind) && r.mode === 'percent'
const numberOf = (r: Row) => (usesPercent(r) ? r.percent : r.amount)
/** Nothing typed in it, so Save leaves it out. */
const isBlank = (r: Row) =>
  ![r.amount, r.percent, r.label, r.includes, r.strike, r.shareClass, r.payback, r.cliff].some((s) => s.trim()) &&
  !(r.schedule === 'words' && r.vesting.trim())
const badNumber = (r: Row) => !isBlank(r) && Number.isNaN(parseAmount(numberOf(r)))

function itemOf(r: Row): OfferItem {
  const opt = (s: string) => s.trim() || undefined
  const kind: OfferItem['kind'] = isBonus(r.kind) ? (r.mode === 'set' ? 'bonus' : 'target-bonus') : r.kind
  const currency = r.currency.trim().toUpperCase() || (kind === 'equity' ? '' : 'USD')
  const percent = usesPercent(r) ? parseAmount(r.percent) : undefined
  return {
    kind,
    amount: percent !== undefined ? 0 : parseAmount(r.amount),
    period: kind === 'equity' || kind === 'rsu' ? 'once' : r.period,
    ...(currency ? { currency } : {}),
    ...(kind === 'other' && opt(r.label) ? { label: r.label.trim() } : {}),
    ...(kind !== 'equity' && kind !== 'rsu' && opt(r.includes) ? { includes: r.includes.trim() } : {}),
    ...(percent !== undefined ? { percent } : {}),
    ...(kind === 'rsu' ? { schedule: r.schedule, every: r.every } : {}),
    ...((kind === 'equity' || (kind === 'rsu' && r.schedule === 'words')) && opt(r.vesting)
      ? { vesting: r.vesting.trim() }
      : {}),
    ...((kind === 'equity' || kind === 'rsu') && opt(r.cliff) ? { cliff: r.cliff.trim() } : {}),
    ...(kind === 'equity' && opt(r.strike) ? { strike: r.strike.trim() } : {}),
    ...(kind === 'equity' && opt(r.shareClass) ? { shareClass: r.shareClass.trim() } : {}),
    ...(kind === 'sign-on' && opt(r.payback) ? { payback: r.payback.trim() } : {})
  }
}
/**
 * The figures to save: the rows with something typed in them. A bonus as a percent of base keeps the dollars it comes
 * to from the base pay as its amount, for anything that reads `amount`; the comparison works it out again each time.
 */
function itemsOf(rows: Row[]): OfferItem[] {
  const items = rows.filter((r) => !isBlank(r)).map(itemOf)
  return items.map((i) => (i.percent !== undefined ? { ...i, amount: targetPayOf(i, items)[i.currency!] ?? 0 } : i))
}

const money = (n: number, cur: string) =>
  cur === 'USD' ? `$${n.toLocaleString('en-US')}` : `${cur} ${n.toLocaleString('en-US')}`
/** The dollars a bonus as a percent of base comes to, from the base pay typed in the form so far. */
function percentDollars(rows: Row[], r: Row): string | null {
  const pct = parseAmount(r.percent)
  if (Number.isNaN(pct)) return null
  const items = rows.filter((x) => x.kind === 'base' && !badNumber(x) && !isBlank(x)).map(itemOf)
  const pay = targetPayOf({ ...itemOf(r), percent: pct }, items)
  const [cur] = Object.keys(pay)
  return cur ? money(pay[cur], cur) : null
}
/** An RSU grant split by year as the person types, at the grant's value. */
function splitLine(r: Row): string | null {
  const amount = parseAmount(r.amount)
  if (Number.isNaN(amount) || r.schedule === 'words') return null
  const split = rsuSplit({ kind: 'rsu', amount, period: 'once', schedule: r.schedule })
  return split && rsuSplitLine(split.map((n, y) => `${yearN(y + 1)} ${money(n, r.currency || 'USD')}`))
}

/**
 * A number field: an amount with its currency drawn before it (the label says it to a screen reader), or a percent.
 * After a Save that found it isn't a number, it is marked, and says what to write under it.
 */
function NumberField({
  label,
  value,
  onChange,
  currency,
  hint,
  error,
  className = ''
}: {
  label: string
  value: string
  onChange: (v: string) => void
  currency?: string
  hint?: ReactNode
  error?: string
  className?: string
}) {
  const id = useId()
  const described = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ')
  const input = (
    <input
      id={id}
      className={`input${error ? ' is-invalid' : ''}`}
      inputMode="decimal"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={error ? true : undefined}
      aria-describedby={described || undefined}
    />
  )
  return (
    <div className={`field ${className}`.trim()}>
      <div className="label-row">
        <label htmlFor={id}>
          {label}
          {currency && <span className="sr-only">{inCurrency(currency)}</span>}
        </label>
      </div>
      {currency ? (
        <div className={`offer-prefix${currency === 'USD' ? '' : ' code'}`}>
          <span aria-hidden="true">{currency === 'USD' ? '$' : currency}</span>
          {input}
        </div>
      ) : (
        input
      )}
      {hint && (
        <div className="hint" id={`${id}-hint`}>
          {hint}
        </div>
      )}
      {error && (
        <div className="field-error" id={`${id}-error`}>
          <AlertCircle size={14} aria-hidden />
          {error}
        </div>
      )}
    </div>
  )
}

/** A native select with a visible label, for the form's fixed choices. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}

/** The Add an offer card (#358, #509): company, role, level, a saved job if any, and a labelled group per figure. */
export function OfferFormCard({
  msg,
  card,
  a
}: {
  msg: Message
  card: { offerId?: Id; saved?: Id; dismissed?: true }
  a: MessageActions
}) {
  const ref = useRef<HTMLDivElement>(null)
  const had = card.offerId ? a.offers.get(card.offerId) : undefined
  const [company, setCompany] = useState(had?.company ?? '')
  const [role, setRole] = useState(had?.role ?? '')
  const [level, setLevel] = useState(had?.level ?? '')
  const [targetId, setTargetId] = useState(had?.targetId ?? '')
  const [rows, setRows] = useState<Row[]>(() => startRows(had))
  const [refreshers, setRefreshers] = useState(had?.refreshers ?? '')
  const [terms, setTerms] = useState<Record<(typeof OFFER_TERMS)[number], string>>({
    severance: had?.severance ?? '',
    changeOfControl: had?.changeOfControl ?? '',
    retention: had?.retention ?? ''
  })
  const [tried, setTried] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  if (card.dismissed)
    return (
      <Card kind={OFFER_FORM_KIND}>
        <p>{OFFER_CANCELLED}</p>
      </Card>
    )
  if (card.saved)
    return (
      <Card kind={OFFER_FORM_KIND}>
        <p>{OFFER_SAVED}</p>
      </Card>
    )
  const change = (i: number, next: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...next } : r)))
  const jobs = [...a.targets.values()]
  const firstRsu = rows.findIndex((r) => r.kind === 'rsu')
  const refreshersField = (
    <Field
      className="span2"
      label={OFFER_REFRESHERS}
      value={refreshers}
      hint={OFFER_REFRESHERS_HINT}
      onChange={setRefreshers}
    />
  )
  // A figure the person added, or one of several in a group, can be removed; an empty group is simply left out.
  const removable = (r: Row) =>
    rows.length > 1 &&
    (r.pick ||
      !(SLOTS as readonly string[]).includes(slotOf(r.kind)) ||
      rows.filter((x) => slotOf(x.kind) === slotOf(r.kind)).length > 1)
  const numberError = (r: Row) =>
    tried && badNumber(r) ? (usesPercent(r) ? PERCENT_NOT_NUMBER : AMOUNT_NOT_NUMBER) : undefined
  return (
    <div ref={ref}>
      <Card
        kind={OFFER_FORM_KIND}
        className="offer-form"
        actions={
          <>
            <Button
              variant="primary"
              disabled={a.busy}
              onClick={async () => {
                setTried(true)
                const why = await a.onSaveOffer(msg.id, {
                  company,
                  role,
                  ...(level.trim() ? { level: level.trim() } : {}),
                  ...(targetId ? { targetId } : {}),
                  items: itemsOf(rows),
                  ...(refreshers.trim() ? { refreshers: refreshers.trim() } : {}),
                  ...Object.fromEntries(OFFER_TERMS.filter((t) => terms[t].trim()).map((t) => [t, terms[t].trim()]))
                })
                setProblem(why)
                if (why) focusSoon(() => ref.current?.querySelector('[role="alert"]'))
              }}
            >
              {SAVE_OFFER}
            </Button>
            <Button variant="ghost" onClick={() => a.onDismissOffer(msg.id)}>
              {CANCEL}
            </Button>
          </>
        }
      >
        <div className="grid">
          <Field label={OFFER_COMPANY} value={company} onChange={setCompany} />
          <Field label={OFFER_ROLE} value={role} onChange={setRole} />
          <Field label={OFFER_LEVEL} value={level} hint={OFFER_LEVEL_HINT} onChange={setLevel} />
          {jobs.length > 0 && (
            <Choice
              label={OFFER_JOB}
              value={targetId}
              options={[
                { value: '', label: '—' },
                ...jobs.map((t) => ({ value: t.id, label: `${t.role} at ${t.company}` }))
              ]}
              onChange={setTargetId}
            />
          )}
        </div>
        {rows.map((r, i) => {
          const dollars = usesPercent(r) ? percentDollars(rows, r) : null
          const split = r.kind === 'rsu' ? splitLine(r) : null
          const askPeriod = r.kind === 'other' || r.period !== USUAL_PERIOD[r.kind]
          const amountLabel =
            r.kind === 'rsu'
              ? OFFER_GRANT
              : r.kind === 'equity'
                ? OFFER_UNITS
                : r.kind !== 'other' && r.period === 'year'
                  ? OFFER_AMOUNT_YEAR
                  : OFFER_AMOUNT
          return (
            <fieldset key={i} className="chat-offer-row">
              <legend className="chat-meta">{OFFER_KINDS[r.kind]}</legend>
              <div className="grid">
                {r.pick && (
                  <Choice
                    label={OFFER_ITEM}
                    value={slotOf(r.kind)}
                    options={OFFER_ITEM_KINDS.filter((k) => k !== 'target-bonus').map((k) => ({
                      value: k,
                      label: OFFER_KINDS[k]
                    }))}
                    onChange={(kind) =>
                      change(i, { kind, period: USUAL_PERIOD[kind], currency: kind === 'equity' ? '' : 'USD' })
                    }
                  />
                )}
                {isBonus(r.kind) && (
                  <Choice
                    label={OFFER_BONUS_KIND}
                    value={r.mode}
                    options={(Object.keys(BONUS_MODES) as BonusMode[]).map((m) => ({
                      value: m,
                      label: BONUS_MODES[m]
                    }))}
                    onChange={(mode) => change(i, { mode, kind: mode === 'set' ? 'bonus' : 'target-bonus' })}
                  />
                )}
                {r.kind === 'other' && (
                  <Field label={OFFER_LABEL} value={r.label} onChange={(label) => change(i, { label })} />
                )}
                {usesPercent(r) ? (
                  <NumberField
                    label={OFFER_PERCENT}
                    value={r.percent}
                    onChange={(percent) => change(i, { percent })}
                    hint={
                      r.percent.trim() && !badNumber(r) ? (dollars ? percentHint(dollars) : PERCENT_NO_BASE) : undefined
                    }
                    error={numberError(r)}
                  />
                ) : (
                  <NumberField
                    label={amountLabel}
                    value={r.amount}
                    currency={r.currency || undefined}
                    onChange={(amount) => change(i, { amount })}
                    error={numberError(r)}
                  />
                )}
                {askPeriod && (
                  <Choice
                    label={OFFER_PERIOD}
                    value={r.period}
                    options={PAY_PERIODS.map((p) => ({ value: p, label: PERIODS[p] }))}
                    onChange={(period) => change(i, { period })}
                  />
                )}
                {r.kind === 'rsu' && (
                  <>
                    <Choice
                      label={OFFER_SCHEDULE}
                      value={r.schedule}
                      options={RSU_SCHEDULES.map((x) => ({ value: x, label: SCHEDULES[x] }))}
                      onChange={(schedule) => change(i, { schedule })}
                    />
                    {r.schedule === 'words' && (
                      <Field
                        label={OFFER_SCHEDULE_WORDS}
                        value={r.vesting}
                        onChange={(vesting) => change(i, { vesting })}
                      />
                    )}
                    <Choice
                      label={OFFER_EVERY}
                      value={r.every}
                      options={VEST_EVERY.map((x) => ({ value: x, label: EVERY[x] }))}
                      onChange={(every) => change(i, { every })}
                    />
                    <Field label={OFFER_RSU_CLIFF} value={r.cliff} onChange={(cliff) => change(i, { cliff })} />
                    {split && <p className="hint span2 offer-split">{split}</p>}
                    {i === firstRsu && refreshersField}
                  </>
                )}
                {r.kind === 'equity' && (
                  <>
                    <Field label={OFFER_VESTING} value={r.vesting} onChange={(vesting) => change(i, { vesting })} />
                    <Field label={OFFER_CLIFF} value={r.cliff} onChange={(cliff) => change(i, { cliff })} />
                    <Field
                      label={OFFER_STRIKE}
                      value={r.strike}
                      max={80}
                      onChange={(strike) => change(i, { strike })}
                    />
                    <Field
                      label={OFFER_SHARE_CLASS}
                      value={r.shareClass}
                      max={80}
                      onChange={(shareClass) => change(i, { shareClass })}
                    />
                  </>
                )}
                {r.kind === 'sign-on' && (
                  <Field label={OFFER_PAYBACK} value={r.payback} onChange={(payback) => change(i, { payback })} />
                )}
                {(r.kind === 'other' || r.includes) && (
                  <Field label={OFFER_INCLUDES} value={r.includes} onChange={(includes) => change(i, { includes })} />
                )}
              </div>
              {removable(r) && (
                <div className="ui-actions">
                  <Button size="sm" variant="ghost" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                    {REMOVE_ITEM}
                  </Button>
                </div>
              )}
            </fieldset>
          )
        })}
        {firstRsu < 0 && <div className="grid">{refreshersField}</div>}
        <div className="ui-actions">
          <Button size="sm" onClick={() => setRows([...rows, blankRow('bonus', { pick: true })])}>
            {ADD_ITEM}
          </Button>
        </div>
        <details className="offer-terms" open={OFFER_TERMS.some((t) => had?.[t]) || undefined}>
          <summary>{OFFER_TERMS_LEGEND}</summary>
          <div className="grid">
            {OFFER_TERMS.map((t) => (
              <Field
                key={t}
                className="span2"
                label={OFFER_TERM_FIELDS[t]}
                value={terms[t]}
                max={400}
                onChange={(v) => setTerms({ ...terms, [t]: v })}
              />
            ))}
          </div>
        </details>
        {problem && (
          <p role="alert" tabIndex={-1} className="chat-meta">
            {problem}
          </p>
        )}
      </Card>
    </div>
  )
}

/** One figure as typed, for an equity grant or an "Other" figure: "4,000, 4 years, monthly, cliff 1 year". */
function figure(i: OfferItem): string {
  if (i.kind === 'equity')
    return [
      `${i.currency ? money(i.amount, i.currency) : i.amount.toLocaleString('en-US')}`,
      i.vesting,
      i.cliff ? `cliff ${i.cliff}` : '',
      i.strike ? `strike ${i.strike}` : '',
      i.shareClass
    ]
      .filter(Boolean)
      .join(', ')
  return `${money(i.amount, i.currency ?? '')} ${PERIODS[i.period]}${i.includes ? `, ${i.includes}` : ''}`
}

/** A cell's main line and its meta line. */
const cell = (main: ReactNode, meta?: ReactNode) => (
  <div>
    {main}
    {meta && <span className="offer-meta">{meta}</span>}
  </div>
)
const sums = (b: Record<string, number>) => Object.entries(b).map(([cur, n]) => money(n, cur))
const withIncludes = (meta: string, i: OfferItem) => (i.includes ? `${meta}, ${i.includes}` : meta)

type Column = ReturnType<typeof compareOffers>['columns'][number]
/** A row of the table: its heading and each offer's cell, or null where the offer doesn't have it. */
interface Line {
  key: string
  label: string
  cells: (col: Column) => ReactNode | null
}
const itemsIn = (col: Column, kinds: OfferItem['kind'][]) => col.offer.items.filter((i) => kinds.includes(i.kind))
const each = (items: OfferItem[], draw: (i: OfferItem) => ReactNode) =>
  items.length ? items.map((i, k) => <div key={k}>{draw(i)}</div>) : null

/** The figure rows (#509): each kind any offer has, lined up, "Not in this offer" where an offer has none. */
function figureLines(cols: Column[]): Line[] {
  const others = [...new Set(cols.flatMap((c) => itemsIn(c, ['other']).map((i) => i.label ?? '')))]
  const lines: Line[] = [
    { key: 'level', label: OFFER_ROWS.level, cells: (c) => c.offer.level && cell(c.offer.level, AS_THE_LETTER) },
    {
      key: 'base',
      label: OFFER_ROWS.base,
      cells: (c) =>
        each(itemsIn(c, ['base']), (i) => cell(money(i.amount, i.currency ?? ''), withIncludes(PERIODS[i.period], i)))
    },
    {
      key: 'bonus',
      label: OFFER_ROWS.bonus,
      cells: (c) =>
        each(itemsIn(c, ['bonus', 'target-bonus']), (i) => {
          if (i.kind === 'bonus')
            return cell(money(i.amount, i.currency ?? ''), withIncludes(setBonus(PERIODS[i.period]), i))
          if (i.percent === undefined)
            return cell(targetAmount(money(i.amount, i.currency ?? '')), withIncludes(PERIODS[i.period], i))
          const pay = sums(targetPayOf(i, c.offer.items))
          return cell(percentTarget(i.percent), pay.length ? atTarget(pay.join(', ')) : NO_BASE)
        })
    },
    {
      key: 'rsu',
      label: OFFER_ROWS.rsu,
      cells: (c) =>
        each(itemsIn(c, ['rsu']), (i) =>
          cell(
            money(i.amount, i.currency ?? 'USD'),
            i.schedule && i.schedule !== 'words' ? SCHEDULES[i.schedule] : `${i.vesting ?? ''} (${OFFER_YOUR_WORDS})`
          )
        )
    },
    {
      key: 'vesting',
      label: OFFER_ROWS.vesting,
      cells: (c) =>
        each(itemsIn(c, ['rsu']), (i) =>
          i.every ? vestingCell(EVERY[i.every], i.cliff) : i.cliff ? vestingCell(OFFER_RSU_CLIFF, i.cliff) : NOT_GIVEN
        )
    },
    {
      key: 'refreshers',
      label: OFFER_ROWS.refreshers,
      cells: (c) => c.offer.refreshers && cell(c.offer.refreshers, OFFER_YOUR_WORDS)
    },
    { key: 'equity', label: OFFER_ROWS.equity, cells: (c) => each(itemsIn(c, ['equity']), figure) },
    {
      key: 'sign-on',
      label: OFFER_ROWS['sign-on'],
      cells: (c) =>
        each(itemsIn(c, ['sign-on']), (i) =>
          cell(money(i.amount, i.currency ?? ''), i.payback ? paidBack(i.payback) : YEAR_ONE_ONLY)
        )
    },
    ...others.map((label): Line => ({
      key: `other-${label}`,
      label,
      cells: (c) =>
        each(
          itemsIn(c, ['other']).filter((i) => (i.label ?? '') === label),
          figure
        )
    })),
    ...OFFER_TERMS.map((t): Line => ({
      key: t,
      label: OFFER_TERM_LABELS[t],
      cells: (c) => c.offer[t] && cell(c.offer[t], OFFER_YOUR_WORDS)
    }))
  ]
  // A row only when some offer has it, so the offers line up and nothing empty is drawn (#476).
  return lines.filter((l) => cols.some((c) => l.cells(c)))
}

/** The sum rows: each year at target, the four years, and the cash promised in year 1. All made by code. */
function sumLines(): (Line & { total?: true })[] {
  const summed = (b: Record<string, number>, meta?: string) => {
    const s = sums(b)
    return s.length ? cell(s.join(', '), meta) : NOTHING_SUMMED
  }
  return [
    ...Array.from({ length: GRANT_YEARS }, (_, y) => ({
      key: `year-${y}`,
      label: yearN(y + 1),
      cells: (c: Column) => {
        const signOn = sums(c.oneOff).join(', ')
        const rsu = sums(c.rsuByYear[0]).join(', ')
        return summed(c.years[y], y === 0 && (signOn || rsu) ? yearOneMeta(signOn, rsu) : undefined)
      }
    })),
    { key: 'four', label: FOUR_YEARS, total: true, cells: (c: Column) => summed(c.fourYears) },
    {
      key: 'promised',
      label: PROMISED,
      cells: (c: Column) =>
        summed(
          c.firstYear,
          promisedMeta(
            c.offer.items.some((i) => i.kind === 'bonus'),
            c.offer.items.some((i) => i.kind === 'sign-on')
          )
        )
    }
  ]
}

/**
 * The Offer comparison card (#358, #509): a table with one column per offer, the person's figures first, then code's
 * sums by year at target. Edit and Remove for each offer, and the notes that say what the sums leave out.
 */
export function OffersCard({ a }: { a: MessageActions }) {
  const ref = useRef<HTMLDivElement>(null)
  const [removed, setRemoved] = useState<Offer | null>(null)
  const c = compareOffers([...a.offers.values()])
  const cols = c.columns
  const has = (test: (col: Column) => unknown) => cols.some(test)
  const notes = [
    has((x) => x.targetBonus) && OFFERS_AT_TARGET,
    has((x) => x.offer.items.some((i) => i.kind === 'rsu')) && OFFERS_RSU,
    has((x) => x.rsuInWords) && OFFERS_RSU_WORDS,
    has((x) => x.offer.refreshers) && OFFERS_REFRESHERS,
    has((x) => x.offer.level) && OFFERS_LEVELS,
    has((x) => x.equity.length) && OFFERS_EQUITY,
    has((x) => x.hourly) && OFFERS_HOURLY,
    c.mixedCurrencies && OFFERS_MIXED,
    has((x) => OFFER_TERMS.some((t) => x.offer[t])) && OFFERS_TERMS
  ].filter((n): n is string => !!n)
  const body = (lines: Line[], group: string, sum?: boolean) => (
    <tbody>
      <tr className="offer-group">
        <th scope="rowgroup" colSpan={cols.length + 1}>
          {group}
        </th>
      </tr>
      {lines.map((l) => (
        <tr
          key={l.key}
          className={
            [sum && l.key !== 'promised' ? 'offer-sum' : '', 'total' in l ? 'offer-total' : '']
              .filter(Boolean)
              .join(' ') || undefined
          }
        >
          <th scope="row">{l.label}</th>
          {cols.map((col) => (
            <td key={col.offer.id}>{l.cells(col) || NOT_GIVEN}</td>
          ))}
        </tr>
      ))}
    </tbody>
  )
  return (
    <div ref={ref}>
      <Card kind={OFFERS_KIND} title={OFFERS_TITLE}>
        {!cols.length && <p>{NO_OFFERS}</p>}
        {cols.length > 0 && (
          // A box that scrolls sideways takes focus, so a keyboard can scroll it (axe scrollable-region-focusable).
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          <div className="offer-scroll" role="region" aria-label={OFFERS_TITLE} tabIndex={0}>
            <table className="offer-compare">
              <caption className="sr-only">{OFFERS_CAPTION}</caption>
              <thead>
                <tr>
                  <td>
                    <span className="sr-only">{OFFERS_CORNER}</span>
                  </td>
                  {cols.map((col) => (
                    <th key={col.offer.id} scope="col">
                      <span className="offer-co type-display">{col.offer.company}</span>
                      {col.offer.role && <span className="offer-meta">{col.offer.role}</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              {body(figureLines(cols), OFFERS_FIGURES)}
              {body(sumLines(), OFFERS_SUMS, true)}
            </table>
          </div>
        )}
        <div className="ui-actions">
          {cols.map((col) => (
            <Button key={col.offer.id} size="sm" onClick={() => a.onOfferForm(col.offer.id)}>
              {editOffer(col.offer.company)}
            </Button>
          ))}
          <Button size="sm" onClick={() => a.onOfferForm()}>
            {ADD_OFFER}
          </Button>
        </div>
        {cols.length > 0 && (
          <div className="ui-actions">
            {cols.map((col) => (
              <Button
                key={col.offer.id}
                size="sm"
                variant="ghost"
                onClick={() => {
                  setRemoved(col.offer)
                  a.onRemoveOffer(col.offer.id)
                  focusSoon(() => ref.current?.querySelector('button'))
                }}
              >
                {removeOffer(col.offer.company)}
              </Button>
            ))}
          </div>
        )}
        {removed && !a.offers.has(removed.id) && (
          <div className="ui-actions">
            <Button
              onClick={() => {
                a.onUndoRemoveOffer(removed.id)
                setRemoved(null)
              }}
            >
              {UNDO}
            </Button>
          </div>
        )}
        {notes.length > 0 && (
          <ul className="offer-notes">
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        <Aside>{OFFERS_NOTE}</Aside>
      </Card>
    </div>
  )
}
