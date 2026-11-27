// Fails on user-facing copy written inline in a feature component instead of the feature's copy.ts.
// It scans src/features/**/*.tsx (not tests) for JSX text, and for string literals given to label, title,
// placeholder, aria-label or children, that have 4 or more words. Short labels ("Save", "Try again") may stay inline.
// Usage: node scripts/check-copy.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src')
const FEATURES = join(SRC, 'features')
const MIN_WORDS = 4

// Sentences that wrap inline markup (a link, <strong>), where splitting the words out would hurt reading.
// Each entry is `file: text`; an entry that no longer matches fails too.
const ALLOWED = new Set([])

const PROP = /(?:^|[\s{(])(?:label|title|placeholder|aria-label|children)=(?:\{\s*)?(["'`])((?:(?!\1)[^\\]|\\.)*)\1/g
// Text between a tag (or a JSX expression) and the next tag or expression. `=>` and comparisons are not tags.
const TEXT = /(?:(?<![=\s-])>|\})([^<>{}]*)(?=<|\{)/g

// A segment that holds any of these is code between two braces or tags, not JSX text.
const CODE = /[=;|]|&&|\b(?:import|export|function|const|return|interface|async)\b|\bfrom ['"]|\bif \(/

// Words outside any ${...} placeholder.
const words = (s) =>
  s
    .replace(/\$\{[^}]*\}/g, ' ')
    .split(/\s+/)
    .filter((w) => /\p{L}/u.test(w)).length
const flat = (s) => s.replace(/\s+/g, ' ').trim()

const files = []
;(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n)
    if (statSync(p).isDirectory()) walk(p)
    else if (n.endsWith('.tsx') && !n.endsWith('.test.tsx')) files.push(p)
  }
})(FEATURES)

const problems = []
const used = new Set()
for (const file of files.sort()) {
  const rel = relative(SRC, file)
  // Blank out comments, keeping line breaks so line numbers stay right.
  const src = readFileSync(file, 'utf8').replace(/\{?\/\*[\s\S]*?\*\/\}?|(?<![:'"`])\/\/[^\n]*/g, (c) =>
    c.replace(/[^\n]/g, ' ')
  )
  const lineOf = (i) => src.slice(0, i).split('\n').length
  const found = []
  for (const m of src.matchAll(PROP)) found.push([m.index, m[2]])
  for (const m of src.matchAll(TEXT)) {
    if (CODE.test(m[1])) continue
    found.push([m.index, m[1]])
  }
  for (const [i, text] of found) {
    if (words(text) < MIN_WORDS) continue
    const key = `${rel}: ${flat(text)}`
    if (ALLOWED.has(key)) used.add(key)
    else problems.push(`${rel}:${lineOf(i)}: inline copy "${flat(text)}"; move it to the feature's copy.ts`)
  }
}
for (const key of ALLOWED) if (!used.has(key)) problems.push(`allowlist entry no longer matches anything: ${key}`)

for (const p of problems) console.log(p)
console.log(`${problems.length} inline copy problem(s)`)
if (problems.length) process.exit(1)
