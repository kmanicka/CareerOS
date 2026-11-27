import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { CDN_URLS, LibraryLoadError, loadDocx, loadMammoth, loadPdfjs, loadPdfLib } from './libs'

const lock = JSON.parse(readFileSync(join(__dirname, '../package-lock.json'), 'utf8'))
const version = (name: string) => lock.packages[`node_modules/${name}`].version as string

describe('libs', () => {
  it('pins each CDN file to the version in package-lock.json', () => {
    expect(CDN_URLS).toEqual({
      pdfjs: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version('pdfjs-dist')}/build/pdf.min.mjs`,
      pdfjsWorker: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${version('pdfjs-dist')}/build/pdf.worker.min.mjs`,
      mammoth: `https://cdn.jsdelivr.net/npm/mammoth@${version('mammoth')}/mammoth.browser.min.js`,
      docx: `https://cdn.jsdelivr.net/npm/docx@${version('docx')}/dist/index.mjs`,
      pdfLib: `https://cdn.jsdelivr.net/npm/pdf-lib@${version('pdf-lib')}/dist/pdf-lib.esm.min.js`
    })
  })

  it('loads the npm packages outside the release build', async () => {
    expect(typeof (await loadPdfjs()).getDocument).toBe('function')
    expect((globalThis as { pdfjsWorker?: unknown }).pdfjsWorker).toBeTruthy()
    expect(typeof (await loadMammoth()).extractRawText).toBe('function')
    expect(typeof (await loadDocx()).Packer).toBe('function')
    expect(typeof (await loadPdfLib()).PDFDocument).toBe('function')
  })

  it('turns a failed import into LibraryLoadError', async () => {
    vi.resetModules()
    vi.doMock('docx', () => {
      throw new TypeError('Failed to fetch dynamically imported module')
    })
    vi.doMock('mammoth', () => {
      throw new TypeError('Failed to fetch dynamically imported module')
    })
    try {
      const fresh = await import('./libs')
      await expect(fresh.loadDocx()).rejects.toBeInstanceOf(fresh.LibraryLoadError)
      await expect(fresh.loadMammoth()).rejects.toMatchObject({ name: 'LibraryLoadError', library: 'mammoth' })
    } finally {
      vi.doUnmock('docx')
      vi.doUnmock('mammoth')
      vi.resetModules()
    }
  })

  it('LibraryLoadError names the library and keeps the cause', () => {
    const cause = new TypeError('Failed to fetch')
    const e = new LibraryLoadError('docx', cause)
    expect(e).toBeInstanceOf(Error)
    expect(e.library).toBe('docx')
    expect(e.cause).toBe(cause)
  })
})
