import { useMemo, useState } from 'react'
import type { Runtime } from '../../runtime/types'
import { Banner, Button, TextArea } from '../../ui'
import { buildIssue, type FeedbackKind } from './issueUrl'
import {
  CUT_NOTE,
  DIAGNOSTICS_NOTE,
  INTRO,
  KIND_LABELS,
  KIND_LEGEND,
  NEEDS_ACCOUNT,
  NOTE_LABEL,
  OPEN_GITHUB,
  OPENED,
  PREVIEW_EMPTY,
  PREVIEW_HEADING,
  PUBLIC_WARNING,
  WRITE_ANOTHER
} from './copy'
import './feedback.css'

const KINDS: { id: FeedbackKind; label: string }[] = (['idea', 'problem', 'praise'] as const).map((id) => ({
  id,
  label: KIND_LABELS[id]
}))

/**
 * A note for the maker, sent as a pre-filled GitHub issue: the Feedback section of Settings (D9). It is given the
 * runtime only, so it cannot read any career data.
 */
export function FeedbackForm({ rt }: { rt: Runtime }) {
  const [kind, setKind] = useState<FeedbackKind>('problem')
  const [text, setText] = useState('')
  const [opened, setOpened] = useState(false)
  const where = rt.kind === 'local' ? 'local' : 'artifact'
  const empty = text.trim() === ''
  const draft = useMemo(() => buildIssue({ kind, text, version: __APP_VERSION__, where }), [kind, text, where])
  // The preview is read back out of the address itself, so what is shown cannot differ from what is sent.
  const shown = useMemo(() => {
    const p = new URL(draft.url).searchParams
    return { title: p.get('title') ?? '', body: p.get('body') ?? '' }
  }, [draft.url])

  return (
    <div className="feedback">
      <p className="hint">{INTRO}</p>
      <fieldset className="fb-kinds">
        <legend>{KIND_LEGEND}</legend>
        {KINDS.map((k) => (
          <label key={k.id} className="fb-kind">
            <input
              type="radio"
              name="kind"
              checked={kind === k.id}
              onChange={() => {
                setKind(k.id)
                setOpened(false)
              }}
            />
            {k.label}
          </label>
        ))}
      </fieldset>
      <TextArea
        label={NOTE_LABEL}
        value={text}
        onChange={(v) => {
          setText(v)
          setOpened(false)
        }}
        minRows={5}
      />
      {(text.length > 3600 || draft.cut) && <p className="hint">{CUT_NOTE}</p>}
      <section className="fb-preview" data-testid="preview" aria-labelledby="fb-preview-h">
        <h3 id="fb-preview-h">{PREVIEW_HEADING}</h3>
        {empty ? (
          <p className="hint">{PREVIEW_EMPTY}</p>
        ) : (
          <>
            <p className="fb-title" data-testid="preview-title">
              {shown.title}
            </p>
            <pre className="fb-body" data-testid="preview-body">
              {shown.body}
            </pre>
          </>
        )}
      </section>
      <Banner>
        <p>{PUBLIC_WARNING}</p>
        <p>{NEEDS_ACCOUNT}</p>
      </Banner>
      <p className="hint">{DIAGNOSTICS_NOTE}</p>
      <div className="fb-actions">
        <Button
          variant="primary"
          disabled={empty}
          onClick={() => {
            rt.openExternal(draft.url)
            setOpened(true)
          }}
        >
          {OPEN_GITHUB}
        </Button>
        <p role="status">{opened ? OPENED : ''}</p>
        {opened && (
          <Button
            variant="ghost"
            onClick={() => {
              setText('')
              setOpened(false)
            }}
          >
            {WRITE_ANOTHER}
          </Button>
        )}
      </div>
    </div>
  )
}
