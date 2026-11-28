import { useState } from 'react'
import type { Rec } from '../../model/types'
import { Button, Field, TextArea } from '../../ui'
import { titleOf } from '../../domain/labels'
import {
  BRIDGE_HINT,
  BRIDGE_LABEL,
  CANCEL,
  FACT_AS_IS,
  PLAIN_TITLE_HINT,
  PLAIN_TITLE_LABEL,
  SAVE,
  bridgeFor
} from './copy'

/**
 * "Your words" for one fact: the fact as it stands beside a box for the person's own wording, and, for a position, its
 * title in plain words. Code checks the words add no figure, name or rank the fact does not have (honesty/bridge.ts).
 */
export function BridgeEditor({
  rec,
  forRequirement,
  busy,
  onBridge,
  onPlainTitle,
  onClose
}: {
  rec: Rec
  /** The job requirement this is written for, from the fit read, shown as a prompt. */
  forRequirement?: string
  busy: boolean
  onBridge: (text: string) => Promise<string | null>
  onPlainTitle: (text: string) => Promise<string | null>
  onClose: () => void
}) {
  const [text, setText] = useState('')
  const [title, setTitle] = useState(rec.kind === 'position' ? (rec.plainTitle ?? '') : '')
  const [problem, setProblem] = useState<string | null>(null)
  const save = async () => {
    let why: string | null = null
    if (rec.kind === 'position' && title !== (rec.plainTitle ?? '')) why = await onPlainTitle(title)
    if (!why && text.trim()) why = await onBridge(text)
    setProblem(why)
    if (!why) onClose()
  }
  return (
    <div className="bridge stack-tight">
      <div className="where">
        <div className="hint">{FACT_AS_IS}</div>
        <blockquote>{titleOf(rec)}</blockquote>
      </div>
      {forRequirement && <p className="hint">{bridgeFor(forRequirement)}</p>}
      {rec.kind === 'position' && (
        <Field label={PLAIN_TITLE_LABEL} value={title} onChange={setTitle} hint={PLAIN_TITLE_HINT} />
      )}
      <TextArea label={BRIDGE_LABEL} minRows={2} value={text} onChange={setText} hint={BRIDGE_HINT} />
      {problem && (
        <p className="hint" role="alert">
          {problem}
        </p>
      )}
      <div className="row-start">
        <Button variant="primary" disabled={busy} onClick={() => void save()}>
          {SAVE}
        </Button>
        <Button onClick={onClose}>{CANCEL}</Button>
      </div>
    </div>
  )
}
