import { useMemo, useState } from 'react'
import type { Runtime } from '../../runtime/types'
import { Banner, Button, TextArea } from '../../ui'
import { KIND_LABELS, buildIssue, type FeedbackKind } from './issueUrl'
import './feedback.css'

export const KINDS: { id: FeedbackKind; label: string }[] = (['idea', 'problem', 'praise'] as const).map((id) => ({
  id,
  label: KIND_LABELS[id]
}))
export const PUBLIC_WARNING = "This opens a public GitHub issue. Don't include anything private."
export const NEEDS_ACCOUNT = "You'll need a GitHub account. Nothing from your profile, jobs or resumes is included."
export const CUT_NOTE = 'Long notes are cut at 4,000 characters.'
export const OPENED = 'GitHub opened in your browser. Press Submit there to send it.'

/** A note for the maker, sent as a pre-filled GitHub issue. It is given the runtime only, so it cannot read any career data. */
export function FeedbackScreen({ rt }: { rt: Runtime }) {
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
    <main className="page feedback">
      <h1>Feedback</h1>
      <p className="hint">
        Tell the maker what you think. You will see exactly what is sent before anything leaves your browser.
      </p>
      <fieldset className="fb-kinds">
        <legend>What kind of note is this?</legend>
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
        label="Your note"
        value={text}
        onChange={(v) => {
          setText(v)
          setOpened(false)
        }}
        minRows={5}
      />
      {(text.length > 3600 || draft.cut) && <p className="hint">{CUT_NOTE}</p>}
      <section className="fb-preview" data-testid="preview" aria-labelledby="fb-preview-h">
        <h2 id="fb-preview-h">This is exactly what will be sent</h2>
        {empty ? (
          <p className="hint">Your note will appear here as you type.</p>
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
      <div className="fb-actions">
        <Button
          variant="primary"
          disabled={empty}
          onClick={() => {
            rt.openExternal(draft.url)
            setOpened(true)
          }}
        >
          Open GitHub to send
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
            Write another
          </Button>
        )}
      </div>
    </main>
  )
}
