import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = join(dirname(fileURLToPath(import.meta.url)), '..')
const repo = join(app, '..')

test('artifact is one self-contained page', () => {
  execSync('npm run build:artifact', { cwd: app, stdio: 'pipe' })
  const html = readFileSync(join(repo, 'plugin/careeros/app/careeros.html'), 'utf8')
  assert.ok(html.startsWith('<title>CareerOS</title>'))
  const version = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')).version
  assert.ok(html.startsWith(`<title>CareerOS</title>\n<meta name="careeros-version" content="${version}">`))
  assert.ok(html.includes('id="claude-artifacts-manifest">{"permissions": []}'))
  assert.ok(Buffer.byteLength(html) < 16 * 1024 * 1024)
  assert.ok(!/<script[^>]+src=/.test(html)) // no external scripts in the core
  assert.ok(!/<html|<head|<body|<!doctype/i.test(html)) // host adds the skeleton
})
