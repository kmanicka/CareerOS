import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from 'zustand'
import { countYears, payFloor } from '../../domain/dealBreakers'
import type { Repo } from '../../model/repo'
import type { EligibilityAnswer, GateAnswer, GateKind, Rec } from '../../model/types'
import { Button, Card, Field, Row, Rows, focusSoon } from '../../ui'
import { CHECK_NAMES, CHOICES } from '../messages'
import { SaveError } from '../SaveError'
import { createAnswersStore } from './answersStore'
import {
  ANSWER_WORDS,
  CANCEL,
  CHANGE_ANSWER,
  FORGET,
  LIMITS_FIELD,
  LIMITS_FIELD_HINT,
  LOWEST_PAY,
  NOT_ASKED_YET,
  NO_DATED_ROLES,
  NO_FLOOR,
  OTHER_MUST_HAVES,
  SAVE,
  YEARS_BY_CODE,
  YEARS_LABEL,
  YOUR_ANSWERS,
  YOUR_ANSWERS_HINT,
  answerLabel,
  changeAnswerLabel,
  floorFrom,
  forgetLabel,
  undatedRoles,
  yearsCounted,
  youSaid
} from './copy'

const PLACE = new Set<GateKind>(['relocation', 'onsite', 'location'])

/** One answer: what was asked, what the person said, and Change your answer (the choices, then Forget). */
function AnswerRow({
  label,
  a,
  busy,
  onChange,
  onForget
}: {
  label: string
  a: EligibilityAnswer
  busy: boolean
  onChange: (answer: GateAnswer) => void
  onForget: () => void
}) {
  const [changing, setChanging] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const change = () => [...(box.current?.querySelectorAll<HTMLElement>('[data-focus="change"]') ?? [])][0]
  // An answer for one job alone (Yes, with adjustments) can stay that; the rest are Yes or No for every job.
  const choices: GateAnswer[] = a.key.includes('@') ? CHOICES : ['yes', 'no']
  return (
    <div ref={box}>
      <Row
        label={label}
        trailing={
          changing ? undefined : (
            <Button
              size="sm"
              data-focus="change"
              disabled={busy}
              aria-label={changeAnswerLabel(a.asked)}
              onClick={() => {
                setChanging(true)
                focusSoon(() => box.current?.querySelector<HTMLElement>('[data-focus="choice"]'))
              }}
            >
              {CHANGE_ANSWER}
            </Button>
          )
        }
      >
        <span className="answer-asked">{a.asked}</span> · {youSaid(ANSWER_WORDS[a.answer])}
        {changing && (
          <div className="ui-actions answer-choices">
            {choices.map((c, i) => (
              <Button
                key={c}
                size="sm"
                data-focus={i === 0 ? 'choice' : undefined}
                variant={c === a.answer ? 'primary' : undefined}
                aria-pressed={c === a.answer}
                disabled={busy}
                aria-label={answerLabel(ANSWER_WORDS[c], a.asked)}
                onClick={() => {
                  setChanging(false)
                  if (c !== a.answer) onChange(c)
                  focusSoon(change)
                }}
              >
                {ANSWER_WORDS[c]}
              </Button>
            ))}
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              aria-label={forgetLabel(a.asked)}
              onClick={() => {
                onForget()
                focusSoon(() => box.current?.closest('section')?.querySelector<HTMLElement>('h2'))
              }}
            >
              {FORGET}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setChanging(false)
                focusSoon(change)
              }}
            >
              {CANCEL}
            </Button>
          </div>
        )}
      </Row>
    </div>
  )
}

/** A deal-breaker nobody has asked about yet. */
function Unasked({ label }: { label: string }) {
  return <Row label={label}>{NOT_ASKED_YET}</Row>
}

/**
 * Your answers · deal-breakers (PRD 9.9), shown in Profile: work authorisation, location and office days, the lowest
 * pay (read from the person's own words) and years (counted by code from the dates of their roles, read-only), then
 * any other must-have they answered. Each answer carries over to every job that asks the same.
 */
export function AnswersPanel({ repo, records }: { repo: Repo; records: Rec[] }) {
  const [store] = useState(() => createAnswersStore(repo))
  const s = useStore(store)
  const [editingPay, setEditingPay] = useState(false)
  const [limits, setLimits] = useState('')
  const payButton = useRef<HTMLButtonElement>(null)
  const section = useRef<HTMLElement>(null)
  // Years are counted to the day the page opened.
  const [today] = useState(() => new Date())
  useEffect(() => {
    void store.getState().load()
  }, [store])
  if (!s.loaded) return null

  const work = s.answers.filter((a) => a.kind === 'work-authorization' || a.kind === 'sponsorship')
  const place = s.answers.filter((a) => PLACE.has(a.kind))
  // A degree or years answer is about one job's gap and is changed on that job's Fit read card.
  const other = s.answers.filter(
    (a) =>
      a.kind !== 'work-authorization' &&
      a.kind !== 'sponsorship' &&
      a.kind !== 'degree' &&
      a.kind !== 'years' &&
      !PLACE.has(a.kind)
  )
  const floor = payFloor(s.direction)
  const years = countYears(records, today)
  const row = (label: string) => (a: EligibilityAnswer) => (
    <AnswerRow
      key={a.key}
      label={label}
      a={a}
      busy={s.busy}
      onChange={(answer) => void s.change(a, answer)}
      onForget={() => void s.forget(a.key)}
    />
  )
  const closePay = () => {
    setEditingPay(false)
    focusSoon(() => payButton.current)
  }
  let pay: ReactNode = floor ? floorFrom(floor.text) : NO_FLOOR
  if (editingPay)
    pay = (
      <form
        className="answer-pay-form"
        onSubmit={async (e) => {
          e.preventDefault()
          if (await s.setLimits(limits)) closePay()
        }}
      >
        <Field label={LIMITS_FIELD} value={limits} onChange={setLimits} hint={LIMITS_FIELD_HINT} />
        <div className="ui-actions">
          <Button type="submit" variant="primary" size="sm" disabled={s.busy}>
            {SAVE}
          </Button>
          <Button size="sm" variant="ghost" onClick={closePay}>
            {CANCEL}
          </Button>
        </div>
      </form>
    )

  return (
    <section ref={section} className="profile-section" aria-label={YOUR_ANSWERS}>
      <Card title={YOUR_ANSWERS} titleAs="h2">
        <p className="hint">{YOUR_ANSWERS_HINT}</p>
        <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
        <Rows label={YOUR_ANSWERS}>
          {work.length ? (
            work.map((x) => row(x.kind === 'sponsorship' ? CHECK_NAMES.sponsor : CHECK_NAMES.work)(x))
          ) : (
            <Unasked label={CHECK_NAMES.work} />
          )}
          {place.length ? place.map(row(CHECK_NAMES.place)) : <Unasked label={CHECK_NAMES.place} />}
          <Row
            label={LOWEST_PAY}
            trailing={
              editingPay ? undefined : (
                <Button
                  ref={payButton}
                  size="sm"
                  disabled={s.busy}
                  aria-label={changeAnswerLabel(LOWEST_PAY)}
                  onClick={() => {
                    setLimits(s.direction && !s.direction.skipped ? s.direction.limits : '')
                    setEditingPay(true)
                    focusSoon(() => section.current?.querySelector<HTMLElement>('.answer-pay-form input'))
                  }}
                >
                  {CHANGE_ANSWER}
                </Button>
              )
            }
          >
            {pay}
          </Row>
          <Row label={YEARS_LABEL}>
            <span data-testid="years">
              {years.recordIds.length ? yearsCounted(years.years) : NO_DATED_ROLES}
              {years.undated > 0 && ` ${undatedRoles(years.undated)}`}
            </span>{' '}
            <span>{YEARS_BY_CODE}</span>
          </Row>
          {other.map(row(OTHER_MUST_HAVES))}
        </Rows>
      </Card>
    </section>
  )
}
