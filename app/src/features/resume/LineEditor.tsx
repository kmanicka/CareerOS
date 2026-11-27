import { useRef, useState } from 'react'
import { wordsFor, type ArrLine } from '../../export/resumeModel'
import type { Id, Rec } from '../../model/types'
import { Button, TextArea, Tag } from '../../ui'
import { KIND_LABEL, labelOf } from '../profile/recordFields'

/** Read out for a line with the margin mark: it rests on a fact the person has not confirmed. */
export const NOT_CONFIRMED_LINE = "Rests on a fact you haven't confirmed."
const REVIEW_WORDS = { confirmed: 'Confirmed', unreviewed: 'Not confirmed yet', rejected: 'Rejected' } as const
const snippet = (t: string) => (t.length > 60 ? `${t.slice(0, 59)}…` : t)

/** The records a line rests on, each with its review state and a way to confirm it. */
function Basis({
  ids,
  records,
  busy,
  onConfirm
}: {
  ids: Id[]
  records: Rec[]
  busy: boolean
  onConfirm: (id: Id) => void
}) {
  return (
    <ul className="plain-list resume-basis" aria-label="What this line rests on">
      {ids.map((id) => {
        const r = records.find((x) => x.id === id)
        if (!r)
          return (
            <li key={id}>
              <span>A record that is no longer in your profile</span>
            </li>
          )
        return (
          <li key={id}>
            <span>
              {KIND_LABEL[r.kind]}: {labelOf(r)}
            </span>{' '}
            <Tag>{REVIEW_WORDS[r.prov.review]}</Tag>
            {r.prov.review === 'unreviewed' && (
              <Button variant="ghost" disabled={busy} onClick={() => onConfirm(id)}>
                Confirm
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** One resume line: its words, what it rests on when clicked, and edit, move and remove. Headings are not here: they come from the profile. */
export function LineEditor({
  item,
  records,
  editable,
  first,
  last,
  busy,
  onEdit,
  onRemove,
  onMove,
  onConfirm
}: {
  item: ArrLine
  records: Rec[]
  editable: boolean
  first: boolean
  last: boolean
  busy: boolean
  onEdit: (text: string) => Promise<string | null>
  onRemove: () => void
  onMove: (dir: 'up' | 'down') => void
  onConfirm: (recordId: Id) => void
}) {
  const { line, problem, term, generated } = item
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(line.text)
  const [why, setWhy] = useState<string | null>(null)
  const checking = useRef(false)

  const startEdit = () => {
    setDraft(line.text)
    setWhy(null)
    setEditing(true)
  }
  const changeBack = () => {
    setDraft(line.text)
    setWhy(null)
    setEditing(false)
  }
  async function commit() {
    if (checking.current) return
    if (draft.trim() === line.text) {
      changeBack()
      return
    }
    checking.current = true
    try {
      const reason = await onEdit(draft)
      if (reason) setWhy(reason)
      else {
        setWhy(null)
        setEditing(false)
      }
    } finally {
      checking.current = false
    }
  }

  return (
    <li
      className={['rline', problem ? 'stale' : '', line.needsConfirm && !problem ? 'marked' : '']
        .filter(Boolean)
        .join(' ')}
    >
      {editing ? (
        <div
          className="rline-edit"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) void commit()
          }}
        >
          <TextArea
            label="Edit this line"
            value={draft}
            onChange={(v) => {
              setDraft(v)
              setWhy(null)
            }}
            minRows={2}
          />
          {why && (
            <p className="problem" role="alert">
              {why}
            </p>
          )}
          <div className="row-start">
            <Button variant="primary" onClick={() => void commit()}>
              Done
            </Button>
            <Button variant="ghost" onClick={changeBack}>
              Change it back
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="rline-main">
            <button type="button" className="rline-text" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
              {line.text}
            </button>
            {line.needsConfirm && <span className="sr-only">{NOT_CONFIRMED_LINE}</span>}
            {problem && <Tag tone="del">Not in the download</Tag>}
          </div>
          {problem && <p className="hint">{wordsFor(problem, term)}</p>}
          {open && <Basis ids={line.restsOn} records={records} busy={busy} onConfirm={onConfirm} />}
          {!generated && (
            <div className="rline-actions">
              {editable && (
                <Button
                  variant="ghost"
                  disabled={busy || !!problem}
                  aria-label={`Edit: ${snippet(line.text)}`}
                  onClick={startEdit}
                >
                  Edit
                </Button>
              )}
              <Button
                variant="ghost"
                disabled={busy || first}
                aria-label={`Move up: ${snippet(line.text)}`}
                onClick={() => onMove('up')}
              >
                Move up
              </Button>
              <Button
                variant="ghost"
                disabled={busy || last}
                aria-label={`Move down: ${snippet(line.text)}`}
                onClick={() => onMove('down')}
              >
                Move down
              </Button>
              <Button variant="ghost" disabled={busy} aria-label={`Remove: ${snippet(line.text)}`} onClick={onRemove}>
                Remove
              </Button>
            </div>
          )}
        </>
      )}
    </li>
  )
}
