import { useRef, useState } from 'react'
import type { Rec, Source } from '../../model/types'
import { Button, Entry, Tag } from '../../ui'
import { RecordEditor, type PositionChoice } from './RecordEditor'
import { labelOf, titleOf } from '../../domain/labels'
import { metaOf, valuesOf, type Kind, type Values } from './recordFields'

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
  const meta = metaOf(rec)
  const who = labelOf(rec)
  return (
    <Entry
      title={titleOf(rec)}
      marked={unreviewed}
      tags={unreviewed ? <Tag>To confirm</Tag> : undefined}
      meta={meta.length ? meta.map((m, i) => <span key={i}>{m}</span>) : undefined}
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
              <Button variant="primary" disabled={busy} onClick={onConfirm} aria-label={`Confirm ${who}`}>
                Confirm
              </Button>
            )}
            <Button ref={editButton} onClick={() => setEditing(true)} aria-label={`Edit ${who}`}>
              Edit
            </Button>
            <Button
              variant="ghost"
              onClick={() => setShowWhere((s) => !s)}
              aria-expanded={showWhere}
              aria-label={`Where this came from: ${who}`}
            >
              Where this came from
            </Button>
            <span className="spacer" />
            <Button variant="danger" disabled={busy} onClick={onReject} aria-label={`Reject ${who}`}>
              Reject
            </Button>
          </div>
          {showWhere && (
            <div className="where" data-testid="where">
              <div className="hint">From {source?.name ?? 'a source that was removed'}</div>
              <blockquote>{rec.prov.quote}</blockquote>
            </div>
          )}
        </>
      )}
    </Entry>
  )
}
