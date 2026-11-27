// Packages plugin/careeros as plugin/dist/careeros.plugin: a zip of the plugin folder's contents,
// the same way the step 0 probe was packaged. Install it in the Claude desktop app with
// Customize > Plugins > Add > Upload plugin, or load the folder in Claude Code with --plugin-dir.
// Run from anywhere: node plugin/package.mjs   (or npm run package:plugin in app)
import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const plugin = join(here, 'careeros')
const dist = join(here, 'dist')
const file = join(dist, 'careeros.plugin')

const check = spawnSync(process.execPath, [join(here, 'check.mjs'), ...process.argv.slice(2)], { stdio: 'inherit' })
if (check.status !== 0) {
  console.error('plugin/check.mjs failed; not packaging. Until the release URL is set, pass --allow-placeholder.')
  process.exit(1)
}

mkdirSync(dist, { recursive: true })
rmSync(file, { force: true })
const zip = spawnSync('zip', ['-qrX', file, '.', '-x', '*.DS_Store'], { cwd: plugin, stdio: 'inherit' })
if (zip.status !== 0) process.exit(zip.status ?? 1)
console.log(`plugin/dist/careeros.plugin  ${(statSync(file).size / 1024).toFixed(1)} KB`)
