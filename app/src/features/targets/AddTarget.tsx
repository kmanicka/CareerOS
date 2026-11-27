import { useState } from 'react'
import { Banner, Button, Field, TextArea } from '../../ui'
import { BROWSER_UNAVAILABLE } from '../messages'
import { READING } from '../messages'
import type { Notice, Pending } from './targetsStore'
import {
  BY_HAND,
  BY_HAND_HINT,
  CANCEL,
  COMPANY,
  JOB_LINK,
  JOB_LINK_HINT,
  PASTE_POSTING,
  PASTE_POSTING_HINT,
  READ_JOB_LINK,
  READ_PASTED,
  ROLE,
  SAVE_JOB
} from './copy'

/** Add a job by link or pasted text. When Claude cannot read it, a short form asks for company and role. */
export function AddTarget({
  busy,
  reading = busy,
  notice,
  pending,
  onLink,
  onText,
  onDetails,
  onCancelDetails,
  browser = null
}: {
  /** Whether the Claude app's browser can be used here; null while not known. */
  browser?: boolean | null
  busy: boolean
  /** Claude is reading a posting (not just a save on the list). */
  reading?: boolean
  notice: Notice | null
  pending: Pending | null
  onLink: (url: string) => Promise<boolean>
  onText: (text: string) => Promise<boolean>
  onDetails: (company: string, role: string) => Promise<boolean>
  onCancelDetails: () => void
}) {
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  return (
    <div className="stack add-target">
      <Field
        label={JOB_LINK}
        value={url}
        onChange={setUrl}
        placeholder="https://"
        hint={browser === false ? BROWSER_UNAVAILABLE : JOB_LINK_HINT}
      />
      <div className="row-start">
        <Button
          variant="primary"
          disabled={reading || url.trim() === ''}
          onClick={async () => {
            if (await onLink(url)) setUrl('')
          }}
        >
          {READ_JOB_LINK}
        </Button>
        {reading && (
          <span className="hint" role="status">
            {READING}
          </span>
        )}
      </div>
      <TextArea label={PASTE_POSTING} minRows={3} value={text} onChange={setText} hint={PASTE_POSTING_HINT} />
      <div className="row-start">
        <Button
          disabled={reading || text.trim() === ''}
          onClick={async () => {
            if (await onText(text)) setText('')
          }}
        >
          {READ_PASTED}
        </Button>
      </div>
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
      {pending && (
        <form
          className="stack"
          aria-label={BY_HAND}
          onSubmit={async (e) => {
            e.preventDefault()
            if (company.trim() && role.trim() && (await onDetails(company, role))) {
              setCompany('')
              setRole('')
              setUrl('')
              setText('')
            }
          }}
        >
          <p className="hint">{BY_HAND_HINT}</p>
          <Field label={COMPANY} value={company} onChange={setCompany} />
          <Field label={ROLE} value={role} onChange={setRole} />
          <div className="row-start">
            <Button type="submit" variant="primary" disabled={busy || company.trim() === '' || role.trim() === ''}>
              {SAVE_JOB}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={onCancelDetails}>
              {CANCEL}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
