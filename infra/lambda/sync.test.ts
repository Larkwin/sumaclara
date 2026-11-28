import type { APIGatewayProxyEventV2 } from 'aws-lambda'
import { describe, expect, it } from 'vitest'
import { makeHandler, type Store, type StoredSave } from './sync.ts'

function memoryStore(): Store & { rows: Map<string, StoredSave> } {
  const rows = new Map<string, StoredSave>()
  return {
    rows,
    async get(id) {
      return rows.get(id)
    },
    async put(save) {
      const existing = rows.get(save.id)
      if (existing && existing.deviceId !== save.deviceId) return 'conflict'
      rows.set(save.id, save)
      return 'ok'
    },
  }
}

const DEVICE = '0b8f6f2e-6f3c-4c8e-9c5e-2f1a7d3b9a10'
const OTHER = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d'
const ID = '5d2c1b0a-9f8e-4d7c-b6a5-443322110099'
const save = { id: ID, item: 'bateria-marca-aa', hash: '6cde69bc7c61', path: ['bateria', 'metales-catodo'], lens: 'journey', savedAt: '2026-11-29T15:00:00.000Z' }

const post = (body: unknown, raw = false): APIGatewayProxyEventV2 =>
  ({ routeKey: 'POST /api/saves', body: raw ? (body as string) : JSON.stringify(body), isBase64Encoded: false }) as APIGatewayProxyEventV2
const get = (id: string): APIGatewayProxyEventV2 =>
  ({ routeKey: 'GET /api/saves/{id}', pathParameters: { id }, isBase64Encoded: false }) as unknown as APIGatewayProxyEventV2

const clock = () => new Date('2026-11-29T15:00:05.000Z')
const ORIGINS = ['capacitor://localhost', 'https://localhost']
const from = (origin: string, event: APIGatewayProxyEventV2): APIGatewayProxyEventV2 => ({ ...event, headers: { origin } })
const preflight = (path: string, origin: string): APIGatewayProxyEventV2 =>
  ({ routeKey: `OPTIONS ${path}`, headers: { origin }, isBase64Encoded: false }) as unknown as APIGatewayProxyEventV2

describe('POST /api/saves', () => {
  it('stores a valid save with its device and when it arrived', async () => {
    const store = memoryStore()
    const res = await makeHandler(store, clock)(post({ deviceId: DEVICE, save }))
    expect(res.statusCode).toBe(201)
    expect(store.rows.get(ID)).toEqual({ ...save, deviceId: DEVICE, receivedAt: '2026-11-29T15:00:05.000Z' })
  })

  it('lets the same device save again, and refuses another device', async () => {
    const store = memoryStore()
    const handler = makeHandler(store, clock)
    await handler(post({ deviceId: DEVICE, save }))
    expect((await handler(post({ deviceId: DEVICE, save: { ...save, lens: 'took' } }))).statusCode).toBe(201)
    expect((await handler(post({ deviceId: OTHER, save }))).statusCode).toBe(409)
    expect(store.rows.get(ID)?.lens).toBe('took')
  })

  it.each([
    ['not JSON', '{nope', 'body must be JSON'],
    ['a missing device', { save }, 'deviceId must be a UUID'],
    ['an extra field', { deviceId: DEVICE, save, admin: true }, 'unexpected field: admin'],
    ['an extra save field', { deviceId: DEVICE, save: { ...save, note: 'x' } }, 'unexpected field: save.note'],
    ['a bad hash', { deviceId: DEVICE, save: { ...save, hash: 'zz' } }, 'save.hash must be 12 hex characters'],
    ['an empty path', { deviceId: DEVICE, save: { ...save, path: [] } }, 'save.path must be 1 to 32 valid ids'],
    ['a path with a slash', { deviceId: DEVICE, save: { ...save, path: ['../x'] } }, 'save.path must be 1 to 32 valid ids'],
    ['an unknown lens', { deviceId: DEVICE, save: { ...save, lens: 'map' } }, 'save.lens must be made, journey or took'],
    ['a bad date', { deviceId: DEVICE, save: { ...save, savedAt: 'yesterday' } }, 'save.savedAt must be an ISO date'],
  ])('refuses %s', async (_, body, error) => {
    const store = memoryStore()
    const res = await makeHandler(store, clock)(post(body, typeof body === 'string'))
    expect(res.statusCode).toBe(400)
    expect(JSON.parse(res.body!)).toEqual({ error })
    expect(store.rows.size).toBe(0)
  })

  it('refuses a body over 4 KB', async () => {
    const res = await makeHandler(memoryStore(), clock)(post('x'.repeat(5000), true))
    expect(res.statusCode).toBe(413)
  })
})

describe('GET /api/saves/{id}', () => {
  it('returns the public fields only, never the device', async () => {
    const store = memoryStore()
    const handler = makeHandler(store, clock)
    await handler(post({ deviceId: DEVICE, save }))
    const res = await handler(get(ID))
    expect(res.statusCode).toBe(200)
    expect(JSON.parse(res.body!)).toEqual(save)
    expect(res.body).not.toContain(DEVICE)
  })

  it('answers 404 for an unknown or malformed id', async () => {
    const handler = makeHandler(memoryStore(), clock)
    expect((await handler(get(OTHER))).statusCode).toBe(404)
    expect((await handler(get('not-a-uuid'))).statusCode).toBe(404)
  })
})

describe('when storage fails', () => {
  it('answers 500 without leaking the error', async () => {
    const broken: Store = {
      get: async () => {
        throw new Error('ProvisionedThroughputExceeded: table sdg-trace-saves')
      },
      put: async () => 'ok',
    }
    const res = await makeHandler(broken, clock)(get(ID))
    expect(res.statusCode).toBe(500)
    expect(res.body).not.toContain('sdg-trace')
  })
})

describe('CORS for the native apps', () => {
  it('answers a preflight from an allowed origin', async () => {
    const res = await makeHandler(memoryStore(), clock, ORIGINS)(preflight('/api/saves', 'capacitor://localhost'))
    expect(res.statusCode).toBe(204)
    expect(res.headers).toMatchObject({
      'access-control-allow-origin': 'capacitor://localhost',
      'access-control-allow-methods': 'GET, POST',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '3600',
      vary: 'origin',
    })
  })

  it('names the allowed origin on real responses too', async () => {
    const handler = makeHandler(memoryStore(), clock, ORIGINS)
    const posted = await handler(from('https://localhost', post({ deviceId: DEVICE, save })))
    expect(posted.statusCode).toBe(201)
    expect(posted.headers).toMatchObject({ 'access-control-allow-origin': 'https://localhost', vary: 'origin' })
    const got = await handler(from('capacitor://localhost', get(ID)))
    expect(got.statusCode).toBe(200)
    expect(got.headers).toMatchObject({ 'access-control-allow-origin': 'capacitor://localhost' })
  })

  it('gives other origins, and requests with none, no CORS headers', async () => {
    const handler = makeHandler(memoryStore(), clock, ORIGINS)
    const other = await handler(preflight('/api/saves/{id}', 'https://example.com'))
    expect(other.statusCode).toBe(204)
    expect(other.headers?.['access-control-allow-origin']).toBeUndefined()
    const same = await handler(post({ deviceId: DEVICE, save }))
    expect(same.headers?.['access-control-allow-origin']).toBeUndefined()
  })
})
