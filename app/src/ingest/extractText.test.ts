import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { extractText } from './extractText'

const fixture = (name: string, type = '') =>
  new File([new Uint8Array(readFileSync(join(__dirname, '../../fixtures/jordan', name)))], name, { type })

async function textOf(file: File): Promise<string> {
  const r = await extractText(file)
  if (!r.ok) throw new Error(`expected text, got ${r.reason}`)
  return r.text
}

describe('extractText', () => {
  it('reads a PDF in reading order with phrases intact', async () => {
    const text = await textOf(fixture('resume.pdf', 'application/pdf'))
    expect(text).toContain('Jordan Rivera')
    expect(text).toContain('Senior Product Manager')
    expect(text).toContain('São Paulo')
    expect(text.indexOf('Jordan Rivera')).toBeLessThan(text.indexOf('EXPERIENCE'))
    expect(text.indexOf('EXPERIENCE')).toBeLessThan(text.indexOf('EDUCATION AND CREDENTIALS'))
    expect(text).toContain('\n') // line breaks kept
    expect(text).not.toMatch(/ {2,}/)
  })

  it('reads a DOCX', async () => {
    const text = await textOf(fixture('resume.docx'))
    expect(text).toContain('Jordan Rivera')
    expect(text).toContain('Senior Product Manager')
    expect(text).toContain('São Paulo')
  })

  it('decides the type by extension, case-insensitively', async () => {
    const text = await textOf(new File([fixture('resume.docx')], 'RESUME.DOCX'))
    expect(text).toContain('Jordan Rivera')
  })

  it('falls back to the MIME type when the name has no usable extension', async () => {
    const bytes = new Uint8Array(readFileSync(join(__dirname, '../../fixtures/jordan/resume.pdf')))
    const text = await textOf(new File([bytes], 'resume', { type: 'application/pdf' }))
    expect(text).toContain('Jordan Rivera')
  })

  it('reads .txt and .md as UTF-8', async () => {
    const body = readFileSync(join(__dirname, '../../fixtures/jordan/resume.txt'), 'utf8')
    expect(await textOf(new File([body], 'resume.txt', { type: 'text/plain' }))).toContain('São Paulo')
    expect(await textOf(new File([body], 'resume.md'))).toContain('Jordan Rivera')
  })

  it('returns no-text for a scanned PDF', async () => {
    expect(await extractText(fixture('scanned.pdf'))).toEqual({ ok: false, reason: 'no-text' })
  })

  it('returns no-text for fewer than 200 characters', async () => {
    expect(await extractText(new File(['Jordan Rivera'], 'short.txt'))).toEqual({ ok: false, reason: 'no-text' })
  })

  it('returns no-text for a corrupt PDF or DOCX without throwing', async () => {
    const junk = new Uint8Array(5000).map((_, i) => (i * 31) % 251)
    expect(await extractText(new File([junk], 'bad.pdf'))).toEqual({ ok: false, reason: 'no-text' })
    expect(await extractText(new File([junk], 'bad.docx'))).toEqual({ ok: false, reason: 'no-text' })
  })

  it('returns unsupported for images, old Word files and unknown types', async () => {
    const png = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'photo.png', { type: 'image/png' })
    expect(await extractText(png)).toEqual({ ok: false, reason: 'unsupported' })
    expect(await extractText(new File(['x'], 'old.doc', { type: 'application/msword' }))).toEqual({
      ok: false,
      reason: 'unsupported'
    })
    expect(await extractText(new File(['x'], 'data.bin'))).toEqual({ ok: false, reason: 'unsupported' })
  })

  it('returns too-large for a file over 10 MB', async () => {
    const big = new File([new Uint8Array(11 * 1024 * 1024)], 'big.pdf', { type: 'application/pdf' })
    expect(await extractText(big)).toEqual({ ok: false, reason: 'too-large' })
  })

  it('returns too-large when the extracted text passes 200,000 characters', async () => {
    const long = 'Senior Product Manager led pricing work. '.repeat(5000)
    expect(long.length).toBeGreaterThan(200_000)
    expect(await extractText(new File([long], 'long.txt'))).toEqual({ ok: false, reason: 'too-large' })
  })
})
