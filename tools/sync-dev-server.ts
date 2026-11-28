// A stand-in for the sync server, for local runs and end-to-end tests. Keeps
// saves in memory and implements the two calls in src/saves/sync.ts.
//
//   npm run sync:dev                       listens on 4175
//   POST /__down  { "down": true }         make sends fail, to show Retry
//   GET  /__saves                          everything received, for tests
//
// Run the app against it with VITE_SYNC_URL=http://127.0.0.1:4175.
import { createServer } from 'node:http'

const port = Number(process.argv[process.argv.indexOf('--port') + 1]) || 4175
const saves = new Map<string, unknown>()
let down = false

function send(res: import('node:http').ServerResponse, status: number, body?: unknown) {
  res.writeHead(status, {
    'content-type': 'application/json',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
  })
  res.end(body === undefined ? '' : JSON.stringify(body))
}

async function readJson(req: import('node:http').IncomingMessage): Promise<unknown> {
  let text = ''
  for await (const chunk of req) text += chunk
  return text ? JSON.parse(text) : {}
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${port}`)
  try {
    if (req.method === 'OPTIONS') return send(res, 204)
    if (req.method === 'POST' && url.pathname === '/__down') {
      down = Boolean(((await readJson(req)) as { down?: boolean }).down)
      return send(res, 200, { down })
    }
    if (req.method === 'POST' && url.pathname === '/saves') {
      if (down) return send(res, 503, { error: 'down for a test' })
      const body = (await readJson(req)) as { deviceId?: string; save?: { id?: string } }
      if (!body.deviceId || !body.save?.id) return send(res, 400, { error: 'deviceId and save.id are required' })
      saves.set(body.save.id, body.save)
      return send(res, 201, { ok: true })
    }
    if (req.method === 'GET' && url.pathname === '/__saves') return send(res, 200, [...saves.values()])
    const match = url.pathname.match(/^\/saves\/([\w-]+)$/)
    if (req.method === 'GET' && match) {
      const save = saves.get(match[1])
      return save ? send(res, 200, save) : send(res, 404, { error: 'not found' })
    }
    send(res, 404, { error: 'not found' })
  } catch (e) {
    send(res, 500, { error: (e as Error).message })
  }
}).listen(port, '127.0.0.1', () => console.log(`sync dev server on http://127.0.0.1:${port}`))
