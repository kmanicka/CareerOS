// The LinkedIn connections import (PRD v2.5 7.4, #528; docs/specs/networking.md). Pure: no I/O. The file is read on
// this device; nothing in it goes to Claude, and its email addresses and profile links are never read into a row.
import { cleanContact, sameCompany } from '../../domain/contacts'
import { foldName } from '../../honesty/text'
import type { Contact, Target } from '../../model/types'

/** The most a Connections.csv may hold, in characters, and in rows (LinkedIn's own most is 30,000 connections). */
export const MAX_FILE_CHARS = 10_000_000
export const MAX_ROWS = 30_000

/** One connection from the file: only what a contact keeps. `at` is its place in the file, its key on screen. */
export interface Connection {
  at: number
  name: string
  company: string
  position: string
  /** "Connected On" as the file says it ("03 Dec 2026"), or ''. */
  connected: string
}

/**
 * The rows of a CSV text (RFC 4180): commas between fields, a field in double quotes may hold commas, line breaks and
 * "" for a quote; lines end in CRLF, LF or CR. A leading byte-order mark is dropped; blank lines give no row.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const endRow = () => {
    row.push(field)
    if (row.length > 1 || row[0] !== '') rows.push(row)
    row = []
    field = ''
  }
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (quoted) {
      if (ch !== '"') field += ch
      else if (s[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = false
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++
      endRow()
    } else field += ch
  }
  if (field !== '' || row.length) endRow()
  return rows
}

const COLUMNS = { first: 'first name', last: 'last name', company: 'company', position: 'position' } as const
const one = (v: string | undefined) => (v ?? '').replace(/\s+/g, ' ').trim()

/** Why a file can't be read as connections: too big, not LinkedIn's connections file, or no one in it. */
export type ReadProblem = 'big' | 'columns' | 'empty'

/**
 * The connections in a Connections.csv. LinkedIn puts a few lines of notes before the header, so the header is the
 * first row naming First Name, Last Name, Company and Position. A row with no name is dropped; one with no company is
 * counted in `noCompany`, since a contact needs one. Email Address and URL are never read.
 */
export function readConnections(
  text: string
): { ok: true; rows: Connection[]; noCompany: number } | { ok: false; problem: ReadProblem } {
  if (text.length > MAX_FILE_CHARS) return { ok: false, problem: 'big' }
  const all = parseCsv(text)
  const head = all.findIndex((r) => {
    const names = r.map((c) => one(c).toLowerCase())
    return Object.values(COLUMNS).every((c) => names.includes(c))
  })
  if (head < 0) return { ok: false, problem: 'columns' }
  const names = all[head].map((c) => one(c).toLowerCase())
  const col = (c: string) => names.indexOf(c)
  const [first, last, company, position, connected] = [...Object.values(COLUMNS), 'connected on'].map(col)
  const body = all.slice(head + 1)
  if (body.length > MAX_ROWS) return { ok: false, problem: 'big' }
  const rows: Connection[] = []
  let noCompany = 0
  body.forEach((r, at) => {
    const name = one(`${r[first] ?? ''} ${r[last] ?? ''}`)
    if (!name) return
    const c = cleanContact({ name, company: one(r[company]), role: one(r[position]) })
    if (!c) return void noCompany++
    rows.push({ at, name: c.name, company: c.company, position: c.role ?? '', connected: one(r[connected]) })
  })
  if (!rows.length && !noCompany) return { ok: false, problem: 'empty' }
  return { ok: true, rows, noCompany }
}

/** "Dec 2026" from LinkedIn's "03 Dec 2026"; any other form as the file has it. */
export function monthYear(connected: string): string {
  const m = /^\d{1,2}\s+([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{4})$/.exec(connected)
  return m ? `${m[1]} ${m[2]}` : connected
}

/** Someone already in the contacts: the same name (ignoring case and accents) at the same company. */
export const isHad = (r: Connection, contacts: Contact[], spellings: string[][]): boolean =>
  contacts.some((c) => foldName(c.name) === foldName(r.name) && sameCompany(c.company, r.company, spellings))

/** Search on this device: name, company and position, ignoring case and accents. */
export function searchRows(rows: Connection[], query: string): Connection[] {
  const q = foldName(query.trim())
  if (!q) return rows
  return rows.filter((r) => [r.name, r.company, r.position].some((v) => foldName(v).includes(q)))
}

/**
 * Only companies of saved jobs: the rows at a company of a saved job (as sameCompany reads it, other spellings too),
 * and those companies, as the saved jobs name them, each once.
 */
export function atSavedJobs(
  rows: Connection[],
  targets: Target[],
  spellings: string[][]
): { rows: Connection[]; companies: string[] } {
  const companies: string[] = []
  const kept = rows.filter((r) => {
    const t = targets.find((x) => sameCompany(x.company, r.company, spellings))
    if (t && !companies.some((c) => sameCompany(c, t.company, spellings))) companies.push(t.company)
    return !!t
  })
  return { rows: kept, companies }
}

/** The contact a picked row becomes: name, company and position as role. Relationship and warmth start empty. */
export const contactOf = (r: Connection, id: string, at: string): Contact => ({
  id,
  name: r.name,
  company: r.company,
  ...(r.position ? { role: r.position } : {}),
  addedAt: at,
  updatedAt: at
})
