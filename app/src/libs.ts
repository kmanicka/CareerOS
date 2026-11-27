// The four heavy libraries, loaded the first time they are needed.
// In dev, unit tests and browser tests they come from the npm packages. In the release build
// (__LIBS_FROM_CDN__ is true) they load from pinned files on jsDelivr instead, so app.js stays small;
// `BUNDLE_LIBS=1 npm run build:artifact` bundles them into app.js as before.
// The versions must match app/package-lock.json (checked by libs.test.ts and the build test).

/** @internal test seam */
export const CDN_URLS = {
  pdfjs: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.min.mjs',
  pdfjsWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.worker.min.mjs',
  mammoth: 'https://cdn.jsdelivr.net/npm/mammoth@1.13.0/mammoth.browser.min.js',
  docx: 'https://cdn.jsdelivr.net/npm/docx@9.16.1/dist/index.mjs',
  pdfLib: 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.esm.min.js'
} as const

/** A library could not be fetched (offline, blocked). Callers show a plain message instead of crashing. */
export class LibraryLoadError extends Error {
  readonly library: string
  constructor(library: string, cause?: unknown) {
    super(`Could not load ${library}`, { cause })
    this.name = 'LibraryLoadError'
    this.library = library
  }
}

// Kept out of the bundler's sight so the URL is fetched by the browser at run time.
const fromUrl = (url: string): Promise<any> => import(/* @vite-ignore */ url)

async function load<T>(library: string, get: () => Promise<T>): Promise<T> {
  try {
    return await get()
  } catch (e) {
    throw new LibraryLoadError(library, e)
  }
}

type Pdfjs = typeof import('pdfjs-dist/build/pdf.mjs')
type Mammoth = typeof import('mammoth')
type Docx = typeof import('docx')
type PdfLib = typeof import('pdf-lib')

/**
 * pdf.js, with its worker code handed over directly (globalThis.pdfjsWorker) so it runs on the main thread
 * instead of fetching a separate worker script, which a cross-origin page could not start.
 */
export function loadPdfjs(): Promise<Pdfjs> {
  return load('pdf.js', async () => {
    const [pdfjs, worker] = __LIBS_FROM_CDN__
      ? await Promise.all([fromUrl(CDN_URLS.pdfjs), fromUrl(CDN_URLS.pdfjsWorker)])
      : await Promise.all([import('pdfjs-dist/build/pdf.mjs'), import('pdfjs-dist/build/pdf.worker.mjs')])
    ;(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker
    return pdfjs as Pdfjs
  })
}

/** mammoth. The CDN file is mammoth's own browser build, which sets window.mammoth when it runs. */
export function loadMammoth(): Promise<Mammoth> {
  return load('mammoth', async () => {
    if (__LIBS_FROM_CDN__) {
      await fromUrl(CDN_URLS.mammoth)
      const m = (globalThis as { mammoth?: Mammoth }).mammoth
      if (!m) throw new Error('mammoth did not start')
      return m
    }
    const mod = await import('mammoth')
    return ((mod as unknown as { default?: Mammoth }).default ?? mod) as Mammoth
  })
}

export function loadDocx(): Promise<Docx> {
  return load('docx', () => (__LIBS_FROM_CDN__ ? fromUrl(CDN_URLS.docx) : import('docx')))
}

export function loadPdfLib(): Promise<PdfLib> {
  return load('pdf-lib', () => (__LIBS_FROM_CDN__ ? fromUrl(CDN_URLS.pdfLib) : import('pdf-lib')))
}
