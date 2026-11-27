// Serves the built release (release/careeros.html, app.js, app.css) at http://localhost:5199,
// wrapping the page in a document skeleton the way the Claude artifact host does.
// Outside Claude the app uses its local stand-in runtime, so no account is needed.
// Usage: npm run preview:release   (after npm run build:artifact; RELEASE_DIR=<dir> serves another build)
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const release = process.env.RELEASE_DIR ?? join(dirname(fileURLToPath(import.meta.url)), '../../release')
const port = Number(process.env.PORT ?? 5199)
const TYPES = { 'app.js': 'text/javascript; charset=utf-8', 'app.css': 'text/css; charset=utf-8' }

if (!existsSync(join(release, 'careeros.html'))) {
  console.error('release/careeros.html is missing. Run npm run build:artifact first.')
  process.exit(1)
}

const wrap = (page) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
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
      res.end(wrap(readFileSync(join(release, 'careeros.html'), 'utf8')))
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
