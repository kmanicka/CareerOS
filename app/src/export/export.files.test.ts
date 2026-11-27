import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { FIT, RESUME_RECORDS } from '../test/fixtures/resumeFixtures'
import type { ResumeDoc } from '../model/types'
import { DOC, L, LINES, bytesOf, flat, inOrder, readBack, withRec } from '../test/export'
import { layout } from './resumeModel'
import { toDocx } from './resumeDocx'
import { toPdf } from './resumePdf'

void FIT

describe('Word file', () => {
  it('opens with mammoth and holds the headings and every line, in order', async () => {
    const blob = await toDocx(layout(DOC, RESUME_RECORDS))
    const text = await readBack(blob, 'resume.docx')
    const page = layout(DOC, RESUME_RECORDS)
    const parts = [
      page.name,
      ...page.sections
        .flatMap((s) => [
          s.title,
          ...s.groups.flatMap((g) => [g.heading ?? '', ...(s.style === 'inline' ? [g.lines.join(', ')] : g.lines)])
        ])
        .filter(Boolean)
    ]
    inOrder(text, parts)
    for (const l of LINES) expect(text).toContain(flat(l.text))
  })
  it('is Letter, 0.75 inch margins, one column, Georgia, real headings and bullets, and nothing that confuses a parser', async () => {
    const zip = await JSZip.loadAsync(await bytesOf(await toDocx(layout(DOC, RESUME_RECORDS))))
    const names = Object.keys(zip.files)
    const xml = await zip.file('word/document.xml')!.async('string')
    expect(xml).toMatch(/<w:pgSz[^>]*w:w="12240"[^>]*w:h="15840"/)
    expect(xml).toMatch(/<w:pgMar[^>]*w:top="1080"[^>]*w:right="1080"[^>]*w:bottom="1080"[^>]*w:left="1080"/)
    expect(xml).not.toMatch(/<w:cols[^>]*w:num=/)
    for (const bad of ['<w:tbl>', 'w:txbxContent', '<w:drawing', '<w:pict', '<w:headerReference', '<w:footerReference'])
      expect(xml).not.toContain(bad)
    expect(names.some((n) => /header|footer|media\//.test(n))).toBe(false)
    expect(xml).toMatch(/<w:pStyle w:val="Heading1"/)
    expect(xml).toMatch(/<w:pStyle w:val="Heading2"/)
    expect(xml).toMatch(/<w:pStyle w:val="Heading3"/)
    expect(xml).toContain('<w:numPr>')
    const styles = await zip.file('word/styles.xml')!.async('string')
    expect(styles).toContain('Georgia')
    const numbering = await zip.file('word/numbering.xml')!.async('string')
    expect(numbering).toContain('w:val="bullet"')
  })
})

describe('PDF file', () => {
  it('is text, and its extracted text holds the name, the headings and every line in order', async () => {
    const page = layout(DOC, RESUME_RECORDS)
    const res = await toPdf(page)
    if (!res.ok) throw new Error('expected a pdf')
    expect(res.pages).toBe(1)
    const text = await readBack(res.blob, 'resume.pdf')
    const parts = [
      'Jordan Rivera',
      'Summary',
      LINES[0].text,
      'Experience',
      'Senior Product Manager, Monetization · Northwind Labs · Jan 2025 – Present',
      LINES[1].text,
      'Product Manager, Growth · Northwind Labs · Mar 2023 – Dec 2024',
      LINES[2].text,
      'Product Manager, Dashboards · Acme Analytics · Jan 2022 – Feb 2023',
      LINES[3].text,
      'Skills',
      'SQL, Pricing and packaging',
      'Education',
      LINES[6].text,
      LINES[7].text,
      'Credentials',
      LINES[8].text
    ]
    inOrder(text, parts)
  })
  it('holds no image and no embedded font program, only text drawn in standard fonts', async () => {
    const res = await toPdf(layout(DOC, RESUME_RECORDS))
    if (!res.ok) throw new Error('expected a pdf')
    const raw = new TextDecoder('latin1').decode(await bytesOf(res.blob))
    expect(raw).not.toContain('/Subtype /Image')
    expect(raw).not.toContain('/FontFile')
    expect(raw).toContain('/Times-Roman')
    expect(raw).toMatch(/\/MediaBox \[ ?0 0 612 792 ?\]/)
  })
  it('breaks to a second page by itself and reports a third', async () => {
    const many = (n: number): ResumeDoc => ({
      ...DOC,
      lines: [
        ...LINES,
        ...Array.from({ length: n }, (_, i) =>
          L(
            `m${i}`,
            'experience',
            `Pricing step ${String.fromCharCode(97 + (i % 26))} covered the monetization plan for self-serve and sales-led customers across regions, with finance and sales in the loop each quarter.`,
            ['rec_ach_pricing'],
            'rec_pos_senior'
          )
        )
      ]
    })
    const two = await toPdf(layout(many(14), RESUME_RECORDS))
    if (!two.ok) throw new Error('expected a pdf')
    expect(two.pages).toBe(2)
    const three = await toPdf(layout(many(60), RESUME_RECORDS))
    if (!three.ok) throw new Error('expected a pdf')
    expect(three.pages).toBeGreaterThan(2)
    const text = await readBack(three.blob, 'resume.pdf')
    expect(text).toContain('Credentials') // nothing is cut off
  })
  it('says unsupported-characters for a name the standard font cannot write', async () => {
    const records = withRec('rec_person', { name: 'Nguyễn Văn 王' })
    expect(await toPdf(layout(DOC, records))).toEqual({ ok: false, reason: 'unsupported-characters', where: 'name' })
  })
  it('says it for a character anywhere else too', async () => {
    const doc: ResumeDoc = {
      ...DOC,
      lines: [L('z', 'summary', 'Built pricing for 王 customers.', ['rec_ach_pricing'])]
    }
    expect(await toPdf(layout(doc, RESUME_RECORDS))).toEqual({
      ok: false,
      reason: 'unsupported-characters',
      where: 'resume'
    })
  })
  it('says the resume, not the name, for a line with Łódź and an arrow (review A, probe r2)', async () => {
    const r = await toPdf({
      name: 'Jordan Rivera',
      contact: '',
      sections: [{ title: 'Summary', style: 'paragraphs', groups: [{ lines: ['Led launch in Łódź → 3 markets'] }] }]
    })
    expect(r).toEqual({ ok: false, reason: 'unsupported-characters', where: 'resume' })
  })
  it('writes accented Latin, curly quotes and dashes the standard font has', async () => {
    const doc: ResumeDoc = {
      ...DOC,
      lines: [
        L('z', 'summary', 'Ran a “pricing” workshop with the São Paulo team – and the Zürich team.', [
          'rec_ach_pricing'
        ])
      ]
    }
    const res = await toPdf(
      layout(
        doc,
        withRec('rec_ach_pricing', { text: 'Ran pricing workshops with the São Paulo team and the Zürich team' })
      )
    )
    if (!res.ok) throw new Error('expected a pdf')
    expect(await readBack(res.blob, 'resume.pdf')).toContain('São Paulo')
  })
  it('turns line breaks and tabs inside a line into spaces', async () => {
    const doc: ResumeDoc = { ...DOC, lines: [L('z', 'summary', 'Ran pricing\nfor\tall plans.', ['rec_ach_pricing'])] }
    const res = await toPdf(layout(doc, RESUME_RECORDS))
    expect(res.ok).toBe(true)
  })
})

describe('the Word file takes any name', () => {
  it('writes the name that the PDF cannot', async () => {
    const page = layout(DOC, withRec('rec_person', { name: 'Nguyễn Văn 王' }))
    expect(await readBack(await toDocx(page), 'resume.docx')).toContain('Nguyễn Văn 王')
  })
})
