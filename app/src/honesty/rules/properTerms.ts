import { COMMON } from '../words/commonWords'
import { bare, foldName, plain, recordText, WORD, wordsOf } from '../text'
import { roleSpellings } from './roleWords'
import type { LineRule } from './rule'
import type { Rec } from '../../model/types'

const NOT_TERMS = new Set([
  'i',
  // "It still needs your OK" (#518): the app's own word for confirming a fact, never a name.
  'ok',
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
  'jan',
  'feb',
  'mar',
  'apr',
  'jun',
  'jul',
  'aug',
  'sep',
  'sept',
  'oct',
  'nov',
  'dec',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
  'mon',
  'tue',
  'tues',
  'wed',
  'thu',
  'thur',
  'thurs',
  'fri',
  'sat',
  'sun'
])

/** True when a lower-case word is an ordinary word, or one with an -ed, -ing, -s or -es ending removed (trying a dropped "e", a doubled final consonant and "ies" for "y"). */
// Names that the stem rule would otherwise read as ordinary words ("Lowes" as low + es). Checked first.
const NEVER_COMMON = new Set(['lowes'])

export function isCommon(low: string): boolean {
  if (NEVER_COMMON.has(low)) return false
  if (COMMON.has(low)) return true
  const tries = (stem: string) =>
    stem.length >= 2 &&
    (COMMON.has(stem) ||
      COMMON.has(`${stem}e`) ||
      (/(.)\1$/.test(stem) && COMMON.has(stem.slice(0, -1))) ||
      (stem.endsWith('i') && COMMON.has(`${stem.slice(0, -1)}y`)))
  for (const end of ['ed', 'ing', 'es', 's']) if (low.endsWith(end) && tries(low.slice(0, -end.length))) return true
  return false
}

/**
 * Proper terms in a line: a capitalised word, a token of two or more capitals (acronyms, digits allowed), and any
 * mixed-case or dotted token. Month and weekday names and "I" are not terms. A capitalised word that starts the line,
 * a sentence or follows a colon is a term too, unless it is an ordinary word (see isCommon). In a hyphenated word each
 * part is judged on its own, and a part after a hyphen starts where the word starts.
 */
export function properTerms(text: string): string[] {
  const s = plain(text)
  const out: string[] = []
  const seen = new Set<string>()
  let lastEnd = -1
  let lastStarts = false
  for (const m of s.matchAll(WORD)) {
    const at = m.index as number
    // A part right after a hyphen starts where the word before it starts.
    let starts: boolean
    if (at > 0 && s[at - 1] === '-' && lastEnd === at - 1) starts = lastStarts
    else {
      const before = s.slice(0, at).replace(/[\s"'“‘(\[•*–-]+$/u, '')
      starts = before === '' || /[.!?:]$/.test(before)
    }
    lastEnd = at + m[0].length
    lastStarts = starts
    const t = bare(m[0])
    const low = t.toLowerCase()
    if (/^\d/.test(t) || NOT_TERMS.has(low) || seen.has(low)) continue
    const capitals = (t.match(/\p{Lu}/gu) ?? []).length
    const acronym = capitals >= 2 && /^[\p{Lu}\p{N}]+$/u.test(t)
    const mixed = /\p{Ll}/u.test(t) && /\p{Lu}/u.test(t.slice(1))
    const dotted = t.includes('.') && t.split('.').some((part) => part.length >= 2)
    let proper = acronym || mixed || dotted
    if (!proper && /^\p{Lu}\p{Ll}/u.test(t)) proper = !starts || !isCommon(low)
    if (proper) {
      seen.add(low)
      out.push(t)
    }
  }
  return out
}

/** True when `run` appears in `words` as consecutive items. */
function hasRun(words: string[], run: string[]): boolean {
  for (let i = 0; i + run.length <= words.length; i++) if (run.every((w, j) => words[i + j] === w)) return true
  return false
}

/** The words of a text as names are compared: accents removed, lower case (see foldName). */
const nameWords = (text: string) => wordsOf(text).map(foldName)

/**
 * Every proper term in a line (see properTerms) is a word of the records it rests on, of its extra records (its position),
 * or of a skill or the person's name that stands whole in the line. Other spellings of a role count as the same word,
 * and so do the other spellings the person saved for a name. Names are compared without accents, so "Nestle" and
 * "Nestlé" match both ways.
 */
export const termsRule: LineRule = (line, recs, extra, context) => {
  // The person's saved other spellings of a name count as that name, and only as a name: never as evidence for a figure.
  const textOf = (r: Rec) => [recordText(r), ...('aliases' in r ? (r.aliases ?? []) : [])].join('\n')
  const words = new Set(recs.flatMap((r) => nameWords(textOf(r))))
  // A skill or the person's name lends its words only when the whole phrase stands in the line as a run of words.
  const lineWords = nameWords(line.text)
  const phrases = [...(context?.skills ?? []), context?.personName ?? '']
    .map(nameWords)
    .filter((p) => p.length > 0 && hasRun(lineWords, p))
  const known = new Set(roleSpellings([...words, ...extra.flatMap((r) => nameWords(textOf(r))), ...phrases.flat()]))
  const unknown = properTerms(line.text).find((t) => !known.has(foldName(t)))
  if (unknown) return { problem: 'term-not-in-records', term: unknown }
}
