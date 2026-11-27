import type { DraftRec } from '../../ai/tasks/readResume'
import type { FolioProfile, MonthYear } from './folio/types'

// Deterministic: the same profile always gives the same text and the same drafts. No Claude call.
// Every draft's quote is lines copied from the text built here, so it always passes the quote check.

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
const pad = (n: number) => String(n).padStart(2, '0')

const shown = (d: MonthYear): string =>
  d.year ? (d.month && d.month >= 1 && d.month <= 12 ? `${MON[d.month - 1]} ${d.year}` : String(d.year)) : ''
const iso = (d: MonthYear): string | undefined =>
  d.year ? (d.month && d.month >= 1 && d.month <= 12 ? `${d.year}-${pad(d.month)}` : String(d.year)) : undefined
const rangeText = (start: MonthYear, end: MonthYear, current = false): string => {
  const a = shown(start)
  const b = current ? 'Present' : shown(end)
  return a && b ? `${a} - ${b}` : a || b
}
const lines = (...xs: (string | undefined)[]) => xs.filter((x): x is string => !!x && x.trim() !== '')

interface Built {
  text: string
  drafts: DraftRec[]
}

function build(p: FolioProfile): Built {
  const out: string[] = []
  const drafts: DraftRec[] = []
  const block = (heading: string | null, body: string[]) => {
    out.push(...(heading ? [heading] : []), ...body, '')
  }

  out.push(`LinkedIn profile: ${p.url}`, '')

  const name = clean(`${p.intro.firstName} ${p.intro.lastName}`)
  if (name) {
    const headline = clean(p.intro.headline)
    const location = clean(p.intro.location)
    const head = lines(`Name: ${name}`, headline && `Headline: ${headline}`, location && `Location: ${location}`)
    block(null, head)
    drafts.push({
      kind: 'person',
      name,
      ...(headline ? { headline } : {}),
      ...(location ? { location } : {}),
      prov: { quote: head.join('\n') }
    })
  }

  const about = p.about.trim()
  if (about) block('About', [about])

  const jobs = p.experience.filter((e) => clean(e.title) && clean(e.company))
  if (jobs.length) {
    out.push('Experience')
    for (const e of jobs) {
      const title = clean(e.title)
      const company = clean(e.company)
      const location = clean(e.location)
      const dates = rangeText(e.start, e.end, e.current)
      const head = lines(
        `${title} at ${company}`,
        dates && [dates, clean(e.employmentType)].filter(Boolean).join(' · '),
        location && [location, clean(e.locationType)].filter(Boolean).join(' · ')
      )
      out.push(...head, ...(e.description.trim() ? [e.description.trim()] : []), '')
      const start = iso(e.start)
      const end = e.current ? 'present' : iso(e.end)
      drafts.push({
        kind: 'position',
        organization: company,
        title,
        ...(start ? { start } : {}),
        ...(end ? { end } : {}),
        ...(location ? { location } : {}),
        prov: { quote: head.join('\n') }
      })
    }
  }

  const schools = p.education.filter((e) => clean(e.school))
  if (schools.length) {
    out.push('Education')
    for (const e of schools) {
      const school = clean(e.school)
      const degree = clean(e.degree)
      const field = clean(e.fieldOfStudy)
      const dates = rangeText(e.start, e.end)
      const head = lines(school, [degree, field].filter(Boolean).join(', '), dates)
      out.push(...head, ...(e.description.trim() ? [e.description.trim()] : []), '')
      const end = iso(e.end)
      drafts.push({
        kind: 'education',
        school,
        ...(degree ? { degree } : {}),
        ...(field ? { field } : {}),
        ...(end ? { end } : {}),
        prov: { quote: head.join('\n') }
      })
    }
  }

  const certs = p.certifications.filter((c) => clean(c.name))
  if (certs.length) {
    out.push('Licenses and certifications')
    for (const c of certs) {
      const cname = clean(c.name)
      const issuer = clean(c.issuer)
      const issued = shown(c.issued)
      const head = lines(cname, issuer, issued && `Issued ${issued}`)
      out.push(...head, '')
      const date = iso(c.issued)
      drafts.push({
        kind: 'credential',
        name: cname,
        ...(issuer ? { issuer } : {}),
        ...(date ? { issued: date } : {}),
        prov: { quote: head.join('\n') }
      })
    }
  }

  const skills = p.skills.map((s) => clean(s.name)).filter(Boolean)
  if (skills.length) {
    out.push('Skills')
    for (const s of skills) {
      out.push(`Skill: ${s}`)
      drafts.push({ kind: 'skill', name: s, prov: { quote: `Skill: ${s}` } })
    }
    out.push('')
  }

  return {
    text:
      out
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim() + '\n',
    drafts
  }
}

/** The profile as plain text. It is the source the records are quoted from. */
export function toSourceText(profile: FolioProfile): string {
  return build(profile).text
}

/** One person, a position per job, an education per school, a credential per certificate and a skill per skill. */
export function linkedInDrafts(profile: FolioProfile): DraftRec[] {
  return build(profile).drafts
}
