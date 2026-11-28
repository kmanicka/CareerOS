import { useRef, useState } from 'react'
import { wordsFor, type ArrLine } from '../../export/resumeModel'
import type { Id, Rec } from '../../model/types'
import { Button, TextArea, Tag } from '../../ui'
import { KIND_LABEL, labelOf } from '../../domain/labels'
import { RECORD_GONE, REVIEW_WORDS, YOUR_WORDS } from '../messages'
import {
  CHANGE_BACK,
  CONFIRM,
  DONE,
  EDIT,
  EDIT_THIS_LINE,
  LINE_RESTS_ON,
  MOVE_DOWN,
  MOVE_UP,
  NOT_CONFIRMED_LINE,
  NOT_IN_DOWNLOAD,
  REMOVE,
  actionOn
} from './copy'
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
    <ul className="plain-list resume-basis" aria-label={LINE_RESTS_ON}>
      {ids.map((id) => {
        const r = records.find((x) => x.id === id)
        if (!r)
          return (
            <li key={id}>
              <span>{RECORD_GONE}</span>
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
                {CONFIRM}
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
            label={EDIT_THIS_LINE}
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
              {DONE}
            </Button>
            <Button variant="ghost" onClick={changeBack}>
              {CHANGE_BACK}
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
            {problem && <Tag tone="del">{NOT_IN_DOWNLOAD}</Tag>}
            {line.restsOn.some((id) => records.find((r) => r.id === id && r.kind === 'achievement' && r.bridgeOf)) && (
              <Tag>{YOUR_WORDS}</Tag>
            )}
          </div>
          {problem && <p className="hint">{wordsFor(problem, term)}</p>}
          {open && <Basis ids={line.restsOn} records={records} busy={busy} onConfirm={onConfirm} />}
          {!generated && (
            <div className="rline-actions">
              {editable && (
                <Button
                  variant="ghost"
                  disabled={busy || !!problem}
                  aria-label={actionOn(EDIT, snippet(line.text))}
                  onClick={startEdit}
                >
                  {EDIT}
                </Button>
              )}
              <Button
                variant="ghost"
                disabled={busy || first}
                aria-label={actionOn(MOVE_UP, snippet(line.text))}
                onClick={() => onMove('up')}
              >
                {MOVE_UP}
              </Button>
              <Button
                variant="ghost"
                disabled={busy || last}
                aria-label={actionOn(MOVE_DOWN, snippet(line.text))}
                onClick={() => onMove('down')}
              >
                {MOVE_DOWN}
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                aria-label={actionOn(REMOVE, snippet(line.text))}
                onClick={onRemove}
              >
                {REMOVE}
              </Button>
            </div>
          )}
        </>
      )}
    </li>
  )
}
