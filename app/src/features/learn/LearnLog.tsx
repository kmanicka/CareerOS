import { useEffect, useId, useState } from 'react'
import { Plus } from 'lucide-react'
import type { LearnLogEntry, Rec } from '../../model/types'
import { LEARN_LIMITS } from '../../runtime/limits'
import { Banner, Button, Card, Drawer, Field, FactStatus, TextArea, focusSoon, useToast } from '../../ui'
import {
  ADDED,
  ADDED_OFFERED,
  ADD_TO_LOG,
  CANCEL,
  CONFIRMED,
  CONFIRM_FACT,
  DATE,
  EDIT_WORDS,
  FACT_CONFIRMED,
  HOURS,
  KEEP_IN_LOG,
  KEPT_IN_LOG,
  LOG,
  LOG_EMPTY,
  LOG_LINK,
  LOG_LINK_HINT,
  LOG_PROBLEMS,
  NEEDS_OK,
  NEW_TAB,
  NOT_SAVED,
  NO_PATH,
  OFFER,
  OFFERED,
  OFFERED_HEAD,
  OFFER_HINT,
  ON_PROFILE,
  PATH,
  SAVE_TO_LOG,
  SAVE_WORDS,
  THE_WORDS,
  UNDO,
  UNTIL_CONFIRMED,
  WHAT,
  WORDS_BAD,
  hoursWords,
  logSince,
  monthDay
} from './copy'
import { factState, logFormOf, logTotal, type LogForm, type LogProblem } from './learn'
import type { LearnState } from './learnStore'

/** An https link as it reads: without the scheme. */
const shortLink = (link: string) => link.replace(/^https:\/\//, '')

/**
 * A log line's proposed fact, waiting for the person's OK (docs/design/2.5/learn.html frame 3): the words, that it is
 * never used until confirmed, and Confirm the fact, Edit the words or Keep it in the log only.
 */
function Proposed({ entry, rec, s }: { entry: LearnLogEntry; rec: Rec; s: LearnState }) {
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [words, setWords] = useState('')
  const [bad, setBad] = useState(false)
  const text = rec.kind === 'achievement' ? rec.text : ''
  return (
    <div className="ui-confirm-first" role="group" aria-label={OFFERED}>
      <div className="learn-proposed-head">
        <FactStatus state="unconfirmed">{NEEDS_OK}</FactStatus>
        <span>{OFFERED_HEAD}</span>
      </div>
      {editing ? (
        <form
          className="learn-form"
          noValidate
          aria-label={EDIT_WORDS}
          onSubmit={async (e) => {
            e.preventDefault()
            const r = await s.editFact(entry.id, words)
            setBad(r === 'bad')
            if (r === 'bad') focusSoon(() => document.querySelector<HTMLElement>('.learn-proposed-words textarea'))
            else if (r) setEditing(false)
          }}
        >
          <TextArea
            className="learn-proposed-words"
            label={THE_WORDS}
            value={words}
            onChange={setWords}
            max={LEARN_LIMITS.what}
            minRows={2}
            error={bad ? WORDS_BAD : undefined}
          />
          <div className="ui-actions">
            <Button size="sm" variant="primary" type="submit" disabled={s.busy}>
              {SAVE_WORDS}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              {CANCEL}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <p className="ui-confirm-first-text">{text}</p>
          <p className="learn-proposed-note">{UNTIL_CONFIRMED}</p>
          <div className="ui-actions">
            <Button
              size="sm"
              variant="primary"
              disabled={s.busy}
              onClick={async () => {
                if (await s.confirmFact(entry.id)) toast.show(FACT_CONFIRMED)
              }}
            >
              {CONFIRM_FACT}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setWords(text)
                setBad(false)
                setEditing(true)
                focusSoon(() => document.querySelector<HTMLElement>('.learn-proposed-words textarea'))
              }}
            >
              {EDIT_WORDS}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={s.busy}
              onClick={async () => {
                const kept = await s.keepInLog(entry.id)
                if (kept) toast.show(KEPT_IN_LOG, { label: UNDO, run: () => void s.offerAgain(kept) })
              }}
            >
              {KEEP_IN_LOG}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

function Line({ entry, s }: { entry: LearnLogEntry; s: LearnState }) {
  const path = entry.pathId ? s.paths.find((p) => p.id === entry.pathId) : undefined
  const fact = factState(entry, s.facts)
  const from = [
    entry.link && (
      <a key="link" href={entry.link} target="_blank" rel="noopener noreferrer">
        {shortLink(entry.link)} <span className="sr-only">{NEW_TAB}</span>
      </a>
    ),
    path && <span key="path">{path.goal}</span>,
    fact?.state === 'confirmed' && (
      <span key="fact" className="learn-confirmed">
        <FactStatus state="confirmed">{CONFIRMED}</FactStatus>
        <span>{ON_PROFILE}</span>
      </span>
    )
  ].filter(Boolean)
  return (
    <li className="learn-log-item">
      <div className="learn-log-when">
        <time dateTime={entry.date}>{monthDay(entry.date)}</time>
        <span>{hoursWords(entry.hours)}</span>
      </div>
      <div className="learn-log-main">
        <p>{entry.what}</p>
        {from.length > 0 && (
          <p className="learn-from learn-log-from">
            {from.map((x, i) => (
              <span key={i} className="learn-log-bit">
                {i > 0 && <span aria-hidden>·</span>}
                {x}
              </span>
            ))}
          </p>
        )}
        {fact?.state === 'waiting' && <Proposed entry={entry} rec={fact.rec} s={s} />}
      </div>
    </li>
  )
}

/** Your learning log (PRD v2.5 8.2, docs/design/2.5/learn.html frame 3): newest first, with how many hours since when. */
export function LearnLog({ s, onAdd }: { s: LearnState; onAdd: () => void }) {
  if (!s.log.length) return <p className="learn-sub">{LOG_EMPTY}</p>
  const total = logTotal(s.log)
  return (
    <Card
      title={LOG}
      titleAs="h2"
      actions={
        <Button size="sm" onClick={onAdd}>
          <Plus size={14} aria-hidden />
          {ADD_TO_LOG}
        </Button>
      }
    >
      <p className="learn-sub">{logSince(total.hours, total.since)}</p>
      <ol className="learn-log">
        {s.log.map((e) => (
          <Line key={e.id} entry={e} s={s} />
        ))}
      </ol>
    </Card>
  )
}

/** The path a log line belongs to: None, or one of the person's paths. */
function PathPick({ s, value, onChange }: { s: LearnState; value: string; onChange: (v: string) => void }) {
  const id = useId()
  return (
    <div className="field">
      <div className="label-row">
        <label htmlFor={id}>{PATH}</label>
      </div>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{NO_PATH}</option>
        {s.paths.map((p) => (
          <option key={p.id} value={p.id}>
            {p.goal}
          </option>
        ))}
      </select>
    </div>
  )
}

/** "Offer it as a fact", with what that means said under it. */
function Offer({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const hint = useId()
  return (
    <div className="field">
      <label className="check">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby={hint} />
        <span>{OFFER}</span>
      </label>
      <div className="hint" id={hint}>
        {OFFER_HINT}
      </div>
    </div>
  )
}

/**
 * Add to the log (docs/design/2.5/learn.html frames 6 and 11): the day, the hours, what, an optional https link, the
 * path, and whether it is a finished outcome to offer as a fact. Checked in place; nothing typed is lost.
 */
function AddToLog({
  s,
  today,
  onSaved,
  onClose
}: {
  s: LearnState
  today: string
  onSaved: (offered: boolean) => void
  onClose: () => void
}) {
  const [f, setF] = useState(() => logFormOf(today))
  const [problem, setProblem] = useState<LogProblem | null>(null)
  const formId = 'learn-log-form'
  useEffect(() => focusSoon(() => document.querySelector<HTMLElement>(`#${formId} input`)), [])
  const set =
    <K extends keyof LogForm>(k: K) =>
    (v: LogForm[K]) =>
      setF((x) => ({ ...x, [k]: v }))
  const err = (p: LogProblem) => (problem === p ? LOG_PROBLEMS[p] : undefined)
  return (
    <Drawer
      title={ADD_TO_LOG}
      onClose={onClose}
      footer={
        <>
          {s.saveError && <Banner tone="error">{s.saveError}</Banner>}
          <div className="ui-actions">
            <Button type="submit" variant="primary" form={formId} disabled={s.busy}>
              {SAVE_TO_LOG}
            </Button>
            <Button variant="ghost" onClick={onClose}>
              {CANCEL}
            </Button>
          </div>
        </>
      }
    >
      <form
        id={formId}
        className="learn-form"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault()
          const r = await s.addLog(f, today)
          if (r === true) onSaved(f.offer)
          const p = typeof r === 'string' ? r : null
          setProblem(p)
          if (p) focusSoon(() => document.querySelector<HTMLElement>(`#${formId} [aria-invalid="true"]`))
        }}
      >
        {problem && <Banner tone="error">{NOT_SAVED}</Banner>}
        <div className="learn-form-row">
          <Field label={DATE} type="date" value={f.date} onChange={set('date')} error={err('date')} />
          <Field label={HOURS} value={f.hours} onChange={set('hours')} error={err('hours')} />
        </div>
        <TextArea
          label={WHAT}
          prose
          minRows={3}
          max={LEARN_LIMITS.what}
          value={f.what}
          onChange={set('what')}
          error={err('what')}
        />
        <Field
          label={LOG_LINK}
          type="url"
          value={f.link}
          onChange={set('link')}
          hint={LOG_LINK_HINT}
          error={err('link')}
        />
        {s.paths.length > 0 && <PathPick s={s} value={f.pathId} onChange={set('pathId')} />}
        <Offer checked={f.offer} onChange={set('offer')} />
      </form>
    </Drawer>
  )
}

/** Add to the log: `open` shows the drawer, `drawer` is it. Saving closes it and says so; focus goes back to the opener. */
export function useAddToLog(s: LearnState, today: string) {
  const [open, setOpen] = useState(false)
  const toast = useToast()
  const drawer = open && (
    <AddToLog
      s={s}
      today={today}
      onClose={() => setOpen(false)}
      onSaved={(offered) => {
        setOpen(false)
        toast.show(offered ? ADDED_OFFERED : ADDED)
      }}
    />
  )
  return {
    open: () => {
      s.dismissSaveError()
      setOpen(true)
    },
    drawer
  }
}
