import { useEffect, useId, useState } from 'react'
import { X } from 'lucide-react'
import { EVENT_GOING, EVENT_KINDS, type Contact, type Id, type NetworkEvent } from '../../model/types'
import { NETWORK_LIMITS } from '../../runtime/limits'
import { Banner, Button, ChoicePills, Drawer, Field, Select, focusSoon, useToast } from '../../ui'
import {
  ADD_AN_EVENT,
  ADD_EVENT,
  CANCEL,
  DATE,
  DATE_OPTIONAL,
  EVENT_KIND,
  EVENT_KIND_WORDS,
  EVENT_NEEDS_DATE,
  EVENT_NEEDS_NAME,
  FOLLOW_UP_FULL,
  FOLLOW_UP_HINT,
  FOLLOW_UP_WITH,
  GOING_WORDS,
  HOST_FIELD,
  HOST_HINT,
  HOST_PLACEHOLDER,
  LINK_FIELD,
  LINK_HTTPS,
  NAME,
  REMOVE_EVENT,
  SAVE,
  TIME_FIELD,
  UNDO,
  UNTIL_BEFORE,
  UNTIL_FIELD,
  YOU,
  YOUR_CONTACTS,
  editEvent,
  eventRemoved,
  noContactMatches,
  removePerson,
  roleAt
} from './copy'
import { contactMatches, eventFormOf, type EventForm as Form, type EventProblem } from './events'
import type { NetworkState } from './networkStore'

const kindOf = (words: string) => EVENT_KINDS.find((k) => EVENT_KIND_WORDS[k] === words) ?? 'other'

/**
 * Add an event, or edit one (docs/design/2.5/network-import.html state 2): name, kind, day and time, the last day,
 * link, host, whether the person is going or went, and who to follow up with, picked from their contacts only. What's
 * wrong is said under its field, marked and focused. `event` without an id is a new one already filled in.
 */
function EventForm({
  event,
  contacts,
  busy,
  error,
  onSave,
  onRemove,
  onClose
}: {
  event: Partial<NetworkEvent>
  contacts: Contact[]
  busy: boolean
  error: string | null
  onSave: (f: Form) => Promise<EventProblem | null>
  onRemove: () => void
  onClose: () => void
}) {
  const [f, setF] = useState(() => eventFormOf(event))
  const [problem, setProblem] = useState<EventProblem | null>(null)
  const formId = `event-form-${event.id ?? 'new'}`
  useEffect(() => focusSoon(() => document.querySelector<HTMLElement>(`#${formId} input`)), []) // eslint-disable-line react-hooks/exhaustive-deps
  const set =
    <K extends keyof Form>(k: K) =>
    (v: Form[K]) =>
      setF((x) => ({ ...x, [k]: v }))
  const submit = async () => {
    const p = await onSave(f)
    setProblem(p)
    if (p) focusSoon(() => document.querySelector<HTMLElement>(`#${formId} [aria-invalid="true"]`))
  }
  const says = (p: EventProblem, words: string) => (problem === p ? words : undefined)
  return (
    <Drawer
      title={event.id ? editEvent(event.name ?? '') : ADD_AN_EVENT}
      onClose={onClose}
      footer={
        <>
          {error && <Banner tone="error">{error}</Banner>}
          <div className="ui-actions">
            <Button type="submit" variant="primary" form={formId} disabled={busy}>
              {event.id ? SAVE : ADD_EVENT}
            </Button>
            <Button onClick={onClose}>{CANCEL}</Button>
            {event.id && (
              <Button variant="danger" disabled={busy} onClick={onRemove}>
                {REMOVE_EVENT}
              </Button>
            )}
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
        <Field label={NAME} value={f.name} onChange={set('name')} error={says('name', EVENT_NEEDS_NAME)} />
        <Select
          label={EVENT_KIND}
          value={EVENT_KIND_WORDS[f.kind]}
          placeholder={null}
          options={EVENT_KINDS.map((k) => EVENT_KIND_WORDS[k])}
          onChange={(v) => set('kind')(kindOf(v))}
        />
        <div className="net-form-pair">
          <Field
            label={f.kind === 'community' ? DATE_OPTIONAL : DATE}
            type="date"
            value={f.date}
            onChange={set('date')}
            error={says('date', EVENT_NEEDS_DATE)}
          />
          <Field label={TIME_FIELD} type="time" value={f.time} onChange={set('time')} />
        </div>
        <Field
          label={UNTIL_FIELD}
          type="date"
          value={f.until}
          onChange={set('until')}
          error={says('until', UNTIL_BEFORE)}
        />
        <Field
          label={LINK_FIELD}
          type="url"
          value={f.link}
          placeholder="https://"
          onChange={set('link')}
          error={says('link', LINK_HTTPS)}
        />
        <Field
          label={HOST_FIELD}
          value={f.host}
          placeholder={HOST_PLACEHOLDER}
          hint={HOST_HINT}
          max={NETWORK_LIMITS.eventHost}
          onChange={set('host')}
        />
        <ChoicePills
          legend={YOU}
          options={EVENT_GOING.map((g) => ({ id: g, label: GOING_WORDS[g] }))}
          value={f.going}
          onChange={set('going')}
        />
        <PeoplePicker contacts={contacts} picked={f.followUp} onChange={set('followUp')} />
      </form>
    </Drawer>
  )
}

/**
 * Follow up with: the people picked, each a tag with Remove, then a combobox over the person's contacts only (by name
 * or company). Arrow keys move through the matches, Enter picks one, Escape clears what was typed.
 */
function PeoplePicker({
  contacts,
  picked,
  onChange
}: {
  contacts: Contact[]
  picked: Id[]
  onChange: (ids: Id[]) => void
}) {
  const [typed, setTyped] = useState('')
  const [active, setActive] = useState(0)
  const id = useId()
  const [inputId, listId, hintId] = [`${id}in`, `${id}list`, `${id}hint`]
  const matches = contactMatches(contacts, typed, picked)
  const open = matches.length > 0
  const full = picked.length >= NETWORK_LIMITS.followUp
  const pick = (c: Contact) => {
    onChange([...picked, c.id])
    setTyped('')
    setActive(0)
  }
  const people = picked.flatMap((p) => contacts.filter((c) => c.id === p))
  return (
    <div className="field net-picker">
      <div className="label-row">
        <label htmlFor={inputId}>{FOLLOW_UP_WITH}</label>
      </div>
      {people.length > 0 && (
        <ul className="net-tag-input">
          {people.map((c) => (
            <li key={c.id} className="tag">
              {c.name}
              <button
                type="button"
                className="net-tag-remove"
                aria-label={removePerson(c.name)}
                onClick={() => {
                  onChange(picked.filter((x) => x !== c.id))
                  focusSoon(() => document.getElementById(inputId))
                }}
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={inputId}
        className="input"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-describedby={hintId}
        value={typed}
        disabled={full}
        onChange={(e) => {
          setTyped(e.target.value)
          setActive(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            if (open) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length)
          } else if (e.key === 'Enter') {
            e.preventDefault()
            if (open) pick(matches[Math.min(active, matches.length - 1)])
          } else if (e.key === 'Escape' && typed) {
            e.stopPropagation()
            setTyped('')
          }
        }}
      />
      {open && (
        <div className="net-options" role="listbox" id={listId} aria-label={YOUR_CONTACTS}>
          {matches.map((c, i) => (
            <div
              key={c.id}
              id={`${listId}-${i}`}
              role="option"
              tabIndex={-1}
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(c)}
            >
              {c.name} <span className="net-sub">{roleAt(c.role, c.company)}</span>
            </div>
          ))}
        </div>
      )}
      {typed.trim() && !open && (
        <p className="hint" role="status">
          {noContactMatches(typed)}
        </p>
      )}
      <p className="hint" id={hintId}>
        {full ? FOLLOW_UP_FULL : FOLLOW_UP_HINT}
      </p>
    </div>
  )
}

/**
 * Add or edit an event: `open` shows the drawer (an event to edit, one filled in to add, or nothing for a new one),
 * `drawer` is it. Saving closes it; Remove says so with Undo, which puts focus on the event's name again. `onAdded` hears
 * the id of a new event once it is saved (From Claude, #534).
 */
export function useEvent(s: NetworkState, onAdded?: (id: Id) => void) {
  const [event, setEvent] = useState<Partial<NetworkEvent> | null>(null)
  const toast = useToast()
  const drawer = event && (
    <EventForm
      event={event}
      contacts={s.contacts}
      busy={s.busy}
      error={s.saveError}
      onClose={() => setEvent(null)}
      onSave={async (f) => {
        const r = await s.saveEvent(f, event.id)
        if (r && 'problem' in r) return r.problem
        // Closing gives focus back to what opened the drawer: Add an event, or the event's name.
        if (r) {
          setEvent(null)
          if (!event.id) onAdded?.(r.id)
        }
        return null
      }}
      onRemove={async () => {
        const gone = event.id ? await s.removeEvent(event.id) : null
        if (!gone) return
        setEvent(null)
        toast.show(eventRemoved(gone.name), {
          label: UNDO,
          run: () => void s.putBackEvent(gone),
          focus: () => document.querySelector<HTMLElement>(`[data-event="${gone.id}"]`)
        })
      }}
    />
  )
  const open = (e: Partial<NetworkEvent> = {}) => {
    s.dismissSaveError()
    setEvent(e)
  }
  return { open, drawer }
}
