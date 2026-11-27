// Checks the CareerOS plugin folder. Plain Node, no dependencies. Run from the repo root: node plugin/check.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const plugin = join(repo, 'plugin/careeros')
const read = (p) => readFileSync(p, 'utf8')
const json = (p) => JSON.parse(read(p))
const manifestPath = join(plugin, '.claude-plugin/plugin.json')
const skillPath = join(plugin, 'skills/careeros/SKILL.md')
const htmlPath = join(plugin, 'app/careeros.html')
const appVersion = json(join(repo, 'app/package.json')).version

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)])
}
const all = () => files(plugin)

test('plugin.json names the plugin and matches the app version', () => {
  const m = json(manifestPath)
  assert.equal(m.name, 'careeros')
  assert.equal(m.version, appVersion)
  assert.ok(m.description)
})

test('the built page exists, carries the version, and loads no outside script', () => {
  assert.ok(existsSync(htmlPath), 'plugin/careeros/app/careeros.html is missing')
  const html = read(htmlPath)
  assert.ok(html.startsWith('<title>CareerOS</title>'))
  assert.ok(html.includes(`<meta name="careeros-version" content="${json(manifestPath).version}">`))
  assert.ok(html.includes(appVersion))
  assert.ok(!/<script[^>]+src=/.test(html))
})

test('SKILL.md front matter and path', () => {
  const s = read(skillPath)
  const fm = s.match(/^---\n([\s\S]*?)\n---\n/)
  assert.ok(fm, 'no front matter')
  assert.match(fm[1], /^name: careeros$/m)
  assert.match(fm[1], /^description: .{20,}/m)
  assert.ok(s.includes('${CLAUDE_PLUGIN_ROOT}/app/careeros.html'))
})

test('the capabilities block in SKILL.md equals capabilities.json', () => {
  const s = read(skillPath)
  const block = s.match(/<!-- capabilities:start -->\s*```json\n([\s\S]*?)\n```\s*<!-- capabilities:end -->/)
  assert.ok(block, 'capabilities markers or fenced json block missing')
  assert.deepEqual(JSON.parse(block[1]), json(join(repo, 'app/src/runtime/capabilities.json')))
})

test('no file other than the page is larger than 256 KB', () => {
  for (const f of all()) {
    if (f === htmlPath) continue
    assert.ok(statSync(f).size <= 256 * 1024, `${relative(repo, f)} is too large`)
  }
})

test('no personal or trial data in the plugin', () => {
  for (const f of all()) {
    const t = read(f)
    for (const bad of ['my-trial', 'kumaresan.manickavelu@']) assert.ok(!t.includes(bad), `${relative(repo, f)} contains ${bad}`)
    assert.ok(!/linkedin\.com\/in\/[A-Za-z0-9%-]/i.test(t), `${relative(repo, f)} contains a LinkedIn profile URL (templated app code is fine)`)
  }
})

test('plugin.json, SKILL.md and README.md never mention Python', () => {
  for (const f of [manifestPath, skillPath, join(plugin, 'README.md')]) {
    assert.ok(existsSync(f), `${relative(repo, f)} is missing`)
    assert.ok(!/python/i.test(read(f)), `${relative(repo, f)} mentions Python`)
  }
})
