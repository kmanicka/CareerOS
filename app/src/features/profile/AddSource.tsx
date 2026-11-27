import { useRef, useState } from 'react'
import { Banner, Button, TextArea } from '../../ui'
import { AddLink } from '../links/AddLink'
import type { Notice } from './profileStore'

export function AddSource({
  busy, notice, progress, onFile, onText, onLink, onPage, onCancel
}: {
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
        <Button variant="primary" disabled={busy} onClick={() => input.current?.click()}>Add a resume file</Button>
        <span className="hint">PDF, Word (.docx) or text</span>
        <input
          ref={input}
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-label="Resume file"
          accept=".pdf,.docx,.txt,.md"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) onFile(f)
          }}
        />
      </div>
      <TextArea
        label="Paste your resume"
        minRows={4}
        value={text}
        onChange={setText}
        hint="Or paste its text here. Nothing is kept until you confirm it."
      />
      <div className="row-start">
        <Button disabled={busy || text.trim() === ''} onClick={async () => { if (await onText(text)) setText('') }}>Read pasted text</Button>
        {busy && !progress && <span className="hint" role="status">Claude is reading. This can take a minute.</span>}
      </div>
      <AddLink busy={busy} progress={progress} onLink={onLink} onPage={onPage} onCancel={onCancel} />
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
    </div>
  )
}
