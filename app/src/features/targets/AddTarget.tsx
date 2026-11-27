import { useState } from 'react'
import { Banner, Button, Field, TextArea } from '../../ui'
import { BROWSER_UNAVAILABLE } from '../messages'
import type { Notice, Pending } from './targetsStore'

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
        label="Add a job link"
        value={url}
        onChange={setUrl}
        placeholder="https://"
        hint={
          browser === false
            ? BROWSER_UNAVAILABLE
            : "Claude reads the posting in the Claude app's browser. Nothing is written to any site."
        }
      />
      <div className="row-start">
        <Button
          variant="primary"
          disabled={reading || url.trim() === ''}
          onClick={async () => {
            if (await onLink(url)) setUrl('')
          }}
        >
          Read job link
        </Button>
        {reading && (
          <span className="hint" role="status">
            Claude is reading. This can take a minute.
          </span>
        )}
      </div>
      <TextArea
        label="Paste the job posting"
        minRows={3}
        value={text}
        onChange={setText}
        hint="If a posting can't be opened, copy its text and paste it here."
      />
      <div className="row-start">
        <Button
          disabled={reading || text.trim() === ''}
          onClick={async () => {
            if (await onText(text)) setText('')
          }}
        >
          Read pasted posting
        </Button>
      </div>
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
      {pending && (
        <form
          className="stack"
          aria-label="Add this job by hand"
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
          <p className="hint">
            You can still add this job. Tell us the company and the role. The requirements stay empty until Claude can
            read it.
          </p>
          <Field label="Company" value={company} onChange={setCompany} />
          <Field label="Role" value={role} onChange={setRole} />
          <div className="row-start">
            <Button type="submit" variant="primary" disabled={busy || company.trim() === '' || role.trim() === ''}>
              Save this job
            </Button>
            <Button variant="ghost" disabled={busy} onClick={onCancelDetails}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
