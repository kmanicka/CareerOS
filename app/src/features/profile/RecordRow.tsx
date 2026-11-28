import { useRef, useState } from 'react'
import type { Rec, Source } from '../../model/types'
import { Button, Entry, Tag } from '../../ui'
import { RecordEditor, type PositionChoice } from './RecordEditor'
import { labelOf, titleOf } from '../../domain/labels'
import { metaOf, valuesOf, type Kind, type Values } from './recordFields'
import { wordsNotInQuote } from './review'
import { BridgeEditor } from './BridgeEditor'
import {
  CONFIRM,
  EDIT,
  REJECT,
  IN_YOUR_WORDS,
  REWORDED,
  SOURCE_SAYS,
  TO_CONFIRM,
  WHERE_FROM,
  YOUR_WORDS,
  describes,
  inYourWordsLabel,
  notInSource,
  plainTitleMeta,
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
  onSave,
  original,
  startBridge,
  onBridge = async () => null,
  onPlainTitle = async () => null
}: {
  rec: Rec
  source?: Source
  positions: PositionChoice[]
  busy: boolean
  onConfirm: () => void
  onReject: () => void
  onSave: (kind: Kind, values: Values) => Promise<boolean>
  /** For "your words": the fact they describe. */
  original?: Rec
  /** Open "Describe in your own words" at once; a string is the job requirement it is for. */
  startBridge?: string | true
  onBridge?: (text: string) => Promise<string | null>
  onPlainTitle?: (text: string) => Promise<string | null>
}) {
  const [editing, setEditing] = useState(false)
  const editButton = useRef<HTMLButtonElement>(null)
  // Closing the editor puts focus back on the Edit button it came from (after it is drawn again).
  const close = () => {
    setEditing(false)
    requestAnimationFrame(() => editButton.current?.focus())
  }
  const [showWhere, setShowWhere] = useState(false)
  const [bridging, setBridging] = useState(!!startBridge)
  const isBridge = rec.kind === 'achievement' && !!rec.bridgeOf
  const canBridge = (rec.kind === 'achievement' || rec.kind === 'position') && !isBridge
  const unreviewed = rec.prov.review === 'unreviewed'
  const changed = unreviewed && !!rec.prov.changed
  const meta = [
    ...metaOf(rec),
    ...(isBridge && original ? [describes(titleOf(original))] : []),
    ...(rec.kind === 'position' && rec.plainTitle ? [plainTitleMeta(rec.plainTitle)] : [])
  ]
  const who = labelOf(rec)
  const extra = changed ? wordsNotInQuote(rec) : []
  return (
    <Entry
      defaultOpen={!!startBridge}
      title={titleOf(rec)}
      marked={unreviewed}
      tags={
        unreviewed ? (
          <>
            <Tag>{TO_CONFIRM}</Tag>
            {changed && <Tag>{REWORDED}</Tag>}
          </>
        ) : isBridge ? (
          <Tag>{YOUR_WORDS}</Tag>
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
      {bridging ? (
        <BridgeEditor
          rec={rec}
          forRequirement={typeof startBridge === 'string' ? startBridge : undefined}
          busy={busy}
          onBridge={onBridge}
          onPlainTitle={onPlainTitle}
          onClose={() => setBridging(false)}
        />
      ) : editing ? (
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
            {canBridge && !unreviewed && (
              <Button variant="ghost" onClick={() => setBridging(true)} aria-label={inYourWordsLabel(who)}>
                {IN_YOUR_WORDS}
              </Button>
            )}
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
