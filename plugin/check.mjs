// Checks the CareerOS plugin folder. Plain Node, no dependencies.
// Run from the repo root: node plugin/check.mjs
// Until the release artifact is published, run: node plugin/check.mjs --allow-placeholder
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, dirname, relative, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const allowPlaceholder = process.argv.includes('--allow-placeholder')
const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const plugin = join(repo, 'plugin/careeros')
const read = (p) => readFileSync(p, 'utf8')
const json = (p) => JSON.parse(read(p))
const manifestPath = join(plugin, '.claude-plugin/plugin.json')
const skillPath = join(plugin, 'skills/careeros/SKILL.md')
const htmlPath = join(plugin, 'app/careeros.html')
const releasePage = join(repo, 'release/release.html')
const appVersion = json(join(repo, 'app/package.json')).version
const LATE = 'This is taking longer than it should. Reload the page. If it stays like this, the app files may be missing or may not match this page: update the CareerOS plugin, then ask Claude to update CareerOS. Or tell us at github.com/kmanicka/CareerOS/issues.'
const PLACEHOLDER = 'https://claude.ai/artifact/REPLACE_WITH_RELEASE_ARTIFACT'

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)])
}
const all = () => files(plugin)

test('plugin.json names the plugin and matches the app version', () => {
  const m = json(manifestPath)
  assert.equal(m.name, 'careeros')
  assert.equal(m.version, appVersion, `plugin.json version ${m.version} differs from app/package.json ${appVersion}`)
  assert.ok(m.description)
})

test('the plugin page is the small shell page', () => {
  assert.ok(existsSync(htmlPath), 'plugin/careeros/app/careeros.html is missing: run npm run build:artifact in app')
  const size = statSync(htmlPath).size
  assert.ok(size < 4 * 1024, `plugin/careeros/app/careeros.html is ${size} bytes, must be under 4 KB`)
  const html = read(htmlPath)
  assert.ok(html.startsWith('<title>CareerOS</title>'))
  assert.ok(html.includes(LATE), 'the plugin page lacks the fallback text shown when app.js does not start')
  const meta = html.match(/<meta name="careeros-version" content="([^"]*)">/)
  assert.ok(meta, 'no careeros-version meta')
  assert.equal(meta[1], json(manifestPath).version, 'page version differs from plugin.json')
  const srcs = [...html.matchAll(/<script\b[^>]*\ssrc="([^"]*)"/g)].map((m) => m[1])
  assert.deepEqual(srcs, ['app.js'], 'the page must load exactly one script, app.js')
})

test('the plugin page pins the SHA-256 of release/app.js and release/app.css', () => {
  // The release artifact's files can change without a new plugin version. The page runs only the files it was built
  // with, so an app change needs a rebuilt page and a new plugin version.
  const html = read(htmlPath)
  for (const [f, re] of [
    ['app.js', /<script type="module" src="app\.js" integrity="([^"]+)"><\/script>/],
    ['app.css', /<link rel="stylesheet" href="app\.css" integrity="([^"]+)">/]
  ]) {
    const m = html.match(re)
    assert.ok(m, `the plugin page does not pin ${f} with an integrity attribute: rebuild with npm run build:artifact`)
    const want = 'sha256-' + createHash('sha256').update(readFileSync(join(repo, 'release', f))).digest('base64')
    assert.equal(m[1], want, `the plugin page pins a different ${f} than release/${f}: rebuild with npm run build:artifact`)
  }
})

test('the committed release bundle is current', () => {
  const js = read(join(repo, 'release/app.js'))
  assert.ok(js.includes('`' + appVersion + '`') || js.includes(`"${appVersion}"`), `release/app.js does not contain version ${appVersion}: rebuild with npm run build:artifact`)
  const lock = json(join(repo, 'app/package-lock.json'))
  const v = (name) => lock.packages[`node_modules/${name}`].version
  const urls = [
    `https://cdn.jsdelivr.net/npm/pdfjs-dist@${v('pdfjs-dist')}/build/pdf.min.mjs`,
    `https://cdn.jsdelivr.net/npm/pdfjs-dist@${v('pdfjs-dist')}/build/pdf.worker.min.mjs`,
    `https://cdn.jsdelivr.net/npm/mammoth@${v('mammoth')}/mammoth.browser.min.js`,
    `https://cdn.jsdelivr.net/npm/docx@${v('docx')}/dist/index.mjs`,
    `https://cdn.jsdelivr.net/npm/pdf-lib@${v('pdf-lib')}/dist/pdf-lib.esm.min.js`
  ]
  for (const u of urls) assert.ok(js.includes(u), `release/app.js does not load ${u}`)
  // The build records the SHA-256 of app.js. A bundle committed without the build that made it fails here.
  const shaFile = join(repo, 'release/app.js.sha256')
  assert.ok(existsSync(shaFile), 'release/app.js.sha256 is missing: rebuild with npm run build:artifact')
  const recorded = read(shaFile).split(/\s+/)[0]
  const actual = createHash('sha256').update(readFileSync(join(repo, 'release/app.js'))).digest('hex')
  assert.equal(actual, recorded, 'release/app.js does not match release/app.js.sha256: rebuild with npm run build:artifact and commit both')
})

test('the release page can never pass for someone\'s CareerOS', () => {
  assert.ok(existsSync(releasePage), 'release/release.html is missing: run npm run build:artifact in app')
  const rel = read(releasePage)
  const title = rel.match(/<title>([^<]*)<\/title>/)
  assert.ok(title, 'release/release.html has no title')
  assert.notEqual(title[1].trim(), 'CareerOS', 'the release page must not be titled CareerOS')
  assert.ok(!rel.includes('careeros-version'), 'the release page must have no careeros-version tag')
  assert.ok(!/<script/i.test(rel), 'the release page must have no script')
  assert.ok(!existsSync(join(repo, 'release/careeros.html')), 'release/careeros.html must not exist: the personal page lives only in the plugin')
})

test('the skill never publishes to the release artifact', () => {
  const s = read(skillPath)
  assert.ok(s.includes("Never publish to the release artifact (the Release URL above), and never treat it as the person's CareerOS, even if it is in their list"),
    'SKILL.md lacks the rule against publishing to the release artifact')
  assert.ok(s.includes('Leave out the artifact whose URL is the Release URL above'), 'SKILL.md does not leave the release artifact out when finding copies')
})

test('the plugin carries no app.js, app.css or large file', () => {
  for (const f of all()) {
    assert.ok(!['app.js', 'app.css'].includes(basename(f)), `${relative(repo, f)} must not be in the plugin`)
    assert.ok(statSync(f).size <= 256 * 1024, `${relative(repo, f)} is over 256 KB`)
  }
})

test('SKILL.md front matter, page path and files map', () => {
  const s = read(skillPath)
  const fm = s.match(/^---\n([\s\S]*?)\n---\n/)
  assert.ok(fm, 'no front matter')
  assert.match(fm[1], /^name: careeros$/m)
  assert.match(fm[1], /^description: .{20,}/m)
  assert.ok(s.includes('${CLAUDE_PLUGIN_ROOT}/app/careeros.html'), 'SKILL.md does not name the page path')
  assert.ok(s.includes('"app.js": {"artifact": RELEASE_URL, "path": "app.js"}'), 'SKILL.md lacks the app.js files entry')
  assert.ok(s.includes('"app.css": {"artifact": RELEASE_URL, "path": "app.css"}'), 'SKILL.md lacks the app.css files entry')
})

test('the capabilities block in SKILL.md equals capabilities.json', () => {
  const s = read(skillPath)
  const block = s.match(/<!-- capabilities:start -->\s*```json\n([\s\S]*?)\n```\s*<!-- capabilities:end -->/)
  assert.ok(block, 'capabilities markers or fenced json block missing')
  assert.deepEqual(JSON.parse(block[1]), json(join(repo, 'app/src/runtime/capabilities.json')))
})

test('SKILL.md names a real release artifact', () => {
  const s = read(skillPath)
  const block = s.match(/<!-- release:start -->\n([\s\S]*?)\n<!-- release:end -->/)
  assert.ok(block, 'release:start / release:end markers missing')
  const line = block[1].match(/^Release: (\S+)$/m)
  assert.ok(line, 'no "Release: <url>" line between the release markers')
  const url = line[1]
  if (url === PLACEHOLDER) {
    assert.ok(allowPlaceholder, 'SKILL.md still has the placeholder release URL. Publish the release artifact and put its URL between the release markers (or pass --allow-placeholder until then).')
    return
  }
  assert.match(url, /^https:\/\/claude\.ai\/artifact\/[A-Za-z0-9]+$/, `release URL ${url} is not a claude.ai artifact link`)
})

test('no personal or trial data in the plugin', () => {
  for (const f of all()) {
    const t = read(f)
    for (const bad of ['my-trial', 'kumaresan.manickavelu@']) assert.ok(!t.includes(bad), `${relative(repo, f)} contains ${bad}`)
    assert.ok(!/linkedin\.com\/in\/[A-Za-z0-9%-]/i.test(t), `${relative(repo, f)} contains a LinkedIn profile URL`)
  }
})

test('plugin.json, SKILL.md and README.md never mention Python', () => {
  for (const f of [manifestPath, skillPath, join(plugin, 'README.md')]) {
    assert.ok(existsSync(f), `${relative(repo, f)} is missing`)
    assert.ok(!/python/i.test(read(f)), `${relative(repo, f)} mentions Python`)
  }
})
