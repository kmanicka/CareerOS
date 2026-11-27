import { describe, expect, it } from 'vitest'
import { quoteInSource } from '../../honesty/checks'
import type { FolioProfile } from './folio/types'
import { emptyProfile } from './folio/types'
import { linkedInDrafts, toSourceText } from './toSource'

const twoJobs = (): FolioProfile => ({
  ...emptyProfile('jordan-rivera-demo', 'https://www.linkedin.com/in/jordan-rivera-demo/'),
  intro: {
    firstName: 'Jordan',
    lastName: 'Rivera',
    headline: 'Senior Product Manager, Monetization',
    location: 'Austin, Texas, United States'
  },
  about: 'Senior product manager with eight years in B2B software.',
  experience: [
    {
      title: 'Senior Product Manager, Monetization',
      company: 'Northwind Labs',
      employmentType: 'Full-time',
      location: 'Austin, Texas, United States',
      locationType: 'Hybrid',
      start: { month: 1, year: 2025 },
      end: {},
      current: true,
      description: 'Own pricing and packaging.'
    },
    {
      title: 'Product Manager, Dashboards',
      company: 'Acme Analytics',
      employmentType: '',
      location: 'Denver, Colorado, United States',
      locationType: '',
      start: { month: 1, year: 2022 },
      end: { month: 2, year: 2023 },
      current: false,
      description: ''
    }
  ],
  skills: [{ name: 'Product strategy' }, { name: 'SQL' }, { name: 'Go' }]
})

describe('toSourceText and linkedInDrafts', () => {
  it('maps a two-position profile to one person, two positions and one skill per skill', () => {
    const drafts = linkedInDrafts(twoJobs())
    expect(drafts.map((d) => d.kind)).toEqual(['person', 'position', 'position', 'skill', 'skill', 'skill'])
    expect(drafts[0]).toMatchObject({
      kind: 'person',
      name: 'Jordan Rivera',
      headline: 'Senior Product Manager, Monetization',
      location: 'Austin, Texas, United States'
    })
    expect(drafts[1]).toMatchObject({
      kind: 'position',
      organization: 'Northwind Labs',
      title: 'Senior Product Manager, Monetization',
      start: '2025-01',
      end: 'present'
    })
    expect(drafts[2]).toMatchObject({
      kind: 'position',
      organization: 'Acme Analytics',
      start: '2022-01',
      end: '2023-02'
    })
  })

  it('gives every draft a quote that is in the source text', () => {
    const p = twoJobs()
    const text = toSourceText(p)
    const drafts = linkedInDrafts(p)
    for (const d of drafts) expect(quoteInSource(d.prov.quote, text), d.prov.quote).toBe(true)
    // short skill names too: the quote is the whole line, so "Go" is not lost
    expect(drafts.at(-1)!.prov.quote).toBe('Skill: Go')
  })

  it('puts a year, a month and "present" in each position quote that its dates came from', () => {
    const [, a, b] = linkedInDrafts(twoJobs())
    expect(a.prov.quote).toMatch(/Jan 2025 - Present/)
    expect(b.prov.quote).toMatch(/Jan 2022 - Feb 2023/)
  })

  it('writes the same text and the same drafts every time', () => {
    expect(toSourceText(twoJobs())).toBe(toSourceText(twoJobs()))
    expect(linkedInDrafts(twoJobs())).toEqual(linkedInDrafts(twoJobs()))
  })

  it('maps education and certificates, and leaves entries without a name out', () => {
    const p = twoJobs()
    p.education = [
      {
        school: 'Lakeshore University',
        degree: 'Master of Business Administration',
        fieldOfStudy: 'Business Administration',
        start: { year: 2021 },
        end: { year: 2023 },
        grade: '',
        description: ''
      },
      { school: '', degree: 'x', fieldOfStudy: '', start: {}, end: {}, grade: '', description: '' }
    ]
    p.certifications = [
      {
        name: 'Certified Product Owner',
        issuer: 'Product Practice Council',
        issued: { month: 1, year: 2025 },
        expires: {},
        credentialId: 'CPO-482913',
        credentialUrl: ''
      },
      { name: '', issuer: 'Nobody', issued: {}, expires: {}, credentialId: '', credentialUrl: '' }
    ]
    const drafts = linkedInDrafts(p)
    expect(drafts.find((d) => d.kind === 'education')).toMatchObject({
      school: 'Lakeshore University',
      degree: 'Master of Business Administration',
      field: 'Business Administration',
      end: '2023'
    })
    expect(drafts.find((d) => d.kind === 'credential')).toMatchObject({
      name: 'Certified Product Owner',
      issuer: 'Product Practice Council',
      issued: '2025-01'
    })
    expect(drafts.filter((d) => d.kind === 'education' || d.kind === 'credential')).toHaveLength(2)
    const text = toSourceText(p)
    for (const d of drafts) expect(quoteInSource(d.prov.quote, text)).toBe(true)
  })

  it('has no person draft when the profile has no name, and does not invent fields', () => {
    const p = emptyProfile('x', 'https://www.linkedin.com/in/x/')
    expect(linkedInDrafts(p)).toEqual([])
    const [person] = linkedInDrafts({ ...p, intro: { firstName: 'Jordan', lastName: '', headline: '', location: '' } })
    expect(person).toEqual({ kind: 'person', name: 'Jordan', prov: { quote: 'Name: Jordan' } })
  })

  it('does not put descriptions into quotes', () => {
    const [, a] = linkedInDrafts(twoJobs())
    expect(a.prov.quote).not.toContain('Own pricing')
    expect(toSourceText(twoJobs())).toContain('Own pricing and packaging.')
  })
})
