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
const script = readFileSync(join(out, js), 'utf8').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')
const style = css ? readFileSync(join(out, css), 'utf8') : ''

const page = `<title>CareerOS</title>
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
