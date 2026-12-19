import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'

const root = resolve('dist')
const prefix = '/hanoi-2027/'
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }
createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost')
  const file = resolve(root, pathname.slice(prefix.length) || 'index.html')
  if (!pathname.startsWith(prefix) || !file.startsWith(root + sep)) {
    response.writeHead(404).end()
    return
  }
  try {
    const content = await readFile(file)
    response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }).end(content)
  } catch {
    response.writeHead(404).end()
  }
}).listen(4178, '127.0.0.1')
