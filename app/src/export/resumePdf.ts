import { loadPdfLib } from '../libs'
import type { ResumePage } from './resumeModel'

/** `where`: the character that cannot be written is in the person's name, or somewhere else in the resume. */
export type PdfResult =
  { ok: true; blob: Blob; pages: number } | { ok: false; reason: 'unsupported-characters'; where: 'name' | 'resume' }

const W = 612
const H = 792
const M = 54 // 0.75 inch
const BODY = 10.5
const LEAD = 13.5
const INDENT = 14

/**
 * PDF: the same structure as the Word file, drawn as text in the standard Times fonts (never an image).
 * Pages are added as the text needs them; the caller says whether that is more than two.
 * Returns `unsupported-characters` when any character is outside what the standard font can write.
 */
export async function toPdf(page: ResumePage): Promise<PdfResult> {
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib()
  const pdf = await PDFDocument.create()
  const regular = await pdf.embedFont(StandardFonts.TimesRoman)
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)
  const clean = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim()
  const writable = (s: string) => {
    try {
      regular.encodeText(s)
      return true
    } catch {
      return false
    }
  }

  // Every string that will be drawn, checked before anything is.
  if (!writable(clean(page.name))) return { ok: false, reason: 'unsupported-characters', where: 'name' }
  const strings = [
    page.contact,
    ...page.sections.flatMap((s) => [s.title, ...s.groups.flatMap((g) => [g.heading ?? '', ...g.lines])]),
    '•'
  ]
  if (!strings.every((s) => writable(clean(s)))) return { ok: false, reason: 'unsupported-characters', where: 'resume' }

  pdf.setTitle(`${clean(page.name)} resume`)
  let pg = pdf.addPage([W, H])
  let y = H - M
  const black = rgb(0, 0, 0)

  const wrap = (text: string, font: typeof regular, size: number, width: number): string[] => {
    const out: string[] = []
    let line = ''
    const fits = (s: string) => font.widthOfTextAtSize(s, size) <= width
    for (const word of clean(text).split(' ')) {
      const tryLine = line ? `${line} ${word}` : word
      if (fits(tryLine)) {
        line = tryLine
        continue
      }
      if (line) out.push(line)
      let rest = word
      while (!fits(rest)) {
        // a word wider than the line, such as a long address
        let n = rest.length - 1
        while (n > 1 && !fits(rest.slice(0, n))) n--
        out.push(rest.slice(0, n))
        rest = rest.slice(n)
      }
      line = rest
    }
    if (line) out.push(line)
    return out
  }
  const room = (need: number) => {
    if (y - need < M) {
      pg = pdf.addPage([W, H])
      y = H - M
    }
  }
  const draw = (
    text: string,
    font: typeof regular,
    size: number,
    o: { x?: number; before?: number; after?: number; keep?: number; bullet?: boolean } = {}
  ) => {
    const x = (o.x ?? 0) + M
    const width = W - M - x + (o.bullet ? 0 : 0) - (o.bullet ? INDENT : 0)
    const lines = wrap(text, font, size, width)
    const lead = size >= 11 ? size * 1.25 : LEAD
    y -= o.before ?? 0
    room(lead * Math.min(lines.length, 2) + (o.keep ?? 0))
    lines.forEach((l, i) => {
      room(lead)
      y -= lead
      if (o.bullet && i === 0) pg.drawText('•', { x, y, size, font: regular, color: black })
      pg.drawText(l, { x: o.bullet ? x + INDENT : x, y, size, font, color: black })
    })
    y -= o.after ?? 0
  }

  draw(page.name, bold, 17, { after: 2 })
  if (page.contact) draw(page.contact, regular, 9.5, { after: 6 })
  for (const s of page.sections) {
    draw(s.title, bold, 12, { before: 8, after: 3, keep: LEAD * 2 })
    for (const g of s.groups) {
      if (g.heading) draw(g.heading, bold, BODY, { before: 3, after: 2, keep: LEAD * 2 })
      if (s.style === 'inline') {
        if (g.lines.length > 0) draw(g.lines.join(', '), regular, BODY, { after: 2 })
      } else {
        for (const l of g.lines) draw(l, regular, BODY, { bullet: s.style === 'bullets', after: 2 })
      }
    }
  }

  const bytes = await pdf.save({ useObjectStreams: false })
  return { ok: true, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }), pages: pdf.getPageCount() }
}
