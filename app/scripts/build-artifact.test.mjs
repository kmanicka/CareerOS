import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = join(dirname(fileURLToPath(import.meta.url)), '..')
const repo = join(app, '..')
const release = join(repo, 'release')
// One string found only inside each library's own code: present because each is bundled into app.js (#61).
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
    html.includes(
      '<script type="application/json" id="claude-artifacts-manifest">{"permissions":["notifications"]}</script>'
    ),
    'the page asks the installed window only for notifications (#540)'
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

  // The plugin ships the same app files as the release, and the skill publishes them from there (#116).
  for (const f of ['app.js', 'app.css'])
    assert.ok(
      readFileSync(join(repo, 'plugin/careeros/app', f)).equals(readFileSync(join(release, f))),
      `plugin/careeros/app/${f} differs from release/${f}`
    )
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
  for (const [lib, m] of Object.entries(MARKERS)) assert.ok(js.includes(m), `app.js does not bundle ${lib}`)
  // Nothing loads from another host: no CDN in the code, and no font host in the page or the styles.
  assert.ok(!js.includes('cdn.jsdelivr.net/npm/'), 'app.js still loads code from jsDelivr')
  const css = readFileSync(join(release, 'app.css'), 'utf8')
  for (const host of ['fonts.googleapis.com', 'fonts.gstatic.com']) {
    assert.ok(!html.includes(host), `the page still asks ${host}`)
    assert.ok(!css.includes(host), `app.css still asks ${host}`)
  }
  assert.match(css, /font-family:\s*["']?Fraunces Variable/, 'app.css lacks the bundled Fraunces face')
  assert.match(css, /src:\s*url\(["']?data:font\/woff2/, 'the fonts are not inlined as data URIs')
})

test('the build writes the contract block in SKILL.md from contract.json', () => {
  // Runs after the build test above, which rewrote SKILL.md's blocks.
  const skill = readFileSync(join(repo, 'plugin/careeros/skills/careeros/SKILL.md'), 'utf8')
  const contract = JSON.parse(readFileSync(join(app, 'src/runtime/contract.json'), 'utf8'))
  assert.deepEqual(Object.keys(contract), ['version'])
  assert.match(contract.version, /^\d+\.\d+\.\d+$/, 'contract.json must name one exact version')
  const block = skill.match(/<!-- contract:start -->\n```json\n([\s\S]*?)\n```\n<!-- contract:end -->/)
  assert.ok(block, 'SKILL.md has no contract block')
  assert.deepEqual(JSON.parse(block[1]), contract)
  assert.equal(skill.split('<!-- contract:start -->').length, 2, 'exactly one contract block')
  // The number lives only in contract.json and the block written from it.
  assert.equal(skill.split(contract.version).length, 2, 'the version appears in SKILL.md only inside the block')
})
