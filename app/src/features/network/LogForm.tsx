import { useEffect, useState } from 'react'
import { INTERACTION_KINDS, type Contact, type InteractionKind } from '../../model/types'
import type { Logged } from '../../model/network'
import { NETWORK_LIMITS } from '../../runtime/limits'
import { Banner, Button, ChoicePills, Drawer, Field, TextArea, focusSoon, useToast } from '../../ui'
import {
  BY,
  CANCEL,
  KIND_WORDS,
  LOG_NOTE_HINT,
  NEEDS_DATE,
  NEEDS_KIND,
  NEEDS_STEP,
  NEXT_STEP_FIELD,
  NEXT_STEP_PLACEHOLDER,
  NOTE_TOO_LONG,
  SAVE_TO_LOG,
  SHORT_NOTE,
  WHAT_HAPPENED,
  UNDO,
  WHEN,
  keepsLast,
  logWith,
  logged,
  setsLast
} from './copy'
import { logFormOf, type LogForm as Form, type LogProblem } from './network'
import type { NetworkState } from './networkStore'

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name

/**
 * Log an interaction (PRD v2.5 7.2, docs/design/2.5/network.html state 6): what happened as one of six choice pills,
 * the day (today to start with), an optional short note that is never sent to Claude, and the next step, which can be
 * changed while here. The foot says what saving does to Last contact.
 */
function LogForm({
  contact,
  today,
  kind,
  busy,
  error,
  onSave,
  onClose
}: {
  contact: Contact
  /** 'YYYY-MM-DD'. */
  today: string
  /** What happened, already picked (Done on a This week step, #526). */
  kind?: InteractionKind
  busy: boolean
  /** Why the last save failed (the store's words), said in the drawer so it is seen. */
  error: string | null
  /** Saves the form: what's wrong, or null once saved or failed (the drawer closes only once saved). */
  onSave: (f: Form) => Promise<LogProblem | null>
  onClose: () => void
}) {
  const [f, setF] = useState(() => logFormOf(contact, today, kind))
  const [problem, setProblem] = useState<LogProblem | null>(null)
  const formId = `log-form-${contact.id}`
  // The drawer starts at its Close button; the form starts at what happened.
  useEffect(() => focusSoon(() => document.querySelector<HTMLElement>(`#${formId} input`)), []) // eslint-disable-line react-hooks/exhaustive-deps
  const set =
    <K extends keyof Form>(k: K) =>
    (v: Form[K]) =>
      setF((x) => ({ ...x, [k]: v }))
  const first = firstName(contact.name)
  const day = /^\d{4}-\d{2}-\d{2}$/.test(f.date) && f.date <= today ? f.date : ''
  const later = day && (!contact.lastContact || day > contact.lastContact)
  const submit = async () => {
    const p = await onSave(f)
    setProblem(p)
    if (p) focusSoon(() => document.querySelector<HTMLElement>(`#${formId} [aria-invalid="true"]`))
  }
  return (
    <Drawer
      title={logWith(contact.name)}
      onClose={onClose}
      footer={
        <>
          {error && <Banner tone="error">{error}</Banner>}
          {day && (
            <p className="net-sub">
              {later ? setsLast(first, day, today) : keepsLast(first, contact.lastContact!, today)}
            </p>
          )}
          <div className="ui-actions">
            <Button type="submit" variant="primary" form={formId} disabled={busy}>
              {SAVE_TO_LOG}
            </Button>
            <Button onClick={onClose}>{CANCEL}</Button>
          </div>
        </>
      }
    >
      <form
        id={formId}
        className="net-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <ChoicePills
          legend={WHAT_HAPPENED}
          options={INTERACTION_KINDS.map((k) => ({ id: k, label: KIND_WORDS[k] }))}
          value={f.kind}
          onChange={set('kind')}
          error={problem === 'kind' ? NEEDS_KIND : undefined}
        />
        <Field
          label={WHEN}
          type="date"
          value={f.date}
          onChange={set('date')}
          error={problem === 'date' ? NEEDS_DATE : undefined}
        />
        <TextArea
          label={SHORT_NOTE}
          hint={LOG_NOTE_HINT}
          minRows={2}
          max={NETWORK_LIMITS.interactionNote}
          value={f.note}
          onChange={set('note')}
          error={problem === 'note' ? NOTE_TOO_LONG : undefined}
        />
        <div className="net-form-pair is-step">
          <Field
            label={NEXT_STEP_FIELD}
            value={f.nextStep}
            placeholder={NEXT_STEP_PLACEHOLDER}
            max={NETWORK_LIMITS.nextStep}
            onChange={set('nextStep')}
            error={problem === 'step' ? NEEDS_STEP : undefined}
          />
          <Field label={BY} type="date" value={f.nextDue} onChange={set('nextDue')} />
        </div>
      </form>
    </Drawer>
  )
}

/**
 * Log an interaction, from a contact's page or a row of Due this week: `open` shows the drawer for a contact, `drawer`
 * is it. Saving closes it and says what was logged, with Undo; focus then goes back to what opened it.
 */
export function useLog(s: NetworkState, today: string) {
  const [open, setOpen] = useState<{
    c: Contact
    from: Element | null
    kind?: InteractionKind
    after?: (logged: Logged) => void
  } | null>(null)
  const toast = useToast()
  const drawer = open && (
    <LogForm
      contact={open.c}
      today={today}
      kind={open.kind}
      busy={s.busy}
      error={s.saveError}
      onClose={() => setOpen(null)}
      onSave={async (f) => {
        const r = await s.log(open.c.id, f, today)
        if (r && 'problem' in r) return r.problem
        if (r) {
          setOpen(null)
          // Done on a This week step shows what was logged in its place, with Undo there (#526).
          if (open.after) {
            open.after(r.logged)
            return null
          }
          const { line } = r.logged
          const from = open.from instanceof HTMLElement ? open.from : null
          toast.show(logged(open.c.name, line.kind, line.date, today), {
            label: UNDO,
            run: () => void s.unlog(r.logged),
            focus: () => from
          })
        }
        return null
      }}
    />
  )
  /** Opens the drawer for a contact; from Done on a This week step, with what happened picked and what to do once logged. */
  const show = (c: Contact, kind?: InteractionKind, after?: (logged: Logged) => void) => {
    s.dismissSaveError()
    setOpen({ c, from: document.activeElement, kind, after })
  }
  return { open: show, drawer }
}
