// The glossary (docs/design/SYSTEM.md §9, PRD appendix E): words CareerOS no longer says to the person (#310).
// Reads every string exported from features/**/copy.ts and features/messages.ts, including what each exported
// function returns, and fails on a banned word unless the allow-list below names that string and why.
import { describe, expect, it } from 'vitest'
import * as messages from './messages'

const BANNED = [
  'canvas',
  'unconfirmed',
  'record',
  'hand-over',
  'handover',
  'way in',
  'cold',
  'outdated',
  'failure',
  'red flag',
  'With sponsorship'
]

/** Each exception: the export it is in, the banned word it may hold, and why. Keep this short. */
const ALLOWED: { at: string; word: string; why: string }[] = []

/** A reassure line describes the posting or the record, never the person: it says nothing the person is or lacks. */
const ABOUT_THE_PERSON = /\byou(?:'|’)?(?:re\b| are\b| aren| lack| have no| can(?:'|’)?t| don(?:'|’)?t have)/i

const modules: Record<string, Record<string, unknown>> = {
  'features/messages.ts': messages,
  ...Object.fromEntries(
    Object.entries(import.meta.glob<Record<string, unknown>>('./**/copy.ts', { eager: true })).map(([p, m]) => [
      `features/${p.slice(2)}`,
      m
    ])
  )
}

/** Sample arguments a copy function is called with: words, then numbers, then nothing. */
const SAMPLES: unknown[][] = [['X', 'Y', 'Z'], [2, 2, 2], []]

/** Every string an exported value holds or, for a function, returns. */
function stringsOf(value: unknown, at: string, out: { at: string; text: string }[], depth = 0) {
  if (depth > 4) return
  if (typeof value === 'string') out.push({ at, text: value })
  else if (typeof value === 'function') {
    for (const args of SAMPLES) {
      try {
        stringsOf((value as (...a: unknown[]) => unknown)(...args), at, out, depth + 1)
      } catch {
        // A function that needs real data (a deal-breaker, a fit read) is covered by its feature's tests.
      }
    }
  } else if (Array.isArray(value)) value.forEach((v, i) => stringsOf(v, `${at}[${i}]`, out, depth + 1))
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) stringsOf(v, `${at}.${k}`, out, depth + 1)
}

/** A word at the start of a word, any case: "record" also finds "records" and "recorded". */
const pattern = (word: string) => new RegExp(`(^|[^a-z])${word.replace(/-/g, '\\-')}`, 'i')

describe('banned words in the copy', () => {
  const all: { at: string; text: string }[] = []
  for (const [file, mod] of Object.entries(modules))
    for (const [name, value] of Object.entries(mod)) stringsOf(value, `${file} ${name}`, all)

  it('reads the copy of every feature', () => {
    expect(Object.keys(modules).length).toBeGreaterThan(10)
    expect(all.length).toBeGreaterThan(500)
  })

  it('finds no banned word outside the allow-list', () => {
    const found = all.flatMap(({ at, text }) =>
      BANNED.filter((w) => pattern(w).test(text))
        .filter((w) => !ALLOWED.some((x) => at.startsWith(x.at) && x.word === w))
        .map((w) => `${at}: "${w}" in "${text}"`)
    )
    expect([...new Set(found)]).toEqual([])
  })

  it('keeps each reassure line about the posting or the record, never the person', () => {
    const lines = all.filter(({ at }) => at.endsWith('_REASSURE'))
    expect(lines.length).toBeGreaterThanOrEqual(4)
    for (const { at, text } of lines) expect(text, at).not.toMatch(ABOUT_THE_PERSON)
  })

  it('keeps every allow-list entry in use, each with a reason', () => {
    for (const x of ALLOWED) {
      expect(x.why.length).toBeGreaterThan(10)
      expect(all.some(({ at, text }) => at.startsWith(x.at) && pattern(x.word).test(text))).toBe(true)
    }
  })
})
