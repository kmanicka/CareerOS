// Turns a dropped file into plain text, entirely in the browser.
// PDF and Word readers are loaded on demand so they do not slow the first paint.

import { MAX_CHARS, MIN_CHARS } from './pageText'

export type ExtractResult =
  | { ok: true; text: string }
  | { ok: false; reason: 'no-text' | 'unsupported' | 'too-large' }

const MAX_BYTES = 10 * 1024 * 1024

type Kind = 'pdf' | 'docx' | 'text'

function kindOf(file: File): Kind | null {
  const ext = /\.([^./\\]+)$/.exec(file.name)?.[1]?.toLowerCase()
  if (ext === 'pdf') return 'pdf'
  if (ext === 'docx') return 'docx'
  if (ext === 'txt' || ext === 'md') return 'text'
  if (ext) return null // a known-looking extension we do not read (.doc, .png, ...)
  const mime = file.type.toLowerCase()
  if (mime === 'application/pdf') return 'pdf'
  if (mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return 'docx'
  if (mime === 'text/plain' || mime === 'text/markdown') return 'text'
  return null
}

function readBytes(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer()
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as ArrayBuffer)
    r.onerror = () => reject(r.error)
    r.readAsArrayBuffer(file)
  })
}

async function pdfToText(bytes: ArrayBuffer): Promise<string> {
  const pdfjs = await import('pdfjs-dist/build/pdf.mjs')
  // No worker file in a single-page artifact: hand pdf.js its worker code directly
  // so it runs on the main thread instead of fetching a separate script.
  const worker = await import('pdfjs-dist/build/pdf.worker.mjs')
  ;(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    verbosity: 0,
    useWorkerFetch: false,
    useSystemFonts: false,
    disableFontFace: true
  })
  try {
    const doc = await task.promise
    const pages: string[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const content = await page.getTextContent()
      pages.push(assemblePage(content.items as PdfItem[]))
      page.cleanup()
    }
    return pages.join('\n\n')
  } finally {
    await task.destroy()
  }
}

interface PdfItem {
  str?: string
  transform?: number[]
  width?: number
  height?: number
  hasEOL?: boolean
}

// Join text items into lines by position: a new line when the baseline moves,
// a space when there is a visible gap between neighbours on the same line.
function assemblePage(items: PdfItem[]): string {
  const lines: string[] = []
  let line = ''
  let lastY: number | null = null
  let lastEnd = 0
  let lastSize = 10
  for (const it of items) {
    if (typeof it.str !== 'string' || !it.transform) continue
    const x = it.transform[4]
    const y = it.transform[5]
    const size = Math.abs(it.transform[3]) || it.height || lastSize
    const newLine = lastY !== null && Math.abs(y - lastY) > size * 0.5
    if (newLine) {
      lines.push(line)
      line = ''
    }
    if (it.str !== '') {
      if (line && !newLine && x - lastEnd > size * 0.15 && !line.endsWith(' ') && !it.str.startsWith(' ')) line += ' '
      line += it.str
      lastEnd = x + (it.width ?? 0)
      lastSize = size
    }
    lastY = y
    if (it.hasEOL) {
      lines.push(line)
      line = ''
      lastY = null
    }
  }
  lines.push(line)
  return lines.map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

async function docxToText(bytes: ArrayBuffer): Promise<string> {
  const mammoth = await import('mammoth')
  const m = (mammoth as unknown as { default?: typeof mammoth }).default ?? mammoth
  // The browser build reads `arrayBuffer`; the Node build (used under tests) reads `buffer`.
  const r = await m.extractRawText({ arrayBuffer: bytes, buffer: bytes } as { arrayBuffer: ArrayBuffer })
  return r.value
}

function tidy(s: string): string {
  return s
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export async function extractText(file: File): Promise<ExtractResult> {
  try {
    const kind = kindOf(file)
    if (!kind) return { ok: false, reason: 'unsupported' }
    if (file.size > MAX_BYTES) return { ok: false, reason: 'too-large' }
    const bytes = await readBytes(file)
    let raw: string
    try {
      if (kind === 'pdf') raw = await pdfToText(bytes)
      else if (kind === 'docx') raw = await docxToText(bytes)
      else raw = new TextDecoder('utf-8').decode(bytes)
    } catch {
      return { ok: false, reason: 'no-text' } // corrupt or password-protected
    }
    const text = tidy(raw)
    if (text.length > MAX_CHARS) return { ok: false, reason: 'too-large' }
    if (text.length < MIN_CHARS) return { ok: false, reason: 'no-text' }
    return { ok: true, text }
  } catch {
    return { ok: false, reason: 'no-text' }
  }
}
