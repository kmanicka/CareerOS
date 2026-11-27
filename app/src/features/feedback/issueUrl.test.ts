import { describe, expect, it } from 'vitest'
import { buildIssue, issueUrl, MAX_NOTE, MAX_URL } from './issueUrl'

const base = { kind: 'problem' as const, version: '1.2.3', where: 'artifact' as const }
const parse = (u: string) => new URL(u)

describe('issueUrl', () => {
  it('goes only to the one GitHub address, whatever the text holds', () => {
    for (const text of ['hi', 'https://evil.test/?x=1#y', '../../../x', '& # % + ?', '\n\n', 'é中文😀']) {
      const u = parse(issueUrl({ ...base, text }))
      expect(u.origin).toBe('https://github.com')
      expect(u.pathname).toBe('/kmanicka/CareerOS/issues/new')
      expect(u.hash).toBe('')
      expect([...u.searchParams.keys()].sort()).toEqual(['body', 'labels', 'title'])
    }
  })

  it('round-trips awkward text exactly through the URL', () => {
    const text = 'a & b # c % d + e = f ? g\nline two\r\n\tтест 日本語 🙂 100%'
    const u = parse(issueUrl({ ...base, text }))
    expect(u.searchParams.get('body')).toBe(`${text}\n\n---\nCareerOS 1.2.3 · artifact`)
  })

  it('carries the kind as the label and the version and place in the footer', () => {
    for (const kind of ['idea', 'problem', 'praise'] as const) {
      const u = parse(issueUrl({ kind, text: 'x', version: '0.9.0', where: 'local' }))
      expect(u.searchParams.get('labels')).toBe(kind)
      expect(u.searchParams.get('body')).toBe('x\n\n---\nCareerOS 0.9.0 · local')
    }
  })

  it('makes the title from the first 60 characters, whitespace collapsed', () => {
    const t = (text: string) => parse(issueUrl({ ...base, text })).searchParams.get('title')
    expect(t('  hello \n\n  world\t!  ')).toBe('hello world !')
    expect(t('x'.repeat(60))).toBe('x'.repeat(60))
    expect(t('x'.repeat(61))).toBe('x'.repeat(60) + '…')
    expect(t(`${'a '.repeat(100)}`)).toBe(('a '.repeat(30)).trim() + '…')
  })

  it('cuts a 10,000 character note and stays under 8,000 characters', () => {
    const r = buildIssue({ ...base, text: 'word '.repeat(2000) })
    expect(r.cut).toBe(true)
    expect(r.url.length).toBeLessThan(MAX_URL)
    const body = parse(r.url).searchParams.get('body')!
    expect(body.startsWith('word word')).toBe(true)
    expect(body.split('\n\n---\n')[0].length).toBeLessThanOrEqual(MAX_NOTE)
  })

  it('shortens multi-byte text until the encoded address fits', () => {
    const r = buildIssue({ ...base, text: '日本語🙂'.repeat(1500) })
    expect(r.cut).toBe(true)
    expect(r.url.length).toBeLessThan(MAX_URL)
    const body = parse(r.url).searchParams.get('body')!
    expect(body).toMatch(/\n\n---\nCareerOS 1\.2\.3 · artifact$/)
    expect(body).not.toMatch(/�/)
  })

  it('does not cut a short note', () => {
    expect(buildIssue({ ...base, text: 'short' }).cut).toBe(false)
  })

  it('contains no text other than what was passed in', () => {
    const u = parse(issueUrl({ ...base, text: 'only this' }))
    expect(u.searchParams.get('title')).toBe('only this')
    expect(u.searchParams.get('body')).toBe('only this\n\n---\nCareerOS 1.2.3 · artifact')
  })
})
