// What the person sees when the PDF and Word libraries cannot be loaded (offline or blocked).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toDocx } from './export/resumeDocx'
import { toPdf } from './export/resumePdf'
import { DownloadDrawer } from './features/resume/DownloadDrawer'
import { NO_MAKER } from './features/resume/copy'
import { ProfileScreen } from './features/profile'
import { NO_READER } from './features/profile/copy'
import { extractText } from './ingest/extractText'
import { LibraryLoadError } from './libs'
import { createRepo } from './model/repo'
import { localRuntime } from './runtime/local'

// Every loader fails the way a blocked fetch would.
vi.mock('./libs', async (orig) => {
  const real = await orig<typeof import('./libs')>()
  const fail = (lib: string) => () =>
    Promise.reject(new real.LibraryLoadError(lib, new TypeError('Failed to fetch dynamically imported module')))
  return {
    ...real,
    loadPdfjs: fail('pdf.js'),
    loadMammoth: fail('mammoth'),
    loadDocx: fail('docx'),
    loadPdfLib: fail('pdf-lib')
  }
})

afterEach(cleanup)

const fixtures = join(__dirname, '../fixtures/jordan')
const file = (name: string) => new File([readFileSync(join(fixtures, name))], name)
const PAGE = {
  name: 'Jordan Rivera',
  contact: 'Austin, TX',
  sections: [{ title: 'Skills', style: 'inline' as const, groups: [{ lines: ['SQL'] }] }]
}

describe('when a library cannot be loaded', () => {
  it('extractText says the reader is missing, not that the file has no text', async () => {
    expect(await extractText(file('resume.pdf'))).toEqual({ ok: false, reason: 'no-reader' })
    expect(await extractText(file('resume.docx'))).toEqual({ ok: false, reason: 'no-reader' })
  })

  it('a text file still reads, since it needs no library', async () => {
    expect((await extractText(file('resume.txt'))).ok).toBe(true)
  })

  it('the profile screen shows the connection message and keeps the paste box', async () => {
    const rt = localRuntime({})
    const repo = createRepo(rt.store)
    render(<ProfileScreen repo={repo} rt={rt} />)
    fireEvent.change(await screen.findByLabelText('Resume file'), { target: { files: [file('resume.pdf')] } })
    expect(await screen.findByText(NO_READER)).toBeTruthy()
    expect(screen.queryByText(/We couldn't read text from this file/)).toBeNull()
    expect(screen.getByLabelText('Paste your resume')).toBeTruthy()
    expect(await repo.sources.all()).toHaveLength(0)
  })

  it('the exports reject with LibraryLoadError', async () => {
    await expect(toDocx(PAGE)).rejects.toBeInstanceOf(LibraryLoadError)
    await expect(toPdf(PAGE)).rejects.toBeInstanceOf(LibraryLoadError)
  })

  it('the download drawer shows the connection message for Word and PDF', async () => {
    const rt = localRuntime({})
    const save = vi.spyOn(rt.files, 'save')
    render(<DownloadDrawer page={PAGE} company="Acme" needConfirm={0} rt={rt} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Download Word' }))
    expect(await screen.findByText(NO_MAKER)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
    expect(await screen.findByText(NO_MAKER)).toBeTruthy()
    expect(screen.queryByText("The download didn't start. Try again.")).toBeNull()
    expect(save).not.toHaveBeenCalled()
  })
})
