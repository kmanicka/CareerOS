// Adapted from Folio (same author), read path only.
// Parser checks on synthetic pages for the fictional Jordan Rivera, in the formats the
// Claude app's browser returns. No captured data is used.
import { describe, expect, it } from 'vitest'
import { pages } from '../../../test/fixtures/linkedinFixtures'
import {
  parseAbout,
  parseCertification,
  parseEducation,
  parseMonthYear,
  parseRange,
  parseRole,
  parseTop
} from './parse'
import { parseSection } from './read'
import { pageBody } from '../../../ingest/pageText'
import { TextIndex, pageUrl, parseTree } from './tree'

const V = 'https://www.linkedin.com/in/jordan-rivera-demo'
const section = (s: 'experience' | 'education' | 'skills' | 'certifications') => {
  const p = pages[s] as { tree: string; text?: string }
  return parseSection(parseTree(p.tree), new TextIndex(p.text ? pageBody(p.text) : ''), s)
}

describe('experience', () => {
  const exp = section('experience')
  it('reads a grouped company and a single role', () => {
    expect(exp).toHaveLength(3)
    expect(exp.map((r) => r.title)).toEqual([
      'Senior Product Manager, Monetization',
      'Product Manager, Growth',
      'Business Analyst'
    ])
  })
  it('takes company, type, place and dates for a role inside a group', () => {
    const r = exp[0]
    expect([r.title, r.company, r.employmentType, r.location, r.locationType, r.current]).toEqual([
      'Senior Product Manager, Monetization',
      'Northwind Labs',
      'Full-time',
      'Austin, Texas, United States',
      'Hybrid',
      true
    ])
    expect(r.start).toEqual({ month: 1, year: 2025 })
    expect(r.end).toEqual({})
    expect(r.remoteId).toBe('1100000001')
    expect(exp[1].start).toEqual({ month: 3, year: 2023 })
    expect(exp[1].end).toEqual({ month: 12, year: 2024 })
    expect(exp[1].current).toBe(false)
  })
  it('takes the full description from the page text, keeping paragraphs and bullets', () => {
    expect(exp[0].description).toBe(
      'Own pricing and packaging for the self-serve and sales-led plans. Led the move to usage-based pricing for 4,100 accounts.\n\n• Worked with finance and sales across three waves.'
    )
    expect(exp[1].description).toBe('Raised trial-to-active conversion from 31% to 37% across 14 experiments.')
  })
  it('reads a single role with the company on its own line', () => {
    const r = exp[2]
    expect([r.title, r.company, r.employmentType, r.location, r.locationType, r.remoteId]).toEqual([
      'Business Analyst',
      'Brightpath Consulting',
      '',
      'Denver, Colorado, United States',
      'On-site',
      '1100000003'
    ])
    expect(r.description).toBe('Advised clients on process and reporting before moving into product work.')
  })
})

describe('education', () => {
  it('reads school, degree, field, years and a description', () => {
    const edu = section('education')
    expect(edu).toHaveLength(2)
    expect([edu[0].school, edu[0].degree, edu[0].fieldOfStudy, edu[0].start, edu[0].end]).toEqual([
      'Lakeshore University',
      'Master of Business Administration',
      'Business Administration',
      { year: 2021 },
      { year: 2023 }
    ])
    expect(edu[0].description).toBe('Part-time program alongside a full-time product role.')
    expect([edu[1].degree, edu[1].fieldOfStudy, edu[1].end, edu[1].description]).toEqual([
      'Bachelor of Science',
      'Economics',
      { year: 2018 },
      ''
    ])
  })
})

describe('certifications', () => {
  const certs = section('certifications')
  it('skips the connected-apps note and reads each entry', () => {
    expect(certs).toHaveLength(2)
    expect([certs[0].name, certs[0].issuer, certs[0].issued, certs[0].credentialId, certs[0].remoteId]).toEqual([
      'Certified Product Owner',
      'Product Practice Council',
      { month: 1, year: 2025 },
      'CPO-482913',
      '4400000001'
    ])
  })
  it('unwraps the credential link and leaves it empty when there is none', () => {
    expect(certs[0].credentialUrl).toBe('https://certs.example.test/cpo-482913')
    expect([certs[1].name, certs[1].issuer, certs[1].credentialUrl, certs[1].issued]).toEqual([
      'Pricing Strategy Foundations',
      'Fabrikam Learning',
      '',
      { month: 9, year: 2023 }
    ])
  })
  it('reads a certificate that has no logo, right after the note', () => {
    const tree = `region "Primary content" [ref_65]
 button "Navigate back to profile main screen" [ref_66] type="button"
 generic "Licenses & certifications" [ref_67]
 link "Add a certification" [ref_68] href="${V}/details/certifications/edit/forms/new/"
 generic "Certifications from connected apps sync automatically and can't be edited on LinkedIn." [ref_69]
 generic "Sample Certificate" [ref_70]
 generic "Fabrikam Learning" [ref_71]
 generic "Issued Jan 2026" [ref_72]
 link "Edit license or certification Sample Certificate" [ref_73] href="${V}/details/certifications/edit/forms/5500000001/"
 presentation [ref_74]
 generic "Second Certificate" [ref_78]
 generic "Product Practice Council" [ref_79]
 generic "Issued Jan 2026" [ref_80]
 link "Edit license or certification Second Certificate" [ref_84] href="${V}/details/certifications/edit/forms/5500000002/"`
    const out = parseSection(parseTree(tree), new TextIndex(''), 'certifications')
    expect(out.map((c) => `${c.name}|${c.issuer}|${c.remoteId}`)).toEqual([
      'Sample Certificate|Fabrikam Learning|5500000001',
      'Second Certificate|Product Practice Council|5500000002'
    ])
  })
})

describe('skills', () => {
  it('takes names from the edit label, or the line before the link', () => {
    expect(section('skills').map((s) => `${s.name}#${s.remoteId}`)).toEqual([
      'Product strategy#3300000001',
      'Pricing and packaging#3300000002',
      'SQL#3300000003'
    ])
  })
})

describe('profile page', () => {
  const body = pageBody(pages.profile)
  it('reads name, headline and location', () => {
    expect(parseTop(body)).toEqual({
      name: 'Jordan Rivera',
      headline: 'Senior Product Manager, Monetization at Northwind Labs',
      location: 'Austin, Texas, United States'
    })
  })
  it('reads About with paragraphs kept and the "… more" tail removed', () => {
    expect(parseAbout(body)).toBe(
      'Senior product manager with eight years in B2B software.\n\nI grow teams through coaching and ship pricing changes that move revenue.'
    )
  })
  it('does not take the footer About link for the About section', () => {
    const footerFirst =
      'Jordan Rivera\n\nHeadline here\n\nAustin, Texas, United States\n\n·\n\nContact info\n\nAbout\n\nAccessibility\n\nTalent Solutions\n\nCareers'
    expect(parseAbout(footerFirst)).toBe('')
    expect(parseAbout(footerFirst.replace('Contact info', 'Contact info\n\nAbout\n\nReal text.\n\nTop skills'))).toBe(
      'Real text.'
    )
  })
})

describe('small parsers', () => {
  it('reads months and years', () => {
    expect(parseMonthYear('Sep 2023')).toEqual({ month: 9, year: 2023 })
    expect(parseMonthYear('September 2023')).toEqual({ month: 9, year: 2023 })
    expect(parseMonthYear('03/2021')).toEqual({ month: 3, year: 2021 })
    expect(parseMonthYear('2019')).toEqual({ year: 2019 })
    expect(parseMonthYear('soon')).toBeNull()
  })
  it('reads ranges, present, and ignores the duration after the dot', () => {
    expect(parseRange('Jan 2025 - Present · 1 yr 11 mos')).toEqual({
      start: { month: 1, year: 2025 },
      end: {},
      current: true
    })
    expect(parseRange('Mar 2023 - Dec 2024')).toMatchObject({ end: { month: 12, year: 2024 }, current: false })
    expect(parseRange('Austin, TX')).toBeNull()
  })
  it('reads a role and an education line list', () => {
    expect(parseRole(['Analyst', 'Full-time', 'Jan 2020 - Mar 2021', 'Remote'], 'Acme Analytics')).toMatchObject({
      title: 'Analyst',
      company: 'Acme Analytics',
      employmentType: 'Full-time',
      locationType: 'Remote',
      current: false
    })
    expect(parseEducation(['Lakeshore University', 'BSc, Economics', 'Grade: First', '2014 - 2018'])).toMatchObject({
      degree: 'BSc',
      fieldOfStudy: 'Economics',
      grade: 'First'
    })
    expect(parseCertification(['Name', 'Issuer', 'Issued 2020 · Expires Jan 2022'])).toMatchObject({
      issued: { year: 2020 },
      expires: { month: 1, year: 2022 }
    })
  })
})

describe('tree and text helpers', () => {
  it('cuts the tab context off the tree and reads nesting, hrefs and links', () => {
    const nodes = parseTree(pages.experience.tree)
    expect(nodes.at(-1)?.name).toBe('Who your viewers also viewed')
    const inner = nodes.find((n) => n.name === 'Senior Product Manager, Monetization')!
    expect(inner.inLink).toBeGreaterThanOrEqual(0)
    expect(nodes[inner.inLink].href).toContain('/edit/forms/1100000001/')
    expect(inner.depth).toBe(4)
  })
  it('reads the body and url of get_page_text output', () => {
    expect(pageUrl(pages.profile)).toBe(`${V}/`)
    expect(pageBody(pages.profile).startsWith('Jordan Rivera')).toBe(true)
  })
  it('finds a cut name in text that has line breaks', () => {
    const idx = new TextIndex('First line\n\nsecond   line here')
    expect(idx.find('line second line')).toBe(6)
    expect(idx.find('First line second line')).toBe(0)
    expect(idx.find('nowhere')).toBe(-1)
  })
})
