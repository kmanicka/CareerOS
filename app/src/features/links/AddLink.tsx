import { useState } from 'react'
import { Button, Field, TextArea } from '../../ui'
import { BROWSER_UNAVAILABLE } from '../messages'

/** Add a link: one URL field, plus a paste box for when a page cannot be opened. */
export function AddLink({
  busy,
  progress,
  onLink,
  onPage,
  onCancel,
  browser = null
}: {
  /** Whether the Claude app's browser can be used here; null while not known. */
  browser?: boolean | null
  busy: boolean
  progress: string | null
  onLink: (url: string) => Promise<boolean>
  onPage: (text: string) => Promise<boolean>
  onCancel: () => void
}) {
  const [url, setUrl] = useState('')
  const [page, setPage] = useState('')
  return (
    <div className="stack add-link">
      <Field
        label="Add a link"
        value={url}
        onChange={setUrl}
        placeholder="https://"
        hint={
          browser === false
            ? BROWSER_UNAVAILABLE
            : "A page of yours, such as GitHub, a blog, a certificate or your LinkedIn profile. Claude reads it in the Claude app's browser. Nothing is written to any site."
        }
      />
      <div className="row-start">
        <Button
          disabled={busy || url.trim() === ''}
          onClick={async () => {
            if (await onLink(url)) setUrl('')
          }}
        >
          Read link
        </Button>
        {busy && progress && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        {busy && progress && (
          <span className="hint" role="status">
            {progress}
          </span>
        )}
      </div>
      <TextArea
        label="Paste the page text"
        minRows={3}
        value={page}
        onChange={setPage}
        hint="If a page can't be opened, copy its text and paste it here."
      />
      <div className="row-start">
        <Button
          disabled={busy || page.trim() === ''}
          onClick={async () => {
            if (await onPage(page)) setPage('')
          }}
        >
          Read pasted page
        </Button>
      </div>
    </div>
  )
}
