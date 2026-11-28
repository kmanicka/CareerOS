import { inspectLine, type ResumeProblem } from '../honesty/resumeLines'
import type { Id, Position, Rec, ResumeDoc, ResumeLine, Section } from '../model/types'

// The resume as a page: headings come from the profile records, lines from the document.
// Every line is checked again against the records each time the page is made, so a stale line never reaches a file.

const SECTIONS: Section[] = ['summary', 'experience', 'skills', 'education', 'credentials']
/** @internal test seam */
export const SECTION_TITLES: Record<Section, string> = {
  summary: 'Summary',
  experience: 'Experience',
  skills: 'Skills',
  education: 'Education',
  credentials: 'Credentials'
}
/** Lines whose words the person may retype. The others are names from the profile. */
export const EDITABLE: Section[] = ['summary', 'experience']

export type Problem = ResumeProblem | 'empty' | 'locked' | 'gone'
export const PROBLEM_WORDS: Record<Problem, string> = {
  'number-not-in-records': "This number isn't in your profile. Add the achievement first, or change the number.",
  'no-basis': 'This line no longer rests on anything in your profile.',
  'unknown-record': 'This line no longer rests on anything in your profile.',
  'wrong-basis': 'This line no longer rests on anything in your profile.',
  'term-not-in-records': "A name or term in this line isn't in your profile. Add it there first, or change the line.",
  'rejected-record': 'This line rests on something you rejected.',
  empty: "A line can't be empty. Remove it instead.",
  locked: 'This line comes from your profile. Change it there, or remove it here.',
  gone: "This line isn't in the resume any more."
}

/** The reason in words. A term or spelled-out number that is not in the profile is named. */
export const wordsFor = (problem: Problem, term?: string): string =>
  term && (problem === 'term-not-in-records' || problem === 'number-not-in-records')
    ? `"${term}" isn't in your profile. Add it there first, or change the line.`
    : PROBLEM_WORDS[problem]

type CheckedLine = Omit<ResumeLine, 'id'>
/** `generated` lines are written from the current records every time and are not stored in the document. */
export interface ArrLine {
  line: ResumeLine
  problem: ResumeProblem | null
  term?: string
  generated?: boolean
}
/** `needsConfirm` on a group: its heading comes from a position record the person has not confirmed. */
interface ArrGroup {
  positionId?: Id
  heading?: string
  needsConfirm?: boolean
  lines: ArrLine[]
}
export interface ArrSection {
  section: Section
  title: string
  groups: ArrGroup[]
}
/** `headerNeedsConfirm`: the name and contact details come from a person record the person has not confirmed. */
export interface Arranged {
  name: string
  contact: string
  headerNeedsConfirm: boolean
  sections: ArrSection[]
  orphans: ArrLine[]
}

const byIdOf = (records: Rec[]) => new Map<Id, Rec>(records.map((r) => [r.id, r]))
const live = <T extends Rec['kind']>(records: Rec[], kind: T) =>
  records.filter((r): r is Extract<Rec, { kind: T }> => r.kind === kind && r.prov.review !== 'rejected')

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function dateWords(d: string): string {
  const t = d.trim()
  if (t.toLowerCase() === 'present') return 'Present'
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(t)
  return m ? `${MONTHS[+m[2] - 1]} ${m[1]}` : t
}
const monthKey = (d: string | undefined, edge: 'start' | 'end'): string => {
  const t = (d ?? '').trim()
  if (/^\d{4}$/.test(t)) return `${t}-${edge === 'end' ? '12' : '01'}`
  return /^\d{4}-\d{2}$/.test(t) ? t : ''
}
const endKey = (p: Position): string =>
  p.end?.trim().toLowerCase() === 'present' ? '9999-99' : monthKey(p.end ?? p.start, 'end')

/** "Title · Organization · Jan 2025 – Present", from the position record alone. */
function headingOf(p: Position): string {
  const start = p.start?.trim() ? dateWords(p.start) : ''
  const end = p.end?.trim() ? dateWords(p.end) : ''
  const dates =
    start && end ? `${start} – ${end}` : start ? `From ${start}` : end === 'Present' ? end : end ? `Until ${end}` : ''
  // A plain-words title the person typed sits beside the real title, never instead of it.
  const title = p.plainTitle?.trim() ? `${p.title} (${p.plainTitle.trim()})` : p.title
  return [title, p.organization, dates].filter(Boolean).join(' · ')
}

/** Positions that are not rejected: a current role first, then the newest end, then the newest start. */
function positionsOf(records: Rec[]): Position[] {
  return live(records, 'position')
    .map((p, i) => ({ p, i }))
    .sort(
      (a, b) =>
        endKey(b.p).localeCompare(endKey(a.p)) ||
        monthKey(b.p.start, 'start').localeCompare(monthKey(a.p.start, 'start')) ||
        a.i - b.i
    )
    .map(({ p }) => p)
}

/**
 * The page's header: the person's name, and one line of the contact details that are there. Location, email and phone
 * come from the person record; links only from confirmed link records, the first two saved.
 */
function headerOf(records: Rec[]): { name: string; contact: string; headerNeedsConfirm: boolean } {
  const person = live(records, 'person')[0]
  const links = live(records, 'link')
    .filter((l) => l.prov.review === 'confirmed')
    .map((l, i) => ({ l, i }))
    .sort((a, b) => (a.l.updatedAt < b.l.updatedAt ? -1 : a.l.updatedAt > b.l.updatedAt ? 1 : a.i - b.i))
    .slice(0, 2)
    .map(({ l }) => l.url)
  const contact = [person?.location, person?.email, person?.phone, ...links].filter(
    (x): x is string => !!x && x.trim() !== ''
  )
  return {
    name: person?.name.trim() ?? '',
    contact: contact.join(' · '),
    headerNeedsConfirm: person?.prov.review === 'unreviewed'
  }
}

/** The document's lines in sections and positions, each checked against the records as they are now. */
export function arrange(doc: ResumeDoc, records: Rec[]): Arranged {
  const byId = byIdOf(records)
  const judge = (l: ResumeLine): ArrLine => {
    const r = inspectLine(l, byId)
    return r.ok
      ? { line: { ...l, needsConfirm: r.needsConfirm }, problem: null }
      : { line: { ...l, needsConfirm: false }, problem: r.problem, ...(r.term ? { term: r.term } : {}) }
  }
  // Education and credentials are written from the records as they are now; any stored in an older document are ignored.
  const judged: ArrLine[] = [
    ...doc.lines.filter((l) => l.section !== 'education' && l.section !== 'credentials').map(judge),
    ...codeLines(records).map((c) => ({ ...judge({ ...c, id: `gen_${c.restsOn[0]}` }), generated: true }))
  ]
  const positions = positionsOf(records)
  const placed = new Set(positions.map((p) => p.id))
  const sections: ArrSection[] = []
  for (const section of SECTIONS) {
    const mine = judged.filter((j) => j.line.section === section)
    if (section === 'experience') {
      if (positions.length === 0) continue
      const groups = positions.map((p) => ({
        positionId: p.id,
        heading: headingOf(p),
        needsConfirm: p.prov.review === 'unreviewed',
        lines: mine.filter((j) => j.line.positionId === p.id)
      }))
      sections.push({ section, title: SECTION_TITLES[section], groups })
    } else if (mine.length > 0) {
      sections.push({ section, title: SECTION_TITLES[section], groups: [{ lines: mine }] })
    }
  }
  const orphans = judged.filter(
    (j) => j.line.section === 'experience' && !(j.line.positionId && placed.has(j.line.positionId))
  )
  return { ...headerOf(records), sections, orphans }
}

export interface ResumePage {
  name: string
  contact: string
  sections: {
    title: string
    style: 'paragraphs' | 'bullets' | 'inline'
    groups: { heading?: string; lines: string[] }[]
  }[]
}
const STYLE: Record<Section, ResumePage['sections'][number]['style']> = {
  summary: 'paragraphs',
  experience: 'bullets',
  skills: 'inline',
  education: 'paragraphs',
  credentials: 'paragraphs'
}

/** What goes into a file: the header, then each section's lines that still rest on the records, empty sections left out. */
export function layout(doc: ResumeDoc, records: Rec[]): ResumePage {
  const a = arrange(doc, records)
  const sections: ResumePage['sections'] = []
  for (const s of a.sections) {
    const groups = s.groups.map((g) => ({
      ...(g.heading ? { heading: g.heading } : {}),
      lines: g.lines.filter((l) => !l.problem).map((l) => l.line.text)
    }))
    if (s.section !== 'experience' && groups.every((g) => g.lines.length === 0)) continue
    sections.push({ title: s.title, style: STYLE[s.section], groups })
  }
  return { name: a.name, contact: a.contact, sections }
}

/** The page as plain text, for the redline between versions. */
export function pageText(page: ResumePage): string {
  const out: string[] = [page.name, page.contact].filter(Boolean)
  for (const s of page.sections) {
    out.push('', s.title)
    for (const g of s.groups) {
      if (g.heading) out.push(g.heading)
      if (s.style === 'inline') out.push(g.lines.join(', '))
      else out.push(...g.lines)
    }
  }
  return out.join('\n')
}

/**
 * How many lines that will be downloaded rest on something the person has not confirmed: the lines themselves, each
 * position heading built from an unconfirmed position, and the header (one item) when the person record is unconfirmed.
 */
export function needConfirming(doc: ResumeDoc, records: Rec[]): number {
  const a = arrange(doc, records)
  const groups = a.sections.flatMap((s) => s.groups)
  const lines = groups.flatMap((g) => g.lines).filter((l) => !l.problem && l.line.needsConfirm).length
  return lines + groups.filter((g) => g.needsConfirm).length + (a.headerNeedsConfirm ? 1 : 0)
}

/**
 * Education and credentials lines, one per record, written from the record alone.
 * @internal test seam
 */
export function codeLines(records: Rec[]): CheckedLine[] {
  const byId = byIdOf(records)
  const year = (d?: string) => /^\d{4}/.exec(d?.trim() ?? '')?.[0]
  const j = (xs: (string | undefined)[]) =>
    xs
      .filter((x): x is string => !!x && x.trim() !== '')
      .map((x) => x.trim())
      .join(', ')
  const newest = <T extends { d?: string }>(xs: T[]) =>
    xs
      .map((x, i) => ({ x, i }))
      .sort((a, b) => (year(b.x.d) ?? '').localeCompare(year(a.x.d) ?? '') || a.i - b.i)
      .map(({ x }) => x)
  const edu = newest(
    live(records, 'education').map((r) => ({
      d: r.end,
      line: { section: 'education' as const, text: j([r.degree, r.field, r.school, year(r.end)]), restsOn: [r.id] }
    }))
  )
  const cred = newest(
    live(records, 'credential').map((r) => ({
      d: r.issued,
      line: { section: 'credentials' as const, text: j([r.name, r.issuer, year(r.issued)]), restsOn: [r.id] }
    }))
  )
  return [...edu, ...cred].flatMap(({ line }) => {
    const r = inspectLine(line, byId)
    return r.ok ? [{ ...line, needsConfirm: r.needsConfirm }] : []
  })
}

/** `<Name>-<Company>-resume.<ext>`: anything outside letters, digits and hyphen becomes a hyphen; empty parts are left out. */
export function fileNameFor(name: string, company: string, ext: 'docx' | 'pdf'): string {
  const part = (s: string) =>
    s
      .replace(/[^A-Za-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
  return `${[part(name), part(company), 'resume'].filter(Boolean).join('-')}.${ext}`
}

/** The versions made for one job, newest first. */
export const versionsFor = (all: ResumeDoc[], targetId: Id): ResumeDoc[] =>
  all
    .filter((d) => d.targetId === targetId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))

export type EditResult = { ok: true; doc: ResumeDoc } | { ok: false; problem: Problem; term?: string }

/** Retypes one line if the new words still rest on its records. The line keeps what it rests on. */
export function applyEdit(doc: ResumeDoc, lineId: Id, text: string, records: Rec[]): EditResult {
  const line = doc.lines.find((l) => l.id === lineId)
  if (!line) return { ok: false, problem: 'gone' }
  if (!EDITABLE.includes(line.section)) return { ok: false, problem: 'locked' }
  const next = text.replace(/\s+/g, ' ').trim()
  if (next === '') return { ok: false, problem: 'empty' }
  const r = inspectLine({ ...line, text: next }, byIdOf(records))
  if (!r.ok) return { ok: false, problem: r.problem, ...(r.term ? { term: r.term } : {}) }
  return {
    ok: true,
    doc: {
      ...doc,
      lines: doc.lines.map((l) => (l.id === lineId ? { ...l, text: next, needsConfirm: r.needsConfirm } : l))
    }
  }
}

export const removeLine = (doc: ResumeDoc, lineId: Id): ResumeDoc => ({
  ...doc,
  lines: doc.lines.filter((l) => l.id !== lineId)
})

/** Swaps a line with its neighbour in the same section (and position). Does nothing at the ends. */
export function moveLine(doc: ResumeDoc, lineId: Id, dir: 'up' | 'down'): ResumeDoc {
  const at = doc.lines.findIndex((l) => l.id === lineId)
  if (at < 0) return doc
  const me = doc.lines[at]
  const step = dir === 'up' ? -1 : 1
  for (let i = at + step; i >= 0 && i < doc.lines.length; i += step) {
    const o = doc.lines[i]
    if (o.section === me.section && o.positionId === me.positionId) {
      const lines = [...doc.lines]
      lines[at] = o
      lines[i] = me
      return { ...doc, lines }
    }
  }
  return doc
}
