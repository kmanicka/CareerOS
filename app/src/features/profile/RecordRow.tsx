import { useState } from 'react'
import type { Rec, Source } from '../../model/types'
import { Button, Entry, Tag } from '../../ui'
import { RecordEditor, type PositionChoice } from './RecordEditor'
import { metaOf, titleOf, valuesOf, type Kind, type Values } from './recordFields'

export function RecordRow({
  rec, source, positions, busy, onConfirm, onReject, onSave
}: {
  rec: Rec
  source?: Source
  positions: PositionChoice[]
  busy: boolean
  onConfirm: () => void
  onReject: () => void
  onSave: (kind: Kind, values: Values) => void
}) {
  const [editing, setEditing] = useState(false)
  const [showWhere, setShowWhere] = useState(false)
  const unreviewed = rec.prov.review === 'unreviewed'
  const meta = metaOf(rec)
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
          onCancel={() => setEditing(false)}
          onSave={(k, v) => { setEditing(false); onSave(k, v) }}
        />
      ) : (
        <>
          <div className="row-start">
            {unreviewed && <Button variant="primary" disabled={busy} onClick={onConfirm}>Confirm</Button>}
            <Button onClick={() => setEditing(true)}>Edit</Button>
            <Button variant="ghost" onClick={() => setShowWhere((s) => !s)} aria-expanded={showWhere}>Where this came from</Button>
            <span className="spacer" />
            <Button variant="danger" disabled={busy} onClick={onReject}>Reject</Button>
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
