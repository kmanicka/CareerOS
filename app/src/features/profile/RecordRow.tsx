import { useRef, useState } from 'react'
import type { Rec, Source } from '../../model/types'
import { Button, Entry, Tag } from '../../ui'
import { RecordEditor, type PositionChoice } from './RecordEditor'
import { labelOf, titleOf } from '../../domain/labels'
import { metaOf, valuesOf, type Kind, type Values } from './recordFields'
import { wordsNotInQuote } from './review'
import {
  CONFIRM,
  EDIT,
  REJECT,
  REWORDED,
  SOURCE_SAYS,
  TO_CONFIRM,
  WHERE_FROM,
  notInSource,
  confirmLabel,
  editLabel,
  fromSource,
  rejectLabel,
  whereFromLabel
} from './copy'

export function RecordRow({
  rec,
  source,
  positions,
  busy,
  onConfirm,
  onReject,
  onSave
}: {
  rec: Rec
  source?: Source
  positions: PositionChoice[]
  busy: boolean
  onConfirm: () => void
  onReject: () => void
  onSave: (kind: Kind, values: Values) => Promise<boolean>
}) {
  const [editing, setEditing] = useState(false)
  const editButton = useRef<HTMLButtonElement>(null)
  // Closing the editor puts focus back on the Edit button it came from (after it is drawn again).
  const close = () => {
    setEditing(false)
    requestAnimationFrame(() => editButton.current?.focus())
  }
  const [showWhere, setShowWhere] = useState(false)
  const unreviewed = rec.prov.review === 'unreviewed'
  const changed = unreviewed && !!rec.prov.changed
  const meta = metaOf(rec)
  const who = labelOf(rec)
  const extra = changed ? wordsNotInQuote(rec) : []
  return (
    <Entry
      title={titleOf(rec)}
      marked={unreviewed}
      tags={
        unreviewed ? (
          <>
            <Tag>{TO_CONFIRM}</Tag>
            {changed && <Tag>{REWORDED}</Tag>}
          </>
        ) : undefined
      }
      meta={meta.length ? meta.map((m, i) => <span key={i}>{m}</span>) : undefined}
      aside={
        unreviewed ? (
          // A fact that is not confirmed shows its source words right away, so it can be checked without opening it.
          <div className="where" data-testid="source-words">
            <div className="hint">
              <span>{SOURCE_SAYS}</span> · <span>{fromSource(source?.name)}</span>
            </div>
            <blockquote>{rec.prov.quote}</blockquote>
            {extra.length > 0 && <div className="hint">{notInSource(extra.join(', '))}</div>}
          </div>
        ) : undefined
      }
    >
      {editing ? (
        <RecordEditor
          kind={rec.kind}
          initial={valuesOf(rec)}
          positions={positions}
          onCancel={close}
          onSave={async (k, v) => {
            if (await onSave(k, v)) close()
          }}
        />
      ) : (
        <>
          <div className="row-start">
            {unreviewed && (
              <Button variant="primary" disabled={busy} onClick={onConfirm} aria-label={confirmLabel(who)}>
                {CONFIRM}
              </Button>
            )}
            <Button ref={editButton} onClick={() => setEditing(true)} aria-label={editLabel(who)}>
              {EDIT}
            </Button>
            {!unreviewed && (
              <Button
                variant="ghost"
                onClick={() => setShowWhere((s) => !s)}
                aria-expanded={showWhere}
                aria-label={whereFromLabel(who)}
              >
                {WHERE_FROM}
              </Button>
            )}
            <span className="spacer" />
            <Button variant="danger" disabled={busy} onClick={onReject} aria-label={rejectLabel(who)}>
              {REJECT}
            </Button>
          </div>
          {showWhere && !unreviewed && (
            <div className="where" data-testid="where">
              <div className="hint">{fromSource(source?.name)}</div>
              <blockquote>{rec.prov.quote}</blockquote>
            </div>
          )}
        </>
      )}
    </Entry>
  )
}
