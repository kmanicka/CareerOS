import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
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

const LATE =
  'This is taking longer than it should. Reload the page. If it stays like this, the app files may be missing or may not match this page: update the CareerOS plugin, then ask Claude to update CareerOS. Or tell us at github.com/kmanicka/CareerOS/issues.'

test('the plugin page is a small shell page, and the release holds app.js, app.css and a plain release page', () => {
  execSync('npm run build:artifact', { cwd: app, stdio: 'pipe' })
  const htmlPath = join(repo, 'plugin/careeros/app/careeros.html')
  const html = readFileSync(htmlPath, 'utf8')
  const version = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')).version
  assert.ok(html.startsWith('<title>CareerOS</title>\n'), 'page must start with its title')
  assert.ok(html.includes(`<meta name="careeros-version" content="${version}">`))
  assert.ok(
    html.includes('<script type="application/json" id="claude-artifacts-manifest">{"permissions": []}</script>')
  )
  assert.ok(statSync(htmlPath).size < 4 * 1024, `page is ${statSync(htmlPath).size} bytes, must be under 4 KB`)
  const scripts = html.match(/<script\b[^>]*>/g) ?? []
  const withSrc = scripts.filter((s) => /\ssrc=/.test(s))
  assert.equal(withSrc.length, 1, 'exactly one script with a src')
  assert.match(withSrc[0], /\ssrc="app\.js"/)
  assert.equal(scripts.length, 2, 'only the manifest and app.js')
  // The page runs only the app.js and app.css it was built with.
  const sri = (f) =>
    'sha256-' +
    createHash('sha256')
      .update(readFileSync(join(release, f)))
      .digest('base64')
  assert.ok(
    html.includes(`<script type="module" src="app.js" integrity="${sri('app.js')}"></script>`),
    'app.js is not pinned to the built file'
  )
  assert.ok(
    html.includes(`<link rel="stylesheet" href="app.css" integrity="${sri('app.css')}">`),
    'app.css is not pinned to the built file'
  )
  assert.ok(html.includes('<p class="boot">Opening CareerOS…</p>'))
  assert.ok(html.includes(`<p class="boot late">${LATE}</p>`), 'the late fallback paragraph is missing')
  assert.match(html, /\.late \{ visibility: hidden; animation: careeros-late 0s 8s forwards; \}/)
  assert.match(html, /@keyframes careeros-late \{ to \{ visibility: visible; \} \}/)
  assert.ok(!/opacity/.test(html), 'the late paragraph must be hidden, not transparent, so it is not read out at once')
  assert.ok(!/<html|<head|<body|<!doctype/i.test(html), 'the host adds the skeleton')

  for (const f of ['app.js', 'app.css', 'release.html', 'app.js.sha256'])
    assert.ok(existsSync(join(release, f)), `release/${f} is missing`)
  assert.ok(!existsSync(join(release, 'careeros.html')), 'the personal page must not be in release/')
  const total = ['release.html', 'app.js', 'app.css'].reduce((n, f) => n + statSync(join(release, f)).size, 0)
  assert.ok(total < 16 * 1024 * 1024)

  const rel = readFileSync(join(release, 'release.html'), 'utf8')
  assert.ok(rel.startsWith('<title>CareerOS release files</title>\n'))
  assert.ok(!rel.includes('careeros-version'), 'the release page must have no version tag')
  assert.ok(!/<script/i.test(rel), 'the release page must have no script and no manifest')
  assert.ok(rel.includes(`Version ${version}`))
  assert.ok(rel.includes('add the plugin in Claude and say: open CareerOS'))
  assert.ok(rel.includes('https://github.com/kmanicka/CareerOS'))
  const sha = createHash('sha256')
    .update(readFileSync(join(release, 'app.js')))
    .digest('hex')
  assert.match(
    readFileSync(join(release, 'app.js.sha256'), 'utf8'),
    new RegExp(`^${sha}  app\\.js  built-on ${process.platform}\n$`)
  )

  const js = readFileSync(join(release, 'app.js'), 'utf8')
  for (const u of URLS) assert.ok(js.includes(u), `app.js does not load ${u}`)
  for (const [lib, m] of Object.entries(MARKERS)) assert.ok(!js.includes(m), `app.js bundles ${lib}`)
})

test('BUNDLE_LIBS=1 bundles the four libraries instead', () => {
  const out = mkdtempSync(join(tmpdir(), 'careeros-bundled-'))
  try {
    execSync(`npm run build:artifact -- --out "${out}"`, {
      cwd: app,
      stdio: 'pipe',
      env: { ...process.env, BUNDLE_LIBS: '1' }
    })
    const js = readFileSync(join(out, 'app.js'), 'utf8')
    for (const u of URLS) assert.ok(!js.includes(u), `bundled app.js still names ${u}`)
    for (const [lib, m] of Object.entries(MARKERS)) assert.ok(js.includes(m), `bundled app.js lacks ${lib}`)
    assert.ok(
      existsSync(join(out, 'careeros.html')) &&
        existsSync(join(out, 'app.css')) &&
        existsSync(join(out, 'release.html'))
    )
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
})
