import { describe, expect, it } from 'vitest'
import { createRepo } from '../../model/repo'
import type { Achievement, Link, Person, Position, Rec, Source } from '../../model/types'
import { localRuntime } from '../../runtime/local'
import { linkedInDrafts, toSourceText } from '../../features/linkedin/toSource'
import { emptyProfile } from '../../features/linkedin/folio/types'
import { checkLines } from './writeResume'
import { layout } from '../../export/resumeModel'
import { readLink } from './readLink'
import { addSourceAndRead, applyDrafts, cleanDrafts, type DraftRec } from './readResume'

// Review A, probe r1: Claude's fields say something its quotes do not.
const resume = 'Jordan Rivera\njordan@example.com\nProduct Manager, Northwind Labs, 2021 - 2024\n- Grew revenue 30% by redesigning onboarding\nSkills: Google Analytics, Microsoft Excel, Amazon Web Services\nLinkedIn' + ' filler text.'.repeat(30)
const probeAnswer = { records: [
  { kind: 'person', name: 'Jordan Rivera', email: 'jordan.rivera@gmail.com', prov: { quote: 'Jordan Rivera' } },
  { kind: 'position', organization: 'Google', title: 'Director of Product', start: '2021-03', end: 'present', prov: { quote: 'Product Manager, Northwind Labs, 2021 - 2024' } },
  { kind: 'achievement', text: 'Grew revenue 45% by redesigning onboarding', numbers: ['45%'], positionRef: 1, prov: { quote: 'Grew revenue' } },
  { kind: 'skill', name: 'Kubernetes', prov: { quote: 'Google Analytics' } },
  { kind: 'skill', name: 'Google Analytics', prov: { quote: 'Google Analytics' } },
  { kind: 'skill', name: 'Amazon Web Services', prov: { quote: 'Amazon Web Services' } },
  { kind: 'link', label: 'LinkedIn', url: 'https://www.linkedin.com/in/jordan-rivera-pm', prov: { quote: 'LinkedIn' } }
] }
const src = (text: string, over: Partial<Source> = {}): Source => ({ id: 'src_1', kind: 'resume', name: 'r', text, addedAt: '2026-01-01', ...over })
const fresh = () => {
  const rt = localRuntime({ ai: { readResume: probeAnswer as never } })
  return { rt, repo: createRepo(rt.store) }
}
const one = async (draft: Record<string, unknown>, text: string, over: Partial<Source> = {}) => {
  const { repo } = fresh()
  const s = src(text, over)
  await repo.sources.put(s)
  const d = await applyDrafts(repo, s, [draft as DraftRec])
  return { d, recs: await repo.records.all() }
}

describe('a draft is kept only when its own quote holds its fields (probe r1)', () => {
  it('drops the invented position, achievement, skill, email and link, and counts them', async () => {
    const { rt, repo } = fresh()
    const d = await addSourceAndRead(repo, rt, src(resume))
    expect(d).toEqual({ added: 2, dropped: 5, skipped: 0 })
    const recs = await repo.records.all()
    expect(recs.map((r) => r.kind === 'skill' ? r.name : r.kind).sort()).toEqual(['Amazon Web Services', 'Google Analytics'])
    const all = JSON.stringify(recs)
    for (const word of ['Google"', 'Director', '45%', 'Kubernetes', 'gmail', 'jordan-rivera-pm']) expect(all).not.toContain(word)
  })

  it('so the probe lines no longer pass and no heading or contact line is made from them', async () => {
    const { rt, repo } = fresh()
    await addSourceAndRead(repo, rt, src(resume))
    const recs = await repo.records.all()
    const ga = recs.find((r) => r.kind === 'skill' && r.name === 'Google Analytics')!
    const c = checkLines([
      { section: 'summary', text: 'Product leader with Google and Amazon experience who grew revenue 45%', restsOn: [ga.id] },
      { section: 'skills', text: 'Kubernetes', restsOn: [ga.id] }
    ] as never, recs, [])
    expect(c.lines).toHaveLength(0)
    const page = layout({ id: 'd', targetId: 't', createdAt: 'x', lines: [] }, recs)
    expect(page.contact).toBe('')
    expect(page.sections).toEqual([])
  })

  it('keeps a person whose name and email are written, and drops one whose email is not', async () => {
    expect((await one({ kind: 'person', name: 'Jordan Rivera', email: 'jordan@example.com', prov: { quote: 'Jordan Rivera' } }, resume)).d.added).toBe(1)
    expect((await one({ kind: 'person', name: 'Jordan Rivera', email: 'jordan.rivera@gmail.com', prov: { quote: 'Jordan Rivera' } }, resume)).d).toEqual({ added: 0, dropped: 1, skipped: 0 })
    expect((await one({ kind: 'person', name: 'Jordan Rivers', prov: { quote: 'Jordan Rivera' } }, resume)).d.dropped).toBe(1)
    expect((await one({ kind: 'person', name: 'Jordan Rivera', phone: '+1 512 555 0199', prov: { quote: 'Jordan Rivera' } }, resume)).d.dropped).toBe(1)
  })

  it('checks organization, title, school, degree, issuer and skill names against the quote, short names too', async () => {
    const t = 'Northwind Labs, Product Manager, 2021\nBSc Economics, Lakeshore University, 2018\nCertified Product Owner, Product Practice Council, 2025\nSkills: Go, R, SQL'
    const ok = async (d: Record<string, unknown>) => (await one(d, t)).d.added
    expect(await ok({ kind: 'position', organization: 'Northwind Labs', title: 'Product Manager', prov: { quote: 'Northwind Labs, Product Manager, 2021' } })).toBe(1)
    expect(await ok({ kind: 'position', organization: 'Northwind Labs', title: 'Senior Product Manager', prov: { quote: 'Northwind Labs, Product Manager, 2021' } })).toBe(0)
    expect(await ok({ kind: 'education', school: 'Lakeshore University', degree: 'BSc', prov: { quote: 'BSc Economics, Lakeshore University, 2018' } })).toBe(1)
    expect(await ok({ kind: 'education', school: 'Lakeshore University', degree: 'MBA', prov: { quote: 'BSc Economics, Lakeshore University, 2018' } })).toBe(0)
    expect(await ok({ kind: 'credential', name: 'Certified Product Owner', issuer: 'Scrum Alliance', prov: { quote: 'Certified Product Owner, Product Practice Council, 2025' } })).toBe(0)
    expect(await ok({ kind: 'skill', name: 'Go', prov: { quote: 'Skills: Go, R, SQL' } })).toBe(1)
    expect(await ok({ kind: 'skill', name: 'R', prov: { quote: 'Skills: Go, R, SQL' } })).toBe(1)
    expect(await ok({ kind: 'skill', name: 'Rust', prov: { quote: 'Skills: Go, R, SQL' } })).toBe(0)
  })

  it('checks an achievement\'s figures, names and numbers list against its quote', async () => {
    const t = 'Grew revenue 30% by redesigning onboarding at Northwind'
    const q = { prov: { quote: t } }
    expect((await one({ kind: 'achievement', text: t, numbers: ['30%'], ...q }, t)).d.added).toBe(1)
    expect((await one({ kind: 'achievement', text: 'Grew revenue 45% by redesigning onboarding at Northwind', numbers: [], ...q }, t)).d.dropped).toBe(1)
    expect((await one({ kind: 'achievement', text: 'Grew revenue 30% by redesigning onboarding at Google', numbers: [], ...q }, t)).d.dropped).toBe(1)
    expect((await one({ kind: 'achievement', text: t, numbers: ['45%'], ...q }, t)).d.dropped).toBe(1)
  })

  it('keeps a link only when its url is written in the source', async () => {
    const t = 'Jordan Rivera\nlinkedin.com/in/jordan-rivera-demo | https://jordanrivera.example.test\nLinkedIn'
    const link = (url: string) => ({ kind: 'link', label: 'LinkedIn', url, prov: { quote: 'LinkedIn' } })
    expect((await one(link('https://www.linkedin.com/in/jordan-rivera-demo'), t)).d.added).toBe(1)
    expect((await one(link('https://jordanrivera.example.test/'), t)).d.added).toBe(1)
    expect((await one(link('https://www.linkedin.com/in/jordan-rivera-pm'), t)).d.dropped).toBe(1)
    expect((await one(link('https://www.linkedin.com/in/jordan-rivera'), t)).d.dropped).toBe(1)
  })
})

describe('dates must be named in the quote', () => {
  const pos = (start: string | undefined, end: string | undefined, quote: string) =>
    ({ kind: 'position', organization: 'Acme', title: 'PM', ...(start ? { start } : {}), ...(end ? { end } : {}), prov: { quote } }) as DraftRec

  it('keeps a month only when the quote names it, otherwise keeps the year (probe r2)', () => {
    const [r] = cleanDrafts({ records: [pos('2019-07', 'present', 'PM, Acme, 2019 - known for onboarding work')] }).records as Position[]
    expect(r.start).toBe('2019')
    expect(r.end).toBeUndefined()
    const [s] = cleanDrafts({ records: [pos('2021-03', '2024-12', 'PM, Acme, Mar 2021 - 12/2024')] }).records as Position[]
    expect(s.start).toBe('2021-03')
    expect(s.end).toBe('2024-12')
    const [u] = cleanDrafts({ records: [pos('2021-03', '2024-06', 'PM, Acme, March 2021 - 2024-06')] }).records as Position[]
    expect([u.start, u.end]).toEqual(['2021-03', '2024-06'])
    const [v] = cleanDrafts({ records: [pos('2021-04', undefined, 'PM, Acme, March 2021')] }).records as Position[]
    expect(v.start).toBe('2021')
  })

  it('takes "present" only from a whole word for it', () => {
    const end = (quote: string) => (cleanDrafts({ records: [pos('2019', 'present', `PM, Acme, 2019 - ${quote}`)] }).records[0] as Position).end
    for (const q of ['present', 'Present', 'current', 'currently', 'now', 'to date']) expect(end(q), q).toBe('present')
    for (const q of ['known for onboarding', 'presentations', 'currency work', 'nowhere', 'update']) expect(end(q), q).toBeUndefined()
  })

  it('applies the same rules when drafts are saved, not only in the task check', async () => {
    const { d, recs } = await one(pos('2019-07', 'present', 'PM, Acme, 2019 - known for onboarding work') as never, 'PM, Acme, 2019 - known for onboarding work')
    expect(d.added).toBe(1)
    expect(recs[0]).toMatchObject({ start: '2019' })
    expect(recs[0]).not.toHaveProperty('end')
  })
})

describe('LinkedIn drafts built by code pass the same gate', () => {
  it('keeps every draft from a profile', async () => {
    const p = {
      ...emptyProfile('jordan-rivera-demo', 'https://www.linkedin.com/in/jordan-rivera-demo/'),
      intro: { firstName: 'Jordan', lastName: 'Rivera', headline: 'Senior Product Manager, Monetization', location: 'Austin, Texas, United States' },
      experience: [{
        title: 'Senior Product Manager, Monetization', company: 'Northwind Labs', employmentType: 'Full-time', location: 'Austin, Texas, United States', locationType: 'Hybrid',
        start: { month: 1, year: 2025 }, end: {}, current: true, description: 'Own pricing and packaging.'
      }],
      education: [{ school: 'Lakeshore University', degree: 'BSc', fieldOfStudy: 'Economics', start: { year: 2014 }, end: { month: 6, year: 2018 }, description: '' }],
      certifications: [{ name: 'Certified Product Owner', issuer: 'Product Practice Council', issued: { month: 3, year: 2025 } }],
      skills: [{ name: 'SQL' }, { name: 'Go' }]
    } as never
    const drafts = linkedInDrafts(p)
    const { repo } = fresh()
    const s = src(toSourceText(p), { kind: 'linkedin' })
    await repo.sources.put(s)
    const d = await applyDrafts(repo, s, drafts)
    expect(d).toEqual({ added: drafts.length, dropped: 0, skipped: 0 })
    const recs = await repo.records.all()
    expect(recs.find((r) => r.kind === 'position')).toMatchObject({ start: '2025-01', end: 'present' })
    expect(recs.find((r) => r.kind === 'education')).toMatchObject({ end: '2018-06' })
    expect(recs.find((r) => r.kind === 'credential')).toMatchObject({ issued: '2025-03' })
  })
})

describe('readLink: a link must be written on the page, or be the page itself (probe r1)', () => {
  const page = 'Jordan Rivera portfolio. Contact me. Projects listed below.'.repeat(5) + ' https://github.com/jordan'
  const run = (url: string, pageUrl = 'https://github.com/jordan') =>
    readLink.check!({ records: [{ kind: 'link', label: 'GitHub', url, prov: { quote: 'Projects listed below' } } as DraftRec] },
      { source: { id: 's', kind: 'link', name: 'p', url: pageUrl, text: page, addedAt: '' } }).records
  it('drops another account on the same host', () => {
    expect(run('https://github.com/someoneelse')).toEqual([])
  })
  it('keeps the page\'s own url, written or not', () => {
    expect(run('https://github.com/jordan')).toHaveLength(1)
    expect(run('https://www.github.com/jordan-demo/', 'https://github.com/jordan-demo')).toHaveLength(1)
  })
})

describe('the saved records keep their own types', () => {
  it('saves a sourced link and a person', async () => {
    const t = 'Jordan Rivera\nhttps://jordanrivera.example.test'
    const a = await one({ kind: 'link', label: 'Site', url: 'https://jordanrivera.example.test', prov: { quote: 'https://jordanrivera.example.test' } }, t)
    expect((a.recs[0] as Link).url).toBe('https://jordanrivera.example.test')
    const b = await one({ kind: 'person', name: 'Jordan Rivera', prov: { quote: 'Jordan Rivera' } }, t)
    expect((b.recs[0] as Person).name).toBe('Jordan Rivera')
    const c = await one({ kind: 'achievement', text: 'Jordan Rivera', numbers: [], prov: { quote: 'Jordan Rivera' } }, t)
    expect((c.recs[0] as Achievement).numbers).toEqual([])
    expect((c.recs as Rec[]).length).toBe(1)
  })
})
