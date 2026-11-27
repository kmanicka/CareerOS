// Fails on a raw colour (hex, rgb(), rgba(), hsl(), hsla(), or a %23-encoded hex in a data URL) in any
// src/**/*.css other than ui/tokens.css. Colours belong in tokens.css; use var(--token) everywhere else.
// Usage: node scripts/check-css.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src')
const TOKENS = 'ui/tokens.css'

// Colours that no token matches in both themes. Each entry is `file: value`; an entry that no longer matches fails too.
const ALLOWED = new Set([
  'ui/Drawer.css: rgba(21, 25, 24, 0.24)', // the scrim: the dark theme's --paper at 24%, in both themes
  'ui/Switch.css: #fff', // the knob stays white in dark mode; --sheet and --on-pine do not
  'ui/Switch.css: rgba(0, 0, 0, 0.2)', // the knob's shadow
  'ui/Select.css: %238d9692' // the chevron in an SVG data URL, which cannot read a custom property
])

const COLOUR = /#[0-9a-f]{3,8}\b|%23[0-9a-f]{6}\b|\b(?:rgba?|hsla?)\([^)]*\)/gi

const files = []
;(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n)
    if (statSync(p).isDirectory()) walk(p)
    else if (n.endsWith('.css')) files.push(p)
  }
})(SRC)

const problems = []
const used = new Set()
for (const file of files.sort()) {
  const rel = relative(SRC, file)
  if (rel === TOKENS) continue
  const lines = readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
    .split('\n')
  lines.forEach((line, i) => {
    for (const [value] of line.matchAll(COLOUR)) {
      const key = `${rel}: ${value}`
      if (ALLOWED.has(key)) used.add(key)
      else problems.push(`${rel}:${i + 1}: raw colour ${value}; use a token from ${TOKENS}`)
    }
  })
}
for (const key of ALLOWED) if (!used.has(key)) problems.push(`allowlist entry no longer matches anything: ${key}`)

for (const p of problems) console.log(p)
console.log(`${problems.length} raw colour problem(s)`)
if (problems.length) process.exit(1)
