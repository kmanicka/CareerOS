import { describe, expect, it } from 'vitest'
import { FIT, RESUME_RECORDS } from '../test/fixtures/resumeFixtures'
import type { Rec } from '../model/types'
import { DOC, L, LINES, rejected, withRec } from '../test/export'
import { arrange, codeLines, fileNameFor, layout, needConfirming, pageText, SECTION_TITLES } from './resumeModel'

void FIT

describe('codeLines', () => {
  it('builds one education and one credential line per record, from the record alone', () => {
    const lines = codeLines(RESUME_RECORDS)
    expect(lines.map((l) => [l.section, l.text, l.restsOn])).toEqual([
      ['education', 'Master of Business Administration, Lakeshore University, 2023', ['rec_edu_mba']],
      ['education', 'BSc, Economics, Lakeshore University, 2018', ['rec_edu_bsc']],
      ['credentials', 'Certified Product Owner, Product Practice Council, 2025', ['rec_cred_cpo']]
    ])
    expect(lines[0].needsConfirm).toBe(true)
    expect(lines[1].needsConfirm).toBe(false)
  })
  it('leaves out rejected records', () => {
    expect(codeLines(rejected('rec_edu_mba')).map((l) => l.restsOn[0])).toEqual(['rec_edu_bsc', 'rec_cred_cpo'])
  })
})

describe('layout', () => {
  const page = layout(DOC, RESUME_RECORDS)
  it('takes the header from the person record: name, then location, email, phone and the first two links', () => {
    expect(page.name).toBe('Jordan Rivera')
    expect(page.contact).toBe(
      'Austin, TX · jordan.rivera@example.com · +1 512 555 0147 · https://jordanrivera.example.com · https://github.example.com/jordanrivera'
    )
  })
  it('leaves out contact parts that are missing', () => {
    const records = RESUME_RECORDS.filter((r) => r.kind !== 'link').map((r) =>
      r.kind === 'person' ? { ...r, phone: undefined, email: undefined } : r
    )
    expect(layout(DOC, records).contact).toBe('Austin, TX')
  })
  it('uses the person record that is not rejected', () => {
    const second: Rec = { ...(RESUME_RECORDS[0] as Rec), id: 'rec_person_2', name: 'J. Rivera' } as Rec
    const records = [...rejected('rec_person'), second]
    expect(layout(DOC, records).name).toBe('J. Rivera')
  })
  it('lists sections in order and omits empty ones', () => {
    expect(page.sections.map((s) => s.title)).toEqual(['Summary', 'Experience', 'Skills', 'Education', 'Credentials'])
    expect(SECTION_TITLES.summary).toBe('Summary')
    const small = layout(
      { ...DOC, lines: LINES.filter((l) => l.section === 'skills') },
      RESUME_RECORDS.filter((r) => !['position', 'education', 'credential'].includes(r.kind))
    )
    expect(small.sections.map((s) => s.title)).toEqual(['Skills'])
  })
  it('groups experience by position, current first, then newest end, with headings from the position record only', () => {
    const exp = page.sections.find((s) => s.title === 'Experience')!
    expect(exp.groups.map((g) => g.heading)).toEqual([
      'Senior Product Manager, Monetization · Northwind Labs · Jan 2025 – Present',
      'Product Manager, Growth · Northwind Labs · Mar 2023 – Dec 2024',
      'Product Manager, Dashboards · Acme Analytics · Jan 2022 – Feb 2023'
    ])
    expect(exp.groups[1].lines).toEqual(['Raised trial-to-active conversion from 31% to 37% across 14 experiments.'])
  })
  it('orders by end date, "present" first, then start, and shows year-only dates as a year', () => {
    const pos = (id: string, title: string, start?: string, end?: string): Rec => ({
      id,
      kind: 'position',
      organization: 'Org',
      title,
      start,
      end,
      prov: { sourceId: 's', quote: 'x', review: 'confirmed' },
      updatedAt: 'x'
    })
    const records = [
      RESUME_RECORDS[0],
      pos('p1', 'Older', '2015', '2018'),
      pos('p2', 'Now late start', '2024-06', 'present'),
      pos('p3', 'Now early start', '2019', 'present'),
      pos('p4', 'Mid', '2018-03', '2021'),
      pos('p5', 'Same end later start', '2020', '2018')
    ]
    const exp = layout({ ...DOC, lines: [] }, records).sections[0]
    expect(exp.groups.map((g) => g.heading)).toEqual([
      'Now late start · Org · Jun 2024 – Present',
      'Now early start · Org · 2019 – Present',
      'Mid · Org · Mar 2018 – 2021',
      'Same end later start · Org · 2020 – 2018',
      'Older · Org · 2015 – 2018'
    ])
  })
  it('shows a position with no lines as a heading', () => {
    const only = layout({ ...DOC, lines: LINES.filter((l) => l.id === 'l2') }, RESUME_RECORDS)
    const exp = only.sections.find((s) => s.title === 'Experience')!
    expect(exp.groups).toHaveLength(3)
    expect(exp.groups[1]).toMatchObject({
      heading: 'Product Manager, Growth · Northwind Labs · Mar 2023 – Dec 2024',
      lines: []
    })
  })
  it('does not show a rejected position, nor its lines', () => {
    const exp = layout(DOC, rejected('rec_pos_dash')).sections.find((s) => s.title === 'Experience')!
    expect(exp.groups.map((g) => g.heading).join('|')).not.toContain('Dashboards')
    expect(pageText(layout(DOC, rejected('rec_pos_dash')))).not.toContain('analyst ticket')
  })
  it('never takes a heading from a line: a line cannot rename its position', () => {
    const sneaky = {
      ...DOC,
      lines: [
        L(
          'x',
          'experience',
          'Chief Executive Officer · Northwind Labs · 2025 – Present',
          ['rec_ach_pricing'],
          'rec_pos_senior'
        )
      ]
    }
    const exp = layout(sneaky, RESUME_RECORDS).sections.find((s) => s.title === 'Experience')!
    expect(exp.groups[0].heading).toContain('Senior Product Manager, Monetization')
  })
  it('puts skills in one inline run, summary as paragraphs, experience as bullets', () => {
    const styles = Object.fromEntries(page.sections.map((s) => [s.title, s.style]))
    expect(styles).toEqual({
      Summary: 'paragraphs',
      Experience: 'bullets',
      Skills: 'inline',
      Education: 'paragraphs',
      Credentials: 'paragraphs'
    })
  })

  describe('lines are checked again every time', () => {
    it('leaves out a line whose record was rejected since', () => {
      const text = pageText(layout(DOC, rejected('rec_ach_dash')))
      expect(text).not.toContain('analyst ticket')
      expect(text).toContain('Raised trial-to-active')
    })
    it('leaves out a line whose record was removed', () => {
      expect(
        pageText(
          layout(
            DOC,
            RESUME_RECORDS.filter((r) => r.id !== 'rec_ach_conv')
          )
        )
      ).not.toContain('Raised trial-to-active')
    })
    it('leaves out a line whose record no longer holds its figure', () => {
      const records = withRec('rec_ach_conv', {
        text: 'Raised trial-to-active conversion across 14 experiments',
        numbers: ['14']
      })
      expect(pageText(layout(DOC, records))).not.toContain('Raised trial-to-active')
    })
    it('leaves out an experience line whose achievement moved to another position', () => {
      const records = withRec('rec_ach_conv', { positionId: 'rec_pos_dash' })
      expect(pageText(layout(DOC, records))).not.toContain('Raised trial-to-active')
    })
    it("leaves out a skill line whose text is not the skill record's name", () => {
      const tampered = { ...DOC, lines: [L('s', 'skills', 'Kubernetes', ['rec_skill_sql'])] }
      expect(pageText(layout(tampered, RESUME_RECORDS))).not.toContain('Kubernetes')
      expect(layout(tampered, RESUME_RECORDS).sections.map((x) => x.title)).not.toContain('Skills')
    })
    it('arrange reports the problem and recomputes needsConfirm from the records now', () => {
      const a = arrange(DOC, withRec('rec_ach_pricing', { prov: { sourceId: 's', quote: 'x', review: 'confirmed' } }))
      const exp = a.sections.find((s) => s.section === 'experience')!
      expect(exp.groups[0].lines[0]).toMatchObject({ problem: null, line: { needsConfirm: false } })
      const b = arrange(DOC, RESUME_RECORDS)
      expect(b.sections.find((s) => s.section === 'experience')!.groups[0].lines[0].line.needsConfirm).toBe(true)
      const c = arrange(DOC, rejected('rec_ach_dash'))
      const dash = c.sections
        .find((s) => s.section === 'experience')!
        .groups.flatMap((g) => g.lines)
        .find((x) => x.line.id === 'l4')
      expect(dash?.problem ?? c.orphans.find((x) => x.line.id === 'l4')?.problem).toBe('rejected-record')
    })
  })
})

describe('education and credentials are written from the records every time', () => {
  const noStored = { ...DOC, lines: LINES.filter((l) => l.section !== 'education' && l.section !== 'credentials') }
  const section = (records: Rec[], title: string, doc = noStored) =>
    layout(doc, records).sections.find((s) => s.title === title)
  it('shows them although the document stores none', () => {
    expect(section(RESUME_RECORDS, 'Education')!.groups[0].lines).toEqual([
      'Master of Business Administration, Lakeshore University, 2023',
      'BSc, Economics, Lakeshore University, 2018'
    ])
  })
  it('follows a record changed after the resume was built', () => {
    const records = withRec('rec_edu_mba', { degree: 'MS', school: 'Harbor College' })
    expect(section(records, 'Education')!.groups[0].lines[0]).toBe('MS, Harbor College, 2023')
    expect(pageText(layout(DOC, records))).not.toContain('Lakeshore University, 2023')
  })
  it('shows a record added after the build, and drops one rejected or removed', () => {
    const added: Rec = {
      id: 'rec_cred_new',
      kind: 'credential',
      name: 'Pricing Certificate',
      issuer: 'Guild',
      issued: '2026',
      prov: { sourceId: 's', quote: 'x', review: 'confirmed' },
      updatedAt: 'x'
    }
    expect(section([...RESUME_RECORDS, added], 'Credentials')!.groups[0].lines).toEqual([
      'Pricing Certificate, Guild, 2026',
      'Certified Product Owner, Product Practice Council, 2025'
    ])
    expect(section(rejected('rec_cred_cpo'), 'Credentials')).toBeUndefined()
    expect(
      section(
        RESUME_RECORDS.filter((r) => r.id !== 'rec_edu_bsc'),
        'Education'
      )!.groups[0].lines
    ).toHaveLength(1)
  })
  it('ignores education lines stored in an older document', () => {
    const old = {
      ...noStored,
      lines: [...noStored.lines, L('old', 'education', 'PhD, Harbor College, 2001', ['rec_edu_mba'])]
    }
    expect(pageText(layout(old, RESUME_RECORDS))).not.toContain('PhD')
  })
  it('counts the unconfirmed ones for the download and marks them from the current review state', () => {
    const a = arrange(DOC, RESUME_RECORDS)
    const lines = a.sections.flatMap((x) => x.groups.flatMap((g) => g.lines)).filter((l) => l.line.needsConfirm).length
    const headings = a.sections.flatMap((x) => x.groups).filter((g) => g.needsConfirm).length
    expect(needConfirming(noStored, RESUME_RECORDS)).toBe(lines + headings + (a.headerNeedsConfirm ? 1 : 0))
    const confirmed = withRec('rec_edu_mba', { prov: { sourceId: 's', quote: 'x', review: 'confirmed' } })
    expect(needConfirming(noStored, confirmed)).toBe(needConfirming(noStored, RESUME_RECORDS) - 1)
  })
})

describe('fileNameFor', () => {
  it.each([
    ['Jordan Rivera', 'Acme', 'docx', 'Jordan-Rivera-Acme-resume.docx'],
    ['Jordan Rivera', 'Acme Analytics, Inc.', 'pdf', 'Jordan-Rivera-Acme-Analytics-Inc-resume.pdf'],
    ['  Jordan  Rivera ', '--Acme//', 'pdf', 'Jordan-Rivera-Acme-resume.pdf'],
    ['José O’Neil', 'Núñez & Co', 'docx', 'Jos-O-Neil-N-ez-Co-resume.docx'],
    ['Nguyễn Văn 王', 'Acme', 'pdf', 'Nguy-n-V-n-Acme-resume.pdf'],
    ['王', 'Acme', 'pdf', 'Acme-resume.pdf'],
    ['Jordan Rivera', '', 'docx', 'Jordan-Rivera-resume.docx']
  ] as const)('%s at %s as .%s is %s', (name, company, ext, expected) => {
    expect(fileNameFor(name, company, ext)).toBe(expected)
  })
})

describe('the header and the position headings are checked too (review A, findings 1 and 3)', () => {
  const at = (iso: string) => iso
  const link = (id: string, url: string, review: Rec['prov']['review'], updatedAt: string): Rec => ({
    id,
    kind: 'link',
    label: id,
    url,
    prov: { sourceId: 's', quote: 'x', review },
    updatedAt: at(updatedAt)
  })
  const base = RESUME_RECORDS.filter((r) => r.kind !== 'link')
  it('shows only confirmed links, the first two by when they were saved', () => {
    const recs = [
      ...base,
      link('z_new', 'https://new.example.test', 'confirmed', '2026-11-05T00:00:00.000Z'),
      link('a_unrev', 'https://unreviewed.example.test', 'unreviewed', '2026-10-01T00:00:00.000Z'),
      link('m_old', 'https://old.example.test', 'confirmed', '2026-10-02T00:00:00.000Z'),
      link('b_mid', 'https://mid.example.test', 'confirmed', '2026-10-03T00:00:00.000Z'),
      link('c_rej', 'https://rejected.example.test', 'rejected', '2026-09-01T00:00:00.000Z')
    ]
    expect(layout(DOC, recs).contact).toBe(
      'Austin, TX · jordan.rivera@example.com · +1 512 555 0147 · https://old.example.test · https://mid.example.test'
    )
  })
  it('counts an unreviewed person record as one item to confirm, and marks the header', () => {
    const recs = withRec('rec_person', { prov: { sourceId: 's', quote: 'x', review: 'unreviewed' } })
    expect(arrange(DOC, recs).headerNeedsConfirm).toBe(true)
    expect(arrange(DOC, RESUME_RECORDS).headerNeedsConfirm).toBe(false)
    expect(needConfirming(DOC, recs)).toBe(needConfirming(DOC, RESUME_RECORDS) + 1)
  })
  it('marks and counts a heading built from an unreviewed position', () => {
    const groups = arrange(DOC, RESUME_RECORDS).sections.find((x) => x.section === 'experience')!.groups
    expect(groups.map((g) => [g.positionId, g.needsConfirm])).toEqual([
      ['rec_pos_senior', true],
      ['rec_pos_growth', false],
      ['rec_pos_dash', true]
    ])
    const confirmed = withRec('rec_pos_senior', { prov: { sourceId: 's', quote: 'x', review: 'confirmed' } })
    expect(needConfirming(DOC, confirmed)).toBe(needConfirming(DOC, RESUME_RECORDS) - 1)
  })
  it('counts a heading even when its position has no lines (the heading still reaches the file)', () => {
    const empty = { ...DOC, lines: [] }
    expect(needConfirming(empty, RESUME_RECORDS)).toBe(
      2 + codeLines(RESUME_RECORDS).filter((l) => l.needsConfirm).length
    )
  })
})

describe('a title in plain words (#54)', () => {
  it('sits beside the real title in the heading, never instead of it', () => {
    const recs = RESUME_RECORDS.map((r) =>
      r.id === 'rec_pos_growth' && r.kind === 'position' ? { ...r, plainTitle: 'growth and pricing lead' } : r
    ) as Rec[]
    const exp = layout(DOC, recs).sections.find((s) => s.title === 'Experience')!
    expect(exp.groups[1].heading).toBe(
      'Product Manager, Growth (growth and pricing lead) · Northwind Labs · Mar 2023 – Dec 2024'
    )
  })
})
