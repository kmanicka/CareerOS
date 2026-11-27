// Builds the CareerOS release.
//   release/release.html    the release artifact's own page: plain text titled "CareerOS release files",
//                           with no version tag, no manifest and no script, so it can never pass for someone's CareerOS
//   release/app.js          the app, one ES module
//   release/app.css         its styles
//   release/app.js.sha256   the SHA-256 of app.js and the system it was built on (plugin/check.mjs compares them)
// It writes the personal page (the artifact host adds the <html>/<head>/<body> skeleton) to
// plugin/careeros/app/careeros.html (the plugin ships only that page)
// and keeps the capabilities block in SKILL.md equal to src/runtime/capabilities.json.
//
//   npm run build:artifact                    pdf.js, mammoth, docx and pdf-lib load from jsDelivr
//   BUNDLE_LIBS=1 npm run build:artifact      the four libraries are bundled into app.js
//   npm run build:artifact -- --out <dir>     writes careeros.html, release.html, app.js and app.css to <dir> (no plugin or SKILL.md change)
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, copyFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const repo = join(root, '..')
const outArg = process.argv.indexOf('--out')
const custom = outArg !== -1
const releaseDir = custom ? resolve(process.argv[outArg + 1]) : join(repo, 'release')

const b = spawnSync('npx', ['vite', 'build', '--config', 'vite.artifact.config.ts', '--logLevel', 'warn'], {
  cwd: root,
  stdio: 'inherit'
})
if (b.status !== 0) process.exit(b.status ?? 1)

const out = join(root, 'out/artifact')
const script = readFileSync(join(out, 'app.js'), 'utf8')
const style = readFileSync(join(out, 'app.css'), 'utf8')

// app.js is its own file, so strings inside it such as "</script" or "<!DOCTYPE" need no escaping.
// A broken bundle must fail the build: check it parses as an ES module.
const tmp = mkdtempSync(join(tmpdir(), 'careeros-check-'))
try {
  writeFileSync(join(tmp, 'app.mjs'), script)
  const check = spawnSync(process.execPath, ['--check', join(tmp, 'app.mjs')], { encoding: 'utf8' })
  if (check.status !== 0) {
    console.error(check.stderr)
    throw new Error('app.js is not a valid ES module')
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
// Nothing tied to this machine may end up in the bundle.
if (script.includes(repo) || style.includes(repo)) throw new Error('The bundle contains a local file path')

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

// If app.js never runs (blocked, or not copied into the artifact), the person is not left with a blank wait.
const LATE =
  'This is taking longer than it should. Reload the page. If it stays like this, the app files may not have been copied: ask Claude to update CareerOS, or tell us at github.com/kmanicka/CareerOS/issues.'

const page = `<title>CareerOS</title>
<meta name="careeros-version" content="${version}">
<!--
  CareerOS: a private app for managing a job search, published as a Claude artifact.
  This page only starts the app. The app itself is app.js and its styles are app.css;
  both are published beside this page as supporting files of the same artifact.
  Source: https://github.com/kmanicka/CareerOS
-->
<script type="application/json" id="claude-artifacts-manifest">{"permissions": []}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,200..800;1,6..72,200..800&family=Schibsted+Grotesk:wght@400..900&display=swap">
<link rel="stylesheet" href="app.css">
<style>
  body { margin: 0; background: #f2f3f1; color: #1b2421; }
  .boot { margin: 0; padding: 48px 24px; color: #5d6763; font: 15px/1.5 -apple-system, system-ui, sans-serif; }
  /* Shown only if app.js has not replaced this text after 8 seconds. Hidden, not transparent, so screen readers do not
     read it out at once. Not motion, so it also runs with reduced motion. */
  .late { visibility: hidden; animation: careeros-late 0s 8s forwards; }
  @keyframes careeros-late { to { visibility: visible; } }
  @media (prefers-reduced-motion: reduce) { .late { animation: careeros-late 0s 8s forwards !important; } }
  @media (prefers-color-scheme: dark) {
    body { background: #151918; color: #e6ebe8; }
    .boot { color: #a0aaa5; }
  }
</style>
<div id="root">
<p class="boot">Opening CareerOS…</p>
<p class="boot late">${LATE}</p>
</div>
<script type="module" src="app.js"></script>
`

// The release artifact's own page. It is what anyone with the release link sees, and it must never look like CareerOS
// to the skill: no careeros-version tag, no manifest asking for anything, no script.
const releasePage = `<title>CareerOS release files</title>
<style>
  body { margin: 0; background: #f2f3f1; color: #1b2421; font: 16px/1.55 -apple-system, system-ui, sans-serif; }
  main { max-width: 36rem; margin: 0 auto; padding: 48px 24px; }
  h1 { font-size: 22px; font-weight: 600; margin: 0 0 12px; }
  p { margin: 0 0 12px; }
  a { color: #24553f; }
  @media (prefers-color-scheme: dark) {
    body { background: #151918; color: #e6ebe8; }
    a { color: #8fc7a8; }
  }
</style>
<main>
<h1>CareerOS release files</h1>
<p>These are the app files that the CareerOS plugin copies when it sets up your own private copy. To use CareerOS, add the plugin in Claude and say: open CareerOS.</p>
<p>Version ${version}</p>
<p><a href="https://github.com/kmanicka/CareerOS">github.com/kmanicka/CareerOS</a></p>
</main>
`

mkdirSync(releaseDir, { recursive: true })
writeFileSync(join(releaseDir, 'release.html'), releasePage)
copyFileSync(join(out, 'app.js'), join(releaseDir, 'app.js'))
copyFileSync(join(out, 'app.css'), join(releaseDir, 'app.css'))
const kb = (s) => `${(Buffer.byteLength(s) / 1024).toFixed(1)} KB`
const where = custom ? releaseDir : 'release'
console.log(`${where}/release.html  ${kb(releasePage)}\n${where}/app.js  ${kb(script)}\n${where}/app.css  ${kb(style)}`)
if (custom) {
  writeFileSync(join(releaseDir, 'careeros.html'), page)
  console.log(`${where}/careeros.html  ${kb(page)}`)
  process.exit(0)
}
// An older build wrote the personal page here too; it now lives only in the plugin.
if (existsSync(join(releaseDir, 'careeros.html'))) rmSync(join(releaseDir, 'careeros.html'))
const sha = createHash('sha256')
  .update(readFileSync(join(releaseDir, 'app.js')))
  .digest('hex')
writeFileSync(join(releaseDir, 'app.js.sha256'), `${sha}  app.js  built-on ${process.platform}\n`)
console.log(`release/app.js.sha256  ${sha}`)

// The plugin ships only the personal page; app.js and app.css are copied from the release artifact when published.
const target = join(repo, 'plugin/careeros/app')
mkdirSync(target, { recursive: true })
writeFileSync(join(target, 'careeros.html'), page)
console.log(`plugin/careeros/app/careeros.html  ${kb(page)}`)

// Keep the capabilities in the skill identical to the ones the app declares.
const skillFile = join(repo, 'plugin/careeros/skills/careeros/SKILL.md')
const caps = JSON.stringify(JSON.parse(readFileSync(join(root, 'src/runtime/capabilities.json'), 'utf8')), null, 2)
const START = '<!-- capabilities:start -->'
const END = '<!-- capabilities:end -->'
const skill = readFileSync(skillFile, 'utf8')
const count = (m) => skill.split(m).length - 1
const block = (c) => START + '\n```json\n' + c + '\n```\n' + END
let next
if (count(START) === 0 && count(END) === 0) {
  next = skill.replace(/\n*$/, '\n\n') + block(caps) + '\n' // markers missing: add them at the end
} else {
  const s = skill.indexOf(START)
  const e = skill.indexOf(END)
  if (count(START) !== 1 || count(END) !== 1 || e < s) {
    throw new Error('SKILL.md needs exactly one capabilities:start marker followed by one capabilities:end marker')
  }
  next = skill.slice(0, s) + block(caps) + skill.slice(e + END.length)
}
if (next !== skill) writeFileSync(skillFile, next)
console.log('plugin/careeros/skills/careeros/SKILL.md  capabilities block up to date')
