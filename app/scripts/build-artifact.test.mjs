import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = join(dirname(fileURLToPath(import.meta.url)), '..')
const repo = join(app, '..')
const release = join(repo, 'release')
const lock = JSON.parse(readFileSync(join(app, 'package-lock.json'), 'utf8'))
const v = (name) => lock.packages[`node_modules/${name}`].version

// The four libraries load from these pinned files on jsDelivr, at the versions in package-lock.json.
const CDN = 'https://cdn.jsdelivr.net/npm/'
const URLS = [
  `${CDN}pdfjs-dist@${v('pdfjs-dist')}/build/pdf.min.mjs`,
  `${CDN}pdfjs-dist@${v('pdfjs-dist')}/build/pdf.worker.min.mjs`,
  `${CDN}mammoth@${v('mammoth')}/mammoth.browser.min.js`,
  `${CDN}docx@${v('docx')}/dist/index.mjs`,
  `${CDN}pdf-lib@${v('pdf-lib')}/dist/pdf-lib.esm.min.js`
]
// One string found only inside each library's own code: present when it is bundled, absent when it loads from the CDN.
const MARKERS = {
  'pdfjs-dist': 'Setting up fake worker',
  mammoth: 'Could not find file in options',
  docx: 'Could not find content types file',
  'pdf-lib': 'pdf-lib (https://github.com/Hopding/pdf-lib)'
}

const LATE = 'This is taking longer than it should. Reload the page. If it stays like this, the app files may not have been copied: ask Claude to update CareerOS, or tell us at github.com/kmanicka/CareerOS/issues.'

test('release is a small shell page plus app.js and app.css', () => {
  execSync('npm run build:artifact', { cwd: app, stdio: 'pipe' })
  const htmlPath = join(release, 'careeros.html')
  const html = readFileSync(htmlPath, 'utf8')
  const version = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')).version
  assert.ok(html.startsWith('<title>CareerOS</title>\n'), 'page must start with its title')
  assert.ok(html.includes(`<meta name="careeros-version" content="${version}">`))
  assert.ok(html.includes('<script type="application/json" id="claude-artifacts-manifest">{"permissions": []}</script>'))
  assert.ok(statSync(htmlPath).size < 4 * 1024, `page is ${statSync(htmlPath).size} bytes, must be under 4 KB`)
  const scripts = html.match(/<script\b[^>]*>/g) ?? []
  const withSrc = scripts.filter((s) => /\ssrc=/.test(s))
  assert.equal(withSrc.length, 1, 'exactly one script with a src')
  assert.match(withSrc[0], /\ssrc="app\.js"/)
  assert.equal(scripts.length, 2, 'only the manifest and app.js')
  assert.ok(html.includes('<link rel="stylesheet" href="app.css">'))
  assert.ok(html.includes('<p class="boot">Opening CareerOS…</p>'))
  assert.ok(html.includes(`<p class="boot late">${LATE}</p>`), 'the late fallback paragraph is missing')
  assert.match(html, /\.late \{ opacity: 0; animation: careeros-late 0s 8s forwards; \}/)
  assert.ok(!/<html|<head|<body|<!doctype/i.test(html), 'the host adds the skeleton')

  for (const f of ['app.js', 'app.css']) assert.ok(existsSync(join(release, f)), `release/${f} is missing`)
  const total = ['careeros.html', 'app.js', 'app.css'].reduce((n, f) => n + statSync(join(release, f)).size, 0)
  assert.ok(total < 16 * 1024 * 1024)

  const js = readFileSync(join(release, 'app.js'), 'utf8')
  for (const u of URLS) assert.ok(js.includes(u), `app.js does not load ${u}`)
  for (const [lib, m] of Object.entries(MARKERS)) assert.ok(!js.includes(m), `app.js bundles ${lib}`)

  assert.equal(readFileSync(join(repo, 'plugin/careeros/app/careeros.html'), 'utf8'), html, 'plugin page differs from release page')
})

test('BUNDLE_LIBS=1 bundles the four libraries instead', () => {
  const out = mkdtempSync(join(tmpdir(), 'careeros-bundled-'))
  try {
    execSync(`npm run build:artifact -- --out "${out}"`, { cwd: app, stdio: 'pipe', env: { ...process.env, BUNDLE_LIBS: '1' } })
    const js = readFileSync(join(out, 'app.js'), 'utf8')
    for (const u of URLS) assert.ok(!js.includes(u), `bundled app.js still names ${u}`)
    for (const [lib, m] of Object.entries(MARKERS)) assert.ok(js.includes(m), `bundled app.js lacks ${lib}`)
    assert.ok(existsSync(join(out, 'careeros.html')) && existsSync(join(out, 'app.css')))
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
})
