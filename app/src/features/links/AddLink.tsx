import { useState } from 'react'
import { Button, Field, TextArea } from '../../ui'
import { BROWSER_UNAVAILABLE } from '../messages'
import { parseLinkedInUrl } from '../../ingest/linkedinUrl'
import {
  ADD_A_LINK,
  CANCEL,
  LINKEDIN_NOTE,
  LINK_HINT,
  PASTE_PAGE,
  PASTE_PAGE_HINT,
  READ_LINK,
  READ_PASTED_PAGE
} from './copy'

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
        label={ADD_A_LINK}
        value={url}
        onChange={setUrl}
        placeholder="https://"
        hint={browser === false ? BROWSER_UNAVAILABLE : LINK_HINT}
      />
      {parseLinkedInUrl(url) && <p className="hint">{LINKEDIN_NOTE}</p>}
      <div className="row-start">
        <Button
          disabled={busy || url.trim() === ''}
          onClick={async () => {
            if (await onLink(url)) setUrl('')
          }}
        >
          {READ_LINK}
        </Button>
        {busy && progress && (
          <Button variant="ghost" onClick={onCancel}>
            {CANCEL}
          </Button>
        )}
        {busy && progress && (
          <span className="hint" role="status">
            {progress}
          </span>
        )}
      </div>
      <TextArea label={PASTE_PAGE} minRows={3} value={page} onChange={setPage} hint={PASTE_PAGE_HINT} />
      <div className="row-start">
        <Button
          disabled={busy || page.trim() === ''}
          onClick={async () => {
            if (await onPage(page)) setPage('')
          }}
        >
          {READ_PASTED_PAGE}
        </Button>
      </div>
    </div>
  )
}
