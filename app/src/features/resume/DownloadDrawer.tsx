import { useEffect, useState } from 'react'
import { toDocx } from '../../export/resumeDocx'
import { toPdf } from '../../export/resumePdf'
import { fileNameFor, type ResumePage } from '../../export/resumeModel'
import { LibraryLoadError } from '../../libs'
import type { Runtime } from '../../runtime/types'
import { Button, Drawer } from '../../ui'

export const NOT_STARTED = "The download didn't start. Try again."
export const NO_MAKER = "CareerOS couldn't load what it needs to make this file. Check your connection and try again."
export const TWO_PAGES = 'This runs over two pages. Remove a few lines.'
export const NO_PDF_NAME = "PDF can't show some characters in your name. Download Word instead."
export const NO_PDF_LINE = "PDF can't show some characters in this resume. Download Word instead."
export const confirmCount = (n: number) =>
  `${n} ${n === 1 ? 'line needs' : 'lines need'} confirming before you send this`

/** Word and PDF, from the checked page. Says what it knows about the PDF before the person chooses. */
export function DownloadDrawer({
  page,
  company,
  needConfirm,
  rt,
  onClose
}: {
  page: ResumePage
  company: string
  needConfirm: number
  rt: Runtime
  onClose: () => void
}) {
  const [pages, setPages] = useState<number | null>(null)
  const [noPdf, setNoPdf] = useState<null | 'name' | 'resume'>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    void toPdf(page)
      .then((r) => {
        if (!alive) return
        if (r.ok) setPages(r.pages)
        else setNoPdf(r.where)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [page])

  async function save(kind: 'docx' | 'pdf') {
    setBusy(true)
    setMessage(null)
    setSaved(null)
    try {
      const name = fileNameFor(page.name, company, kind)
      let blob: Blob
      if (kind === 'docx') blob = await toDocx(page)
      else {
        const r = await toPdf(page)
        if (!r.ok) {
          setNoPdf(r.where)
          return
        }
        setPages(r.pages)
        blob = r.blob
      }
      if (await rt.files.save(name, blob)) setSaved(name)
      else setMessage(NOT_STARTED)
    } catch (e) {
      setMessage(e instanceof LibraryLoadError ? NO_MAKER : NOT_STARTED)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer title="Download your resume" onClose={onClose}>
      <div className="stack-tight">
        {needConfirm > 0 && <p>{confirmCount(needConfirm)}</p>}
        {noPdf && <p role="alert">{noPdf === 'name' ? NO_PDF_NAME : NO_PDF_LINE}</p>}
        {pages !== null && pages > 2 && <p role="alert">{TWO_PAGES}</p>}
        <div className="row-start">
          <Button variant="primary" disabled={busy} onClick={() => void save('docx')}>
            Download Word
          </Button>
          <Button disabled={busy} onClick={() => void save('pdf')}>
            Download PDF
          </Button>
        </div>
        {message && <p role="alert">{message}</p>}
        {saved && (
          <p className="hint" role="status">
            Saved {saved}
          </p>
        )}
      </div>
    </Drawer>
  )
}
