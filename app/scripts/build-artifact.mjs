// Builds plugin/careeros/app/careeros.html: CareerOS as a single page for a Claude artifact.
// The artifact host adds the <html>/<head>/<body> skeleton, so the page starts
// with its title, fonts and styles, then the app.
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const target = join(root, '..', 'plugin/careeros/app')
const b = spawnSync('npx', ['vite', 'build', '--config', 'vite.artifact.config.ts'], { cwd: root, stdio: 'inherit' })
if (b.status !== 0) process.exit(b.status ?? 1)

const out = join(root, 'out/artifact')
const html = readFileSync(join(out, 'index.html'), 'utf8')
const js = html.match(/<script[^>]*src="\.\/([^"]+\.js)"/)?.[1]
const css = html.match(/<link[^>]*rel="stylesheet"[^>]*href="\.\/([^"]+\.css)"/)?.[1]
if (!js) throw new Error('No script in the build output')
// Bundled XML and PDF readers hold strings such as "<!DOCTYPE " that are not page skeleton.
// Writing one character as a \x escape keeps the same string while the page stays free of a skeleton.
const hex = (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`
const script = readFileSync(join(out, js), 'utf8')
  .replace(/<\/script/gi, '<\\/script')
  .replace(/<!--/g, '<\\!--')
  .replace(/<(!doctype|html|head|body)/gi, (_, w) => (w[0] === '!' ? `<${hex('!')}${w.slice(1)}` : `<${hex(w[0])}${w.slice(1)}`))
const style = css ? readFileSync(join(out, css), 'utf8') : ''

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

const page = `<title>CareerOS</title>
<meta name="careeros-version" content="${version}">
<script type="application/json" id="claude-artifacts-manifest">{"permissions": []}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,200..800;1,6..72,200..800&family=Schibsted+Grotesk:wght@400..900&display=swap">
<style>
${style}
.boot { margin: 0; padding: 48px 24px; color: var(--graphite); font: 15px/1.5 var(--ui); }
</style>
<div id="root"><p class="boot">Opening CareerOS…</p></div>
<script type="module">
${script}
</script>
`
mkdirSync(target, { recursive: true })
writeFileSync(join(target, 'careeros.html'), page)
console.log(`plugin/careeros/app/careeros.html  ${(page.length / 1024).toFixed(0)} KB`)

// Keep the capabilities in the skill identical to the ones the app declares.
const skillFile = join(root, '..', 'plugin/careeros/skills/careeros/SKILL.md')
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
