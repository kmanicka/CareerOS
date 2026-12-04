import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { HOW_KNOWN } from '../../domain/contacts'
import { titleOf } from '../../domain/targets'
import { RELATIONSHIPS, WARMTHS, type Contact, type Id, type Relationship, type Target } from '../../model/types'
import { NETWORK_LIMITS } from '../../runtime/limits'
import { Button, Checklist, ChoicePills, Drawer, Field, Select, TextArea, focusSoon } from '../../ui'
import { NEVER_TO_CLAUDE, PRIVATE_NOTE } from '../messages'
import {
  ADD,
  ADD_CONTACT,
  BY,
  CANCEL,
  COMPANY,
  FORM_LINE,
  HOW,
  LAST_CONTACT_FIELD,
  LINKED_JOBS,
  LINK_NEEDS_COMPANY,
  NAME,
  NEEDS_NAME,
  NEEDS_STEP,
  NEXT_STEP_FIELD,
  NEXT_STEP_PLACEHOLDER,
  RELATIONSHIP,
  RELATIONSHIP_WORDS,
  ROLE,
  SAVE,
  TAGS_FIELD,
  TAG_PLACEHOLDER,
  WARMTH,
  WARMTH_WORDS,
  editTitle,
  needsCompany,
  noJobsToLink,
  removeTag,
  tagCount
} from './copy'
import { addTag, formOf, jobsAt, type ContactForm as Form, type Problem } from './network'

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? ''
const relationshipOf = (words: string) =>
  RELATIONSHIPS.find((r) => RELATIONSHIP_WORDS[r] === words) ?? ('' as Relationship | '')

/**
 * Add a contact, or Edit one (docs/design/2.5/network.html, state 7): every field of PRD v2.5 7.1. A missing name or
 * company is said in place, with the field marked. Linked jobs are the saved jobs at the company typed. Tags are the
 * person's own, up to five. The private note says it never goes to Claude.
 */
export function ContactForm({
  contact,
  targets,
  spellings,
  busy,
  onSave,
  onClose
}: {
  /** The contact to edit; none for a new one. */
  contact?: Contact
  targets: Target[]
  spellings: string[][]
  busy: boolean
  /** Saves the form: what's missing, or null once saved (the drawer then closes). */
  onSave: (f: Form) => Promise<Problem | null>
  onClose: () => void
}) {
  const [f, setF] = useState(() => formOf(contact))
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState<Problem | null>(null)
  const formId = contact ? `contact-form-${contact.id}` : 'contact-form-new'
  // The drawer starts at its Close button; the form starts at Name.
  useEffect(() => focusSoon(() => document.querySelector<HTMLElement>(`#${formId} input`)), []) // eslint-disable-line react-hooks/exhaustive-deps
  const set =
    <K extends keyof Form>(k: K) =>
    (v: Form[K]) =>
      setF((x) => ({ ...x, [k]: v }))
  const linkable = jobsAt(f.company, targets, spellings)
  const takeTag = () => {
    setF((x) => ({ ...x, tags: addTag(x.tags, typed) }))
    setTyped('')
  }
  const submit = async () => {
    const pending = typed.trim() ? addTag(f.tags, typed) : f.tags
    const p = await onSave({ ...f, tags: pending })
    setProblem(p)
    // Focus goes to the field that says what's missing.
    if (p) focusSoon(() => document.querySelector<HTMLElement>(`#${formId} [aria-invalid="true"]`))
  }
  return (
    <Drawer
      title={contact ? editTitle(contact.name) : ADD_CONTACT}
      onClose={onClose}
      footer={
        <div className="ui-actions">
          <Button type="submit" variant="primary" form={formId} disabled={busy}>
            {contact ? SAVE : ADD}
          </Button>
          <Button onClick={onClose}>{CANCEL}</Button>
        </div>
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
        <p className="net-sub">{FORM_LINE}</p>
        <Field label={NAME} value={f.name} onChange={set('name')} error={problem === 'name' ? NEEDS_NAME : undefined} />
        <Field
          label={COMPANY}
          value={f.company}
          onChange={set('company')}
          error={problem === 'company' ? needsCompany(firstName(f.name)) : undefined}
        />
        <Field label={ROLE} value={f.role} onChange={set('role')} />
        <div className="net-form-pair">
          <Select label={HOW} value={f.how} options={[...HOW_KNOWN]} onChange={set('how')} />
          <Select
            label={RELATIONSHIP}
            value={f.relationship ? RELATIONSHIP_WORDS[f.relationship] : ''}
            options={RELATIONSHIPS.map((r) => RELATIONSHIP_WORDS[r])}
            onChange={(v) => set('relationship')(relationshipOf(v))}
          />
        </div>
        <ChoicePills
          legend={WARMTH}
          options={WARMTHS.map((w) => ({ id: w, label: WARMTH_WORDS[w] }))}
          value={f.warmth}
          onChange={set('warmth')}
        />
        <Field label={LAST_CONTACT_FIELD} type="date" value={f.lastContact} onChange={set('lastContact')} />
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
        <div className="field">
          <span className="flabel">{LINKED_JOBS}</span>
          {!f.company.trim() ? (
            <p className="hint">{LINK_NEEDS_COMPANY}</p>
          ) : linkable.length === 0 ? (
            <p className="hint">{noJobsToLink(f.company.trim())}</p>
          ) : (
            <Checklist
              label={LINKED_JOBS}
              items={linkable.map((t) => ({ id: t.id, label: titleOf(t), checked: f.targetIds.includes(t.id) }))}
              onChange={(id: Id, on) =>
                set('targetIds')(on ? [...f.targetIds, id] : f.targetIds.filter((x) => x !== id))
              }
            />
          )}
        </div>
        <TagsField
          tags={f.tags}
          typed={typed}
          onType={setTyped}
          onAdd={takeTag}
          onRemove={(t) => set('tags')(f.tags.filter((x) => x !== t))}
        />
        <TextArea label={PRIVATE_NOTE} hint={NEVER_TO_CLAUDE} minRows={2} value={f.note} onChange={set('note')} />
      </form>
    </Drawer>
  )
}

/** The person's own tags: each with Remove, then a box where Enter adds one. */
function TagsField({
  tags,
  typed,
  onType,
  onAdd,
  onRemove
}: {
  tags: string[]
  typed: string
  onType: (v: string) => void
  onAdd: () => void
  onRemove: (t: string) => void
}) {
  const full = tags.length >= NETWORK_LIMITS.tags
  return (
    <div className="field">
      <div className="label-row">
        <label htmlFor="net-tag">{TAGS_FIELD}</label>
        <span className="meta">{tagCount(tags.length)}</span>
      </div>
      {tags.length > 0 && (
        <ul className="net-tag-input">
          {tags.map((t) => (
            <li key={t} className="tag">
              {t}
              <button
                type="button"
                className="net-tag-remove"
                aria-label={removeTag(t)}
                onClick={() => {
                  onRemove(t)
                  focusSoon(() => document.getElementById('net-tag'))
                }}
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id="net-tag"
        className="input"
        value={typed}
        disabled={full}
        placeholder={TAG_PLACEHOLDER}
        maxLength={NETWORK_LIMITS.tag}
        onChange={(e) => onType(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          onAdd()
        }}
      />
    </div>
  )
}
