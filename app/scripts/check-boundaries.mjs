// Checks the import rules in docs/ARCHITECTURE.md. Tests and test data (src/test/) are exempt,
// and no production code may import src/test/.
// Usage: node scripts/check-boundaries.mjs [--strict]   (--strict exits 1 on any violation)
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src')
// Higher layers may import lower ones. Files directly in src/ (App, Shell, router…) are the top.
const RANK = {
  app: 9,
  features: 8,
  ui: 7,
  ai: 6,
  honesty: 6,
  export: 6,
  ingest: 6,
  domain: 5,
  routing: 5,
  state: 4,
  model: 3,
  runtime: 2,
  libs: 1
}

const files = []
;(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n)
    if (statSync(p).isDirectory()) walk(p)
    else if (/\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) && !n.endsWith('.d.ts'))
      files.push(p)
  }
})(SRC)

/** Layer and, for features, the feature name, of a file under src/. */
function where(file) {
  const parts = relative(SRC, file).split('/')
  if (parts.length === 1) {
    const name = parts[0].replace(/\.(ts|tsx)$/, '')
    if (RANK[name] !== undefined && name !== 'app') return { layer: name } // a directory import such as '../ui'
    if (name === 'router' || name === 'nav') return { layer: 'routing' }
    return { layer: name.startsWith('libs') ? 'libs' : 'app' }
  }
  if (parts[0] === 'features')
    return { layer: 'features', feature: parts.length > 2 ? parts[1] : null, rest: parts.slice(2).join('/') }
  return { layer: parts[0] }
}

const problems = []
for (const file of files) {
  const from = where(file)
  if (from.layer === 'test') continue
  const src = readFileSync(file, 'utf8')
  for (const m of src.matchAll(/(?:from\s+|import\s*\()\s*['"](\.[^'"]+)['"]/g)) {
    const target = resolve(dirname(file), m[1])
    if (!target.startsWith(SRC)) continue
    const to = where(target)
    const at = `${relative(SRC, file)} → ${m[1]}`
    if (to.layer === 'test') {
      problems.push(`${at}: production code imports test code`)
      continue
    }
    if (from.layer === 'ui' && to.layer !== 'ui' && to.layer !== 'libs') {
      problems.push(`${at}: ui/ may import only ui/`)
      continue
    }
    if (from.layer === 'features' && to.layer === 'features' && to.feature && from.feature !== to.feature) {
      const viaIndex = to.rest === '' || to.rest === 'index' || to.rest === 'index.ts'
      if (!viaIndex) problems.push(`${at}: another feature's files; import its index.ts or move the code down`)
      continue
    }
    const a = RANK[from.layer],
      b = RANK[to.layer]
    if (a !== undefined && b !== undefined && b > a)
      problems.push(`${at}: ${from.layer} may not import ${to.layer} (a higher layer)`)
  }
}

for (const p of problems) console.log(p)
console.log(`${problems.length} import boundary problem(s)`)
if (problems.length && process.argv.includes('--strict')) process.exit(1)
