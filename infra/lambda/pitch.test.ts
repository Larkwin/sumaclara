import type { APIGatewayProxyEventV2 } from 'aws-lambda'
import { describe, expect, it, vi } from 'vitest'
import { makePitchHandler, sameKey, type PitchState, type PitchStore } from './pitch.ts'

const KEY = 'k3yK3yK3yK3yK3yK3yK3yK3yK3yK3yK3'
const NOW = 1_795_000_000_000
const get = () => ({ routeKey: 'GET /api/pitch', headers: {} }) as unknown as APIGatewayProxyEventV2
const post = (body: unknown, raw?: string) =>
  ({ routeKey: 'POST /api/pitch', body: raw ?? JSON.stringify(body), isBase64Encoded: false, headers: {} }) as unknown as APIGatewayProxyEventV2
const body = (res: { body?: string }) => JSON.parse(res.body ?? '{}')

function setup(start: PitchState | null = null) {
  let state = start
  const store: PitchStore = { get: async () => state, set: vi.fn(async (s: PitchState) => void (state = s)) }
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  return { store, log, handler: makePitchHandler(store, async () => KEY, () => NOW) }
}

describe('/api/pitch', () => {
  it('says slide 0, never set, before the presenter starts', async () => {
    const res = await setup().handler(get())
    expect(res.statusCode).toBe(200)
    expect(res.headers?.['cache-control']).toBe('no-store')
    expect(body(res)).toEqual({ slide: 0, at: 0, age: null })
  })

  it('tells anyone the current slide and how long ago it was set', async () => {
    const res = await setup({ slide: 4, at: NOW - 2500 }).handler(get())
    expect(body(res)).toEqual({ slide: 4, at: NOW - 2500, age: 2500 })
  })

  it('moves to the slide the presenter sends, with the key', async () => {
    const { store, handler } = setup()
    const res = await handler(post({ slide: 3, key: KEY }))
    expect(res.statusCode).toBe(200)
    expect(body(res)).toEqual({ slide: 3, at: NOW, age: 0 })
    expect(store.set).toHaveBeenCalledWith({ slide: 3, at: NOW })
    expect(body(await handler(get()))).toEqual({ slide: 3, at: NOW, age: 0 })
  })

  it('refuses a wrong or missing key, and moves nothing', async () => {
    const { store, handler } = setup()
    for (const b of [{ slide: 3, key: 'guess' }, { slide: 3 }]) {
      const res = await handler(post(b))
      expect(res.statusCode).toBe(401)
      expect(body(res)).toEqual({ refused: 'key' })
    }
    expect(store.set).not.toHaveBeenCalled()
  })

  it('refuses a slide out of range, a body that is not JSON, or one too big', async () => {
    const { store, handler } = setup()
    expect(body(await handler(post({ slide: 99, key: KEY })))).toEqual({ refused: 'slide' })
    expect((await handler(post({ slide: '2', key: KEY }))).statusCode).toBe(400)
    expect(body(await handler(post(null, 'not json')))).toEqual({ refused: 'bad' })
    expect(body(await handler(post(null, JSON.stringify({ slide: 1, key: KEY, pad: 'x'.repeat(600) }))))).toEqual({ refused: 'bad' })
    expect(store.set).not.toHaveBeenCalled()
  })

  it('never logs the key', async () => {
    const { log, handler } = setup()
    await handler(post({ slide: 1, key: KEY }))
    await handler(post({ slide: 1, key: 'wrong-key' }))
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/k3yK3y|wrong-key/)
  })
})

describe('sameKey', () => {
  it('matches the key exactly, and never an empty secret', () => {
    expect(sameKey(KEY, KEY)).toBe(true)
    expect(sameKey(KEY.slice(0, -1) + 'x', KEY)).toBe(false)
    expect(sameKey('short', KEY)).toBe(false)
    expect(sameKey(12345, '12345')).toBe(false)
    expect(sameKey('', '')).toBe(false)
  })
})
