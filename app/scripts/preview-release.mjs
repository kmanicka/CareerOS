// Serves the built release (the plugin's careeros.html with release/app.js and app.css) at http://localhost:5199,
// wrapping the page in a document skeleton the way the Claude artifact host does.
// The release build has no local stand-in runtime, so this preview puts a small in-memory stand-in for the Claude host
// (window.claude) in front of the page: storage, downloads, and Claude's answers taken from the browser tests' seed.
// The app itself never reads the seed. Add ?nohost to the address to serve the page with no host at all.
// Usage: npm run preview:release   (after npm run build:artifact; RELEASE_DIR=<dir> serves another build)
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = join(dirname(fileURLToPath(import.meta.url)), '../..')
const release = process.env.RELEASE_DIR ?? join(repo, 'release')
// A --out build has its own careeros.html; the normal build keeps the personal page only in the plugin.
const pagePath = existsSync(join(release, 'careeros.html'))
  ? join(release, 'careeros.html')
  : join(repo, 'plugin/careeros/app/careeros.html')
const port = Number(process.env.PORT ?? 5199)
const TYPES = { 'app.js': 'text/javascript; charset=utf-8', 'app.css': 'text/css; charset=utf-8' }

if (!existsSync(pagePath) || !existsSync(join(release, 'app.js'))) {
  console.error('The built page or release/app.js is missing. Run npm run build:artifact first.')
  process.exit(1)
}

// A stand-in for the Claude host, for this preview only. Claude's answers come from window.__CAREEROS_SEED__ (set by
// the browser tests), picked by the first words of each task's prompt.
const HOST = `(function () {
  if (/[?&]nohost\\b/.test(location.search)) return
  var clone = function (x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)) }
  var mem = {}
  var colOf = function (p) { return mem[p] || (mem[p] = new Map()) }
  var TASKS = [['readResume', 'Read the resume below'], ['readLink', 'Read the web page below'], ['readPosting', 'Read the job posting below'],
    ['assessFit', 'You are helping one person decide'], ['writeResume', "You are writing one person's resume"], ['writeLinkedInEdits', 'You are proposing new text']]
  var answer = function (prompt) {
    var seed = (window.__CAREEROS_SEED__ && window.__CAREEROS_SEED__.ai) || {}
    var t = TASKS.filter(function (x) { return prompt.indexOf(x[1]) === 0 })[0]
    if (!t || !(t[0] in seed)) throw { code: 'sampling_disabled', message: 'no answer for this preview' }
    var v = seed[t[0]]
    if (v && v.__error) throw { code: v.__error === 'unavailable' ? 'sampling_disabled' : v.__error, message: v.__error }
    return typeof v === 'function' ? v(prompt) : clone(v)
  }
  var caps = {
    sample: { limits: async function () { return { maxPromptBytes: 400000 } }, json: async function (p) { return answer(p) } },
    user: { id: async function () { return 'preview' } },
    db: {
      collection: function (path) {
        var c = colOf(path)
        var upTo = function (n) { return { get: async function () { return { docs: Array.from(c.values()).slice(0, n).map(function (d) { return { data: function () { return clone(d) } } }) } } } }
        return {
          doc: function (id) {
            return {
              set: async function (d) { c.set(id, clone(d)) },
              get: async function () { return { exists: c.has(id), data: function () { return clone(c.get(id)) } } },
              delete: async function () { c.delete(id) }
            }
          },
          limit: upTo,
          get: upTo(Infinity).get
        }
      }
    },
    downloads: {
      save: async function (o) {
        var b = o.data instanceof Blob ? o.data : new Blob([o.data])
        var a = document.createElement('a')
        a.href = URL.createObjectURL(b); a.download = o.filename
        document.body.appendChild(a); a.click(); a.remove()
      }
    }
  }
  window.claude = { use: async function (n) { return caps[n] || null } }
})()`

const wrap = (page) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script>${HOST}</script>
</head>
<body>
${page}</body>
</html>
`

createServer((req, res) => {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname.replace(/^\/+/, '')
  try {
    if (path === '' || path === 'careeros.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
      res.end(wrap(readFileSync(pagePath, 'utf8')))
    } else if (path in TYPES) {
      res.writeHead(200, { 'content-type': TYPES[path], 'cache-control': 'no-store' })
      res.end(readFileSync(join(release, path)))
    } else {
      res.writeHead(404, { 'content-type': 'text/plain' })
      res.end('Not found')
    }
  } catch {
    res.writeHead(500, { 'content-type': 'text/plain' })
    res.end('Could not read the release files')
  }
}).listen(port, () => console.log(`CareerOS release preview: http://localhost:${port}`))
