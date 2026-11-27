import type { DraftRec, Rec, Source } from '../model/types'
import { fieldIn, numbersIn, properTerms, wordsOf } from './checks'
import { numberWordsIn } from './rules/numberWords'
import { rolesOf } from './rules/roleWords'
import { plain } from './text'

// The draft gate: what a record Claude proposes (or one built from a LinkedIn profile) must show before it is saved.
// None of this calls Claude.

const DATE = /^(\d{4}(-(0[1-9]|1[0-2]))?)$/
const DATE_FIELDS = ['start', 'end', 'issued'] as const

const MONTH_NAMES = [
  ['january', 'jan'],
  ['february', 'feb'],
  ['march', 'mar'],
  ['april', 'apr'],
  ['may'],
  ['june', 'jun'],
  ['july', 'jul'],
  ['august', 'aug'],
  ['september', 'sept', 'sep'],
  ['october', 'oct'],
  ['november', 'nov'],
  ['december', 'dec']
]
// "Present" stands for an end date only next to a start: "2021 - present", "Mar 2021 to now", "since 2021".
const PRESENT_WORD = '(?:present|current|currently|now|today|to date)'
const PRESENT = new RegExp(
  `(?:\\d{4}|\\b(?:${MONTH_NAMES.flat().join('|')})\\.?)\\s*(?:[-‐‑–—~]|\\bto\\b|\\buntil\\b|\\bthrough\\b)\\s*${PRESENT_WORD}(?![\\p{L}\\p{N}])|\\bsince\\s+(?:\\w+\\.?\\s+)?\\d{4}`,
  'iu'
)

/** True when the quote names this month next to this year: "Mar 2021", "March, 2021", "03/2021", "2021-03". */
function monthNamed(quote: string, year: string, mm: string): boolean {
  const m = +mm
  const names = MONTH_NAMES[m - 1].join('|')
  const num = `0?${m}`
  return (
    new RegExp(`(?<![\\p{L}\\p{N}])(?:${names})\\.?,?\\s*'?${year}(?!\\d)`, 'iu').test(quote) ||
    new RegExp(`(?<!\\d)${num}\\s*[/.-]\\s*${year}(?!\\d)`).test(quote) ||
    new RegExp(`(?<!\\d)${year}\\s*[/.-]\\s*${num}(?!\\d)`).test(quote)
  )
}

/**
 * A date has to be written as YYYY or YYYY-MM and its year has to be in the quote; a month the quote does not name
 * is cut back to the year; "present" needs a whole word for it (present, current, currently, now, today, to date) right
 * after a start date and a dash or "to" ("2021 - present"), or "since <year>". Otherwise the date is left out.
 */
export function cleanDates(rec: Record<string, unknown>, quote: string, removed: string[] = []): void {
  for (const f of DATE_FIELDS) {
    const v = rec[f]
    if (typeof v !== 'string') continue
    if (v === 'present') {
      if (!PRESENT.test(quote)) {
        delete rec[f]
        removed.push(f)
      }
      continue
    }
    const m = DATE.exec(v)
    if (!m || !new RegExp(`(?<!\\d)${v.slice(0, 4)}(?!\\d)`).test(quote)) {
      delete rec[f]
      removed.push(f)
      continue
    }
    if (m[3] && !monthNamed(quote, v.slice(0, 4), m[3])) rec[f] = v.slice(0, 4)
  }
}

const URLS = /https?:\/\/[^\s"'<>)\]]+/gi
/** A url as compared: lower case, no trailing punctuation or slash, no "www.". */
const plainUrl = (u: string) =>
  u
    .trim()
    .toLowerCase()
    .replace(/[.,;:!?]+$/, '')
    .replace(/^(https?:\/\/)www\./, '$1')
    .replace(/\/+$/, '')
const bareUrl = (u: string) =>
  plainUrl(u)
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')

/** True when a url is written in the text (with or without https:// and www.), or is the url of the page the text came from. */
export function urlWritten(url: string, text: string, pageUrl?: string): boolean {
  if (!url.trim()) return false
  const want = plainUrl(url)
  if (pageUrl && plainUrl(pageUrl) === want) return true
  if ((text.match(URLS) ?? []).some((u) => plainUrl(u) === want)) return true
  const bare = bareUrl(url)
  return text.split(/[\s|,;()<>"'\[\]]+/).some((tok) => tok !== '' && bareUrl(tok) === bare)
}

const digitsOf = (s: string) => s.replace(/\D/g, '')
const noCountry = (d: string) => (d.length === 11 && d[0] === '1' ? d.slice(1) : d)

/** A phone number is written in the text when its digits are, ignoring spacing, brackets and a leading country code 1. */
function phoneWritten(phone: string, text: string): boolean {
  if (fieldIn(phone, text)) return true
  const want = noCountry(digitsOf(phone))
  if (want.length < 7) return false
  return (text.match(/\+?\d[\d\s().\-]*\d/g) ?? []).some((run) => {
    const d = digitsOf(run)
    return d.includes(want) || noCountry(d).includes(want)
  })
}

/** The longest quote, in characters, that may hold each kind of fact. */
const QUOTE_MAX: Record<Rec['kind'], number> = {
  person: 400,
  // A position's quote often runs from its employer's name down past an earlier role's bullets to its own title line.
  position: 1500,
  education: 400,
  credential: 300,
  skill: 200,
  link: 400,
  achievement: 600
}

const NEGATION = /(?<![\p{L}\p{N}])(?:not|never|n't|didn't|wasn't|weren't|failed to|unable to)(?![\p{L}\p{N}])/iu

// A title right after one of these is someone else's title: "Supported the Director of Engineering".
const NOT_MINE =
  /(?:^|[^\p{L}\p{N}])(?:supported|assisted|reported to|reporting to|helped|for|to|under|with|alongside|replaced|hired by|worked for|partnered with)\s+(?:the\s+|a\s+|an\s+|our\s+)?$/iu

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Where a position's title is written in its quote as the person's own title, not someone else's: the text from the
 * title to the end of the next line, which is where its dates belong. Undefined when every mention is someone else's.
 * When the plain search finds no mention (fieldIn also matches across curly quotes and dashes), the whole quote.
 */
function titleBlock(title: string, quote: string): string | undefined {
  const q = plain(quote).replace(/[^\S\n]+/g, ' ')
  const t = plain(title).replace(/\s+/g, ' ').trim()
  if (!t) return undefined
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escape(t).replace(/ /g, '\\s+')}(?![\\p{L}\\p{N}])`, 'giu')
  const found = [...q.matchAll(re)]
  if (found.length === 0) return quote
  for (const m of found) {
    const at = m.index as number
    const before = q.slice(0, at)
    if (NOT_MINE.test(before)) continue
    // Part of a longer title on the same line ("Senior Product Manager" for "Product Manager") is not this title.
    if (/\p{Lu}[\p{L}\p{N}.&'’-]*[^\S\n]+$/u.test(before.slice(before.lastIndexOf('\n') + 1))) continue
    const rest = q.slice(at)
    const lines = rest.split('\n')
    return lines.slice(0, 2).join('\n')
  }
  return undefined
}

const KEY_FIELDS: Record<Rec['kind'], { need: string[]; may: string[] }> = {
  person: { need: ['name'], may: [] },
  position: { need: ['organization', 'title'], may: [] },
  education: { need: ['school'], may: ['degree'] },
  credential: { need: ['name'], may: ['issuer'] },
  skill: { need: ['name'], may: [] },
  link: { need: [], may: [] },
  achievement: { need: [], may: [] }
}

/**
 * The record gate: a draft is kept only when its own quote holds its key fields (name, organization, title, school, degree,
 * issuer, skill name); an achievement's figures, proper terms and numbers list are all in its quote; and an email, phone
 * or url is written in the source (a url may also be the page's own). Dates are cleaned as in cleanDates.
 * A failing key field drops the draft; a failing optional field (degree, issuer, email, phone) is removed from it and its
 * name is added to `removed`. Returns the cleaned draft, or null when it must be dropped.
 */
export function gateDraft(
  draft: DraftRec,
  source: Pick<Source, 'text' | 'url'>,
  removed: string[] = []
): DraftRec | null {
  const rec = { ...draft } as Record<string, unknown>
  const quote = draft.prov.quote
  // A long quote can hold almost any combination of words, so each kind of fact has a quote of its own size.
  if (plain(quote).trim().length > QUOTE_MAX[draft.kind]) return null
  const block = draft.kind === 'position' ? titleBlock(draft.title, quote) : quote
  if (block === undefined) return null
  const str = (k: string) => (typeof rec[k] === 'string' ? (rec[k] as string) : undefined)
  const { need, may } = KEY_FIELDS[draft.kind]
  for (const k of need) {
    const v = str(k)
    if (v === undefined || !fieldIn(v, quote)) return null
  }
  for (const k of may) {
    const v = str(k)
    if (v === undefined) continue
    if (v.trim() === '') {
      delete rec[k]
      continue
    }
    if (!fieldIn(v, quote)) {
      delete rec[k]
      removed.push(k)
    }
  }
  for (const k of ['email', 'phone']) {
    const v = str(k)
    if (v === undefined) continue
    if (v.trim() === '') {
      delete rec[k]
      continue
    }
    if (!(k === 'phone' ? phoneWritten(v, source.text) : fieldIn(v, source.text))) {
      delete rec[k]
      removed.push(k)
    }
  }
  if (draft.kind === 'link' && !urlWritten(draft.url, source.text, source.url)) return null
  if (draft.kind === 'achievement') {
    const have = new Set(numbersIn(quote))
    const words = new Set(wordsOf(quote))
    if (!numbersIn(draft.text).every((n) => have.has(n))) return null
    if (!properTerms(draft.text).every((t) => words.has(t.toLowerCase()))) return null
    const numberOk = (n: string) =>
      fieldIn(n, quote) || (numbersIn(n).length > 0 && numbersIn(n).every((x) => have.has(x)))
    if (!draft.numbers.every(numberOk)) return null
    // Claude may reword a fact, but not raise it: its rank, ownership and spelled-out numbers must be in the quote,
    // and a "not" or "never" in the quote must still be in the fact.
    const quoteRoles = new Set(rolesOf(quote))
    if (!rolesOf(draft.text).every((r) => quoteRoles.has(r))) return null
    const quoteNumberWords = new Set(numberWordsIn(quote))
    if (!numberWordsIn(draft.text).every((w) => quoteNumberWords.has(w))) return null
    if (NEGATION.test(plain(quote)) && !NEGATION.test(plain(draft.text))) return null
    // Any other rewording is kept, but marked so the person compares the fact with its quote before confirming it.
    if (!fieldIn(draft.text, quote)) rec.prov = { ...draft.prov, changed: true }
  }
  // A position's dates must be written by its own title, not elsewhere in a long quote.
  cleanDates(rec, block, removed)
  return rec as unknown as DraftRec
}

const norm = (s: string | undefined) => (s ?? '').trim().toLowerCase()

/** The words that make two records the same record. */
export function keyOf(r: { kind: Rec['kind'] } & Record<string, unknown>): string {
  const g = (k: string) => norm(r[k] as string | undefined)
  const parts: Record<Rec['kind'], string[]> = {
    person: [g('name')],
    position: [g('organization'), g('title'), g('start')],
    education: [g('school'), g('degree')],
    credential: [g('name'), g('issuer')],
    skill: [g('name')],
    link: [g('url')],
    achievement: [g('text')]
  }
  return `${r.kind}|${parts[r.kind].join('|')}`
}
