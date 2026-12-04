import type { Contact, Rec, Target } from '../model/types'
import { CONTACT_LIMITS } from '../runtime/limits'

/** What the person can change about a contact. */
export interface ContactFields {
  name: string
  company: string
  role?: string
  how?: string
  /** Private: never sent to Claude. */
  note?: string
}

/** How the person knows a contact: a fixed list (PRD 11.1). The words are stored, so older free text still shows. */
export const HOW_KNOWN = [
  'Worked together',
  'Studied together',
  'Friend or family',
  'Met at an event',
  'Introduced by someone',
  'Online only',
  'Search firm or recruiter',
  'Other'
] as const

/** The HOW_KNOWN choice that marks a search firm or a recruiter (#475). */
const SEARCH_FIRM: (typeof HOW_KNOWN)[number] = 'Search firm or recruiter'

/**
 * A search firm or a recruiter (#475): marked so in how the person knows them, or with a role that says so. Their
 * outreach step is to tell them what the person is looking for, not to ask about one job.
 */
export const isSearchContact = (c: Pick<Contact, 'how' | 'role'>): boolean =>
  c.how === SEARCH_FIRM || /\b(?:recruit\w*|headhunt\w*|search (?:partner|consultant|firm))\b/i.test(c.role ?? '')

/**
 * All the page ever gives a coach about a contact: its id (D4, D8, decision C). The listContacts tool adds the saved
 * jobs at the same company, matched by code. Code puts the name into a finished draft; the name, company, role, how and
 * the private note never reach Claude from the page.
 */
export const coachSees = (c: Contact): { id: string } => ({ id: c.id })

/** The person's contacts as a coach may see them (PRD 10): each one's id only, never a name, company or note. */
export const listContacts = (contacts: Contact[]): { id: string }[] => contacts.map(coachSees)

/** The fields, trimmed and within their limits; null without a name and a company. */
export function cleanContact(f: ContactFields): ContactFields | null {
  const cut = (v: string | undefined, n: number) => (v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
  const name = cut(f.name, CONTACT_LIMITS.name)
  const company = cut(f.company, CONTACT_LIMITS.company)
  if (!name || !company) return null
  const role = cut(f.role, CONTACT_LIMITS.role)
  const how = cut(f.how, CONTACT_LIMITS.how)
  const note = (f.note ?? '').trim().slice(0, CONTACT_LIMITS.note)
  return { name, company, ...(role ? { role } : {}), ...(how ? { how } : {}), ...(note ? { note } : {}) }
}

/**
 * A name without accents or case, the same fold as foldName in honesty/text.ts (domain/ sits below honesty/, so it can't
 * import it): "Nestlé" and "Nestle" are one name.
 */
const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\p{M}\p{Cf}]/gu, '')
    .toLowerCase()
const norm = (s: string) =>
  fold(s)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\b(?:inc|ltd|llc|plc|corp|corporation|co|gmbh|limited)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Some words name a company as whole words, as sameCompany reads names: "Hosted by Datadog, Inc." names Datadog. */
export function namesCompany(text: string, company: string): boolean {
  const c = norm(company)
  return c !== '' && ` ${norm(text)} `.includes(` ${c} `)
}

/**
 * The groups of names the person saved for one organisation: each role's organisation and each school, with the other
 * spellings saved on it (PRD 6.5). Only records with other spellings make a group; rejected records make none.
 */
export function spellingsOf(records: Rec[]): string[][] {
  const out: string[][] = []
  for (const r of records) {
    if (r.prov.review === 'rejected') continue
    if (r.kind !== 'position' && r.kind !== 'education') continue
    if (!r.aliases?.length) continue
    out.push([r.kind === 'position' ? r.organization : r.school, ...r.aliases])
  }
  return out
}

/**
 * Two company names name the same company: the same words, ignoring case, accents, punctuation and "Inc", "Ltd" and the
 * like, or two names in one group of `spellings` the person saved (see spellingsOf): "IBM" and "International Business
 * Machines" once the person saved one as a spelling of the other.
 */
export function sameCompany(a: string, b: string, spellings: string[][]): boolean {
  const x = norm(a)
  const y = norm(b)
  if (x === '' || y === '') return false
  if (x === y) return true
  return spellings.some((group) => {
    const names = group.map(norm)
    return names.includes(x) && names.includes(y)
  })
}

/**
 * The name of the person's contact at this job's company, if they added one: a saved contact first, then the name on
 * the job. Jobs and the job conversation use this, so they name the same person.
 */
export function contactNameAt(target: Target, contacts: Contact[], spellings: string[][]): string | undefined {
  return (
    contacts.find((x) => sameCompany(x.company, target.company, spellings))?.name ??
    (target.contact?.trim() || undefined)
  )
}

/**
 * The saved job a note to this contact is about (Draft a note on a contact's page): a job at their company, the most recent still
 * to apply for, else the most recent; undefined when the person saved no job there.
 */
export function jobForContact(contact: Contact, targets: Target[], spellings: string[][]): Target | undefined {
  const here = targets
    .filter((t) => sameCompany(t.company, contact.company, spellings))
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
  return here.find((t) => t.status === 'To apply') ?? here[0]
}

// Contacts come only from the person's own typed words (PRD 9.3, 11.1): code reads a few plain ways of naming someone,
// and proposes a Contact card that quotes those words. Nothing is read from a paste, a page or LinkedIn, and nothing is
// guessed: no pattern, no card.

/** What code read from the person's words: who, where, and, when they said so, their role and how they know them. */
export interface ProposedContact {
  name: string
  company: string
  role?: string
  how?: string
  /** The sentence the contact was read from, as the person typed it. */
  quote: string
}

// A name: one to three capitalised words ("Priya", "Priya Shah", "Mary-Jane O'Neil").
const NAME = "[A-Z][\\p{L}'’-]+(?: [A-Z][\\p{L}'’-]+){0,2}"
// A company: one to four words, each starting with a capital or digit ("Acme", "Northwind Labs", "3M").
const WORD = "[A-Z0-9](?:[\\p{L}\\p{N}&'’-]|\\.(?=\\p{L}))*"
const COMPANY = `${WORD}(?: (?:&|of|and|${WORD})){0,3}`
const ROLE = '(?:a|an|the|our) ([\\p{L} -]{2,60}?)'
const PATTERNS: { re: RegExp; introduced?: true }[] = [
  // "Sam put me in touch with Priya Shah, a platform engineer at Acme" / "Sam introduced me to Priya at Acme"
  {
    re: new RegExp(
      `\\b(${NAME}) (?:put me in touch with|introduced me to|connected me with) (${NAME})(?:,? ${ROLE})? (?:at|from) (${COMPANY})`,
      'u'
    ),
    introduced: true
  },
  // "Priya Shah works at Acme" / "Priya is a platform engineer at Acme"
  { re: new RegExp(`\\b(${NAME}) (?:works|is working) (?:at|for) (${COMPANY})`, 'u') },
  { re: new RegExp(`\\b(${NAME}) is ${ROLE} (?:at|with) (${COMPANY})`, 'u') },
  // "I know Priya Shah at Acme" / "I know Priya from Acme"
  { re: new RegExp(`\\bI know (${NAME}) (?:at|from) (${COMPANY})`, 'u') }
]

// Capitalised words that start a sentence but are not names.
const NOT_NAMES = new Set(
  'I We You They He She It My Our Your Their His Her The A An This That Someone Somebody Anyone Nobody Everyone Who What Where Maybe Also And But So Then Yes No Hi Hello Thanks'.split(
    ' '
  )
)

const cut = (s: string, n: number) => s.trim().slice(0, n)
const tidy = (s: string) => s.replace(/[.,;:!?'’]+$/, '').trim()

/** The sentence in `text` around position `at`, as typed. */
function sentenceAt(text: string, at: number): string {
  const start = Math.max(text.lastIndexOf('.', at - 1), text.lastIndexOf('!', at - 1), text.lastIndexOf('?', at - 1))
  const ends = ['.', '!', '?'].map((c) => text.indexOf(c, at)).filter((i) => i >= 0)
  const end = ends.length ? Math.min(...ends) + 1 : text.length
  return text.slice(start + 1, end).trim()
}

/**
 * The contact the person named in their own words, or null when they named nobody in a way code can read. The first
 * pattern that matches wins; a "name" that is an ordinary sentence opener ("Someone", "My") is not a name.
 */
export function proposeContact(words: string): ProposedContact | null {
  const text = words.replace(/\s+/g, ' ').trim()
  for (const { re, introduced } of PATTERNS) {
    const m = re.exec(text)
    if (!m) continue
    const groups = m.slice(1)
    // The patterns hold: [introducer,] name, [role,] company.
    const intro = introduced ? groups[0] : undefined
    const rest = introduced ? groups.slice(1) : groups
    const [name, a, b] = rest
    const role = b !== undefined ? a : undefined
    const company = b !== undefined ? b : a
    if (!name || !company) continue
    const firstWord = name.split(' ')[0]
    if (NOT_NAMES.has(firstWord) || (intro && NOT_NAMES.has(intro.split(' ')[0]))) continue
    const c = tidy(company)
    if (!c) continue
    // Introduced by someone is one of the fixed answers; who introduced them isn't kept (PRD 11.1).
    const how = intro ? HOW_KNOWN[4] : undefined
    return {
      name: cut(tidy(name), CONTACT_LIMITS.name),
      company: cut(c, CONTACT_LIMITS.company),
      ...(role?.trim() ? { role: cut(tidy(role), CONTACT_LIMITS.role) } : {}),
      ...(how ? { how: cut(how, CONTACT_LIMITS.how) } : {}),
      quote: sentenceAt(text, m.index)
    }
  }
  return null
}
