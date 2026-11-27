import { useRef, useState } from 'react'
import { Banner, Button, TextArea } from '../../ui'
import { AddLink } from '../links'
import type { Notice } from './profileStore'
import { READING } from '../messages'
import { ADD_RESUME_FILE, FILE_TYPES, PASTE_RESUME, PASTE_RESUME_HINT, READ_PASTED_TEXT, RESUME_FILE } from './copy'

export function AddSource({
  busy,
  notice,
  progress,
  onFile,
  onText,
  onLink,
  onPage,
  onCancel,
  links = true,
  browser = null
}: {
  /** Show the link and pasted-page fields (first run shows only the resume ones). */
  links?: boolean
  /** Whether the Claude app's browser can be used here; null while not known. */
  browser?: boolean | null
  busy: boolean
  notice: Notice | null
  progress: string | null
  onFile: (file: File) => void
  onText: (text: string) => Promise<boolean>
  onLink: (url: string) => Promise<boolean>
  onPage: (text: string) => Promise<boolean>
  onCancel: () => void
}) {
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="stack add-source">
      <div className="row-start">
        <Button variant="primary" disabled={busy} onClick={() => input.current?.click()}>
          {ADD_RESUME_FILE}
        </Button>
        <span className="hint">{FILE_TYPES}</span>
        <input
          ref={input}
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-label={RESUME_FILE}
          accept=".pdf,.docx,.txt,.md"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) onFile(f)
          }}
        />
      </div>
      <TextArea label={PASTE_RESUME} minRows={4} value={text} onChange={setText} hint={PASTE_RESUME_HINT} />
      <div className="row-start">
        <Button
          disabled={busy || text.trim() === ''}
          onClick={async () => {
            if (await onText(text)) setText('')
          }}
        >
          {READ_PASTED_TEXT}
        </Button>
        {busy && !progress && (
          <span className="hint" role="status">
            {READING}
          </span>
        )}
      </div>
      {links && (
        <AddLink
          busy={busy}
          progress={progress}
          onLink={onLink}
          onPage={onPage}
          onCancel={onCancel}
          browser={browser}
        />
      )}
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
    </div>
  )
}
