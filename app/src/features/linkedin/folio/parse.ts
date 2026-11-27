// Adapted from Folio (same author), read path only.
/**
 * Turns LinkedIn pages, as seen through the browser tools, into Folio's
 * profile model. The field rules (dates, "Company · Full-time",
 * "City · Hybrid") are the same ones the Mac app uses.
 */
import type { MonthYear } from './types'
import { TextIndex, type TreeNode, subtree } from './tree'

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const EMP = [
  'full-time',
  'part-time',
  'self-employed',
  'freelance',
  'contract',
  'internship',
  'apprenticeship',
  'seasonal',
  'permanent',
  'temporary'
]
const LOCTYPES = ['on-site', 'hybrid', 'remote']

/** @internal test seam */
export function parseMonthYear(s: string): MonthYear | null {
  s = (s || '').trim().toLowerCase()
  let m = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{4})$/)
  if (m && MONTHS.includes(m[1])) return { month: MONTHS.indexOf(m[1]) + 1, year: +m[2] }
  m = s.match(/^(\d{1,2})\/(\d{4})$/)
  if (m) return { month: +m[1], year: +m[2] }
  m = s.match(/^(\d{4})$/)
  if (m) return { year: +m[1] }
  return null
}

/** @internal test seam */
export function parseRange(t: string) {
  const main = t.split(' · ')[0]
  const parts = main.split(/\s+[-–—]\s+|\s+to\s+/i)
  const start = parseMonthYear(parts[0])
  if (!start) return null
  const endRaw = (parts[1] || '').trim()
  const current = /^present|^now|^current/i.test(endRaw)
  const end = current ? {} : parseMonthYear(endRaw) || {}
  return { start, end, current }
}
const isRange = (t: string) => !!parseRange(t)
const splitDot = (t: string) => t.split(/\s+·\s+/)
const isEmp = (t?: string) => EMP.includes((t || '').toLowerCase())

function applyLocation(r: { location: string; locationType: string }, t: string) {
  const parts = splitDot(t)
  const last = parts[parts.length - 1]
  if (LOCTYPES.includes(last.toLowerCase())) {
    r.locationType = last
    parts.pop()
  }
  r.location = parts.join(' · ')
}

export interface RoleFields {
  title: string
  company: string
  employmentType: string
  location: string
  locationType: string
  start: MonthYear
  end: MonthYear
  current: boolean
}

export function parseRole(texts: string[], company = ''): RoleFields {
  const r: RoleFields = {
    title: texts[0] || '',
    company,
    employmentType: '',
    location: '',
    locationType: '',
    start: {},
    end: {},
    current: false
  }
  let seenDates = false
  for (let i = 1; i < texts.length; i++) {
    const t = texts[i]
    const range = !seenDates && parseRange(t)
    if (range) {
      Object.assign(r, { start: range.start, end: range.end, current: range.current })
      seenDates = true
    } else if (!seenDates) {
      const parts = splitDot(t)
      if (isEmp(parts[0]) && parts.length === 1) r.employmentType = parts[0]
      else if (!company) {
        if (parts.length > 1 && isEmp(parts[parts.length - 1])) r.employmentType = parts.pop()!
        r.company = parts.join(' · ')
      } else if (parts.length > 1 && isEmp(parts[0])) r.employmentType = parts[0]
    } else if (!r.location && !r.locationType && !/^skills?:/i.test(t) && t.length < 120) {
      applyLocation(r, t)
    }
  }
  return r
}

/** Company header of a grouped entry: "Northwind Labs", "Full-time · 18 yrs", "On-site". */
export function groupInfo(head: string[]) {
  const g = { company: head[0] || '', type: '', location: '', locationType: '' }
  for (let i = 1; i < head.length; i++) {
    const t = head[i]
    const p = splitDot(t)
    if (i === 1 && isEmp(p[0])) {
      g.type = p[0]
      continue
    }
    if (isRange(t) || /^\d+\s+(yrs?|mos?)\b/.test(t)) continue
    if (!g.location && !g.locationType) applyLocation(g, t)
  }
  return g
}

export function parseEducation(texts: string[]) {
  const e = {
    school: texts[0] || '',
    degree: '',
    fieldOfStudy: '',
    start: {} as MonthYear,
    end: {} as MonthYear,
    grade: ''
  }
  let gotDegree = false
  for (let i = 1; i < texts.length; i++) {
    const t = texts[i]
    const range = parseRange(t)
    const g = t.match(/^grade:?\s*(.*)$/i)
    if (range && !e.start.year) {
      e.start = range.start
      e.end = range.end
    } else if (g) e.grade = g[1]
    else if (!gotDegree && !/^activities/i.test(t) && !range) {
      const idx = t.indexOf(', ')
      if (idx > 0) {
        e.degree = t.slice(0, idx)
        e.fieldOfStudy = t.slice(idx + 2)
      } else e.degree = t
      gotDegree = true
    }
  }
  return e
}

export function parseCertification(texts: string[]) {
  const c = { name: texts[0] || '', issuer: '', issued: {} as MonthYear, expires: {} as MonthYear, credentialId: '' }
  for (let i = 1; i < texts.length; i++) {
    const t = texts[i]
    const iss = t.match(/issued\s+([a-z]{3,9}\.?\s+\d{4}|\d{4})/i)
    const exp = t.match(/expires?\s+([a-z]{3,9}\.?\s+\d{4}|\d{4})/i)
    const cid = t.match(/^credential id:?\s*(.+)$/i)
    if (iss || exp) {
      if (iss) c.issued = parseMonthYear(iss[1]) || {}
      if (exp) c.expires = parseMonthYear(exp[1]) || {}
    } else if (cid) c.credentialId = cid[1]
    else if (!c.issuer && !/^show credential/i.test(t)) c.issuer = t
  }
  return c
}

// ───────────────────────────── profile page

export function parseTop(body: string) {
  const lines = body
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  const skip =
    /^(·|\(|\d+(st|nd|rd|th)$|· ?\d|he\/him|she\/her|they\/them|contact info$|\d[\d,]*\+? (followers|connections)$)/i
  const name = lines[0] || ''
  const headline = lines.slice(1).find((l) => !skip.test(l)) || ''
  let location = ''
  const ci = lines.findIndex((l) => /^contact info$/i.test(l))
  for (let k = ci - 1; k > 0; k--) {
    if (lines[k] !== '·' && lines[k] !== headline && lines[k] !== name) {
      location = lines[k]
      break
    }
  }
  return { name, headline, location }
}

const NEXT_SECTIONS = [
  'Top skills',
  'Featured',
  'Activity',
  'Experience',
  'Education',
  'Skills',
  'Licenses & certifications',
  'Interests',
  'Recommendations',
  'Languages'
]

// The page footer also has an "About" link, followed by these.
const FOOTER = /^(accessibility|talent solutions|community guidelines|careers|privacy & terms)$/i

export function parseAbout(body: string): string {
  const re = /(^|\n)About\n/g
  let m: RegExpExecArray | null
  let start = -1
  while ((m = re.exec(body))) {
    const next =
      body
        .slice(m.index + m[0].length)
        .split('\n')
        .map((l) => l.trim())
        .find(Boolean) || ''
    if (!FOOTER.test(next)) {
      start = m.index + m[0].length
      break
    }
  }
  if (start < 0) return ''
  let end = body.length
  for (const s of NEXT_SECTIONS) {
    const k = body.indexOf(`\n${s}\n`, start)
    if (k >= 0 && k < end) end = k
  }
  return tidy(body.slice(start, end))
}

function tidy(s: string): string {
  return s
    .replace(/ /g, ' ')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/^\n+|\n+$/g, '')
    .replace(/\s*…\s*(see )?more$/i, '')
    .replace(/\n{3,}/g, '\n\n')
}

// ───────────────────────────── details pages (/details/<section>/)

/** Entries of a details page: nodes between separators, after the header. */
export function entriesOf(nodes: TreeNode[]): TreeNode[][] {
  const region =
    nodes.find((n) => n.role === 'region' && /^primary content$/i.test(n.name)) || nodes.find((n) => n.role === 'main')
  let content = region ? subtree(nodes, region) : nodes
  // Drop the header: back button, section title and the "Add …" control.
  const add = content.findIndex((n) => (n.role === 'link' || n.role === 'button') && /^add /i.test(n.name))
  const back = content.findIndex((n) => n.role === 'button' && /^navigate back/i.test(n.name))
  const headerEnd = Math.max(add, back)
  if (headerEnd >= 0) content = content.slice(headerEnd + 1)
  // Stop before the "people also viewed" aside and the footer.
  const stop = content.findIndex((n) =>
    /^(who your viewers also viewed|people also viewed|profile language)$/i.test(n.name)
  )
  if (stop >= 0) content = content.slice(0, stop)
  const top = Math.min(...content.map((n) => n.depth))
  const out: TreeNode[][] = []
  let cur: TreeNode[] = []
  for (const n of content) {
    if (n.role === 'presentation' && n.depth === top) {
      if (cur.length) out.push(cur)
      cur = []
    } else cur.push(n)
  }
  if (cur.length) out.push(cur)
  return out.filter((e) => e.some((n) => n.role === 'generic' && n.name))
}

const FORM_ID = /\/edit\/forms\/(\d+)\/?/

export interface Part {
  lines: string[]
  editUrl: string
  remoteId: string
  /** First text block after the entry's lines (a description, cut short). */
  desc?: TreeNode
  /** The first named node after the description, where it ends. */
  after?: TreeNode
  credentialUrl: string
}

const isText = (n: TreeNode) => n.role === 'generic' && !!n.name && !/^skills?:$/i.test(n.name)
const hasText = (all: TreeNode[], n: TreeNode) => subtree(all, n).some(isText)

/** Lines, edit link and description of one entry (or one role of a grouped entry). */
export function readPart(all: TreeNode[], part: TreeNode[], opts: { skipLink?: TreeNode } = {}): Part {
  const editLink = part.find((n) => n.role === 'link' && FORM_ID.test(n.href || ''))
  const editUrl = editLink?.href || ''
  const remoteId = editUrl.match(FORM_ID)?.[1] || ''
  // The block that holds the entry's short lines: a link around them (yours)…
  const head = part.find(
    (n) =>
      n.role === 'link' &&
      n !== opts.skipLink &&
      hasText(all, n) &&
      !/skill-associations|\/safety\/go|\/redir\//.test(n.href || '')
  )
  let lines: string[]
  let after: number
  if (head) {
    lines = subtree(all, head)
      .filter(isText)
      .map((n) => n.name)
    after = head.end
  } else {
    // …or plain text before the first link (certifications).
    const firstLink = part.find(
      (n) => n.role === 'link' && (/^(show credential|edit )/i.test(n.name) || /skill-associations/.test(n.href || ''))
    )
    lines = part.filter((n) => isText(n) && n.inLink < 0 && (!firstLink || n.i < firstLink.i)).map((n) => n.name)
    // Notes such as "Certifications from connected apps…" can precede the
    // first entry. The edit link names the entry, so start there.
    const label = part
      .find((n) => n.role === 'link' && /^edit license or certification /i.test(n.name))
      ?.name.replace(/^edit license or certification /i, '')
    const at = label ? lines.indexOf(label) : -1
    if (at > 0) lines = lines.slice(at)
    else lines = lines.filter((l) => !/sync automatically|can.t be edited on linkedin/i.test(l))
    after = firstLink ? firstLink.i : part[part.length - 1].i + 1
  }
  const rest = part.filter((n) => n.i >= after)
  const desc = head ? rest.find((n) => isText(n) && n.inLink < 0) : undefined
  const afterDesc = desc
    ? all.slice(desc.end).find((n) => !!n.name && n.role !== 'img' && n.role !== 'image')
    : undefined
  const cred = part.find((n) => n.role === 'link' && /^show credential/i.test(n.name))
  let credentialUrl = cred?.href || ''
  try {
    const u = new URL(credentialUrl)
    if (u.searchParams.get('url')) credentialUrl = u.searchParams.get('url')!
  } catch {
    /* not a URL */
  }
  return { lines, editUrl, remoteId, desc, after: afterDesc, credentialUrl }
}

/** Full text of a description from the page text, ending where the next item starts. */
export function fullText(
  index: TextIndex,
  desc: TreeNode | undefined,
  after: TreeNode | undefined,
  cursor: { at: number }
): string {
  if (!desc) return ''
  const start = index.find(desc.name, cursor.at)
  if (start < 0) return desc.name
  let end = -1
  if (after) end = index.find(after.name.slice(0, 60), start + Math.min(desc.name.length, 40))
  if (end < 0) end = start + desc.name.length
  // The next item starts on its own line; drop a "Skills:" label in front of it.
  let text = index.text.slice(start, end)
  text = text.replace(/\n[^\n]*$/, (m) => (/^\n\s*$/.test(m) || /skills?:\s*$/i.test(m) ? '' : m))
  cursor.at = start + 1
  return tidy(text)
}
