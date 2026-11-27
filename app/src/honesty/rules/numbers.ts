import type { Rec } from '../../model/types'
import { plain, recordText } from '../text'
import type { LineRule } from './rule'

const WORD_UNIT: Record<string, string> = { million: 'm', billion: 'b', thousand: 'k', percent: '%' }

// number, then an optional unit: % (spaces allowed), a spelled unit, or one letter k/m/b/x not starting a word
const NUMBER =
  /(?<!\d)(\d+(?:,\d{3}(?!\d))*(?:\.\d+)?|\.\d+)(?:\s*(%)|\s?(million|billion|thousand|percent)(?![a-z])|([xkmb])(?![a-z]))?/g

export function numbersIn(text: string): string[] {
  const s = plain(text).toLowerCase()
  const out: string[] = []
  for (const m of s.matchAll(NUMBER)) {
    const [, raw, pct, word, letter] = m
    const unit = pct ?? (word ? WORD_UNIT[word] : undefined) ?? letter ?? ''
    // a digit glued to one or two letters is a label (Q3, H2, B2B), unless it is a percentage;
    // a single "x" standing before digits is a multiplier ("x10" is 10x)
    const lead = /[a-z]+$/.exec(s.slice(0, m.index))
    const times = lead?.[0] === 'x' && unit === ''
    if (lead && lead[0].length <= 2 && unit !== '%' && !times) continue
    const tok = raw.replace(/,/g, '') + (times ? 'x' : unit)
    if (!out.includes(tok)) out.push(tok)
  }
  return out
}

/** True when a text holds a decimal digit outside 0-9 (Arabic-Indic, Devanagari and the like): such a figure is never read, so it is never supported. */
export const hasForeignDigit = (text: string): boolean => /[^\P{Nd}0-9]/u.test(plain(text))

const DATE_FIELDS: Record<string, string[]> = {
  position: ['start', 'end'],
  education: ['end'],
  credential: ['issued']
}

function recordYears(r: Rec): string[] {
  const rec = r as unknown as Record<string, unknown>
  return (DATE_FIELDS[r.kind] ?? []).flatMap((k) => {
    const v = rec[k]
    const m = typeof v === 'string' ? /^\d{4}/.exec(v.trim()) : null
    return m ? [m[0]] : []
  })
}

/** Every figure in a line is in the records it rests on; a year 1950-2099 may also be one of their dates. */
export const numbersRule: LineRule = ({ line, recs }) => {
  if (hasForeignDigit(line.text)) return { ok: false, problem: 'number-not-in-records' }
  const have = new Set(recs.flatMap((r) => numbersIn(recordText(r))))
  const years = new Set(recs.flatMap(recordYears))
  const supported = (n: string) => have.has(n) || (/^\d{4}$/.test(n) && +n >= 1950 && +n <= 2099 && years.has(n))
  if (!numbersIn(line.text).every(supported)) return { ok: false, problem: 'number-not-in-records' }
}
