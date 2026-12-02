import http from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const allowed = new Set(['ui', 'assets', 'engine', 'pet'])
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
  '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
  '.gif': 'image/gif', '.ico': 'image/x-icon'
}

const port = Number(process.env.PORT ?? 4173)
const server = http.createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }
  try {
    const url = new URL(request.url, 'http://localhost')
    if (url.pathname === '/') {
      response.writeHead(302, { Location: '/ui/index.html' }).end()
      return
    }
    const segments = decodeURIComponent(url.pathname).slice(1).split('/')
    if (!allowed.has(segments[0]) || segments.some(part => !/^[\w.-]+$/.test(part) || part.startsWith('.'))) {
      response.writeHead(404).end()
      return
    }
    const filename = path.join(root, ...segments)
    const entry = await stat(filename)
    if (!entry.isFile()) throw new Error('File required')
    response.writeHead(200, {
      'Content-Type': mime[path.extname(filename)] || 'application/octet-stream',
      'Content-Length': entry.size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff'
    })
    if (request.method === 'HEAD') response.end()
    else createReadStream(filename).on('error', () => response.destroy()).pipe(response)
  } catch {
    response.writeHead(404).end()
  }
})
server.on('error', error => {
  console.error(`Could not start the studio on port ${port}. ${error.message}`)
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () => {
  console.log(`Open http://127.0.0.1:${server.address().port}/ in your browser. Press Ctrl+C to close.`)
})
