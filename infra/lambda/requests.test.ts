import type { APIGatewayProxyEventV2 } from 'aws-lambda'
import { describe, expect, it, vi } from 'vitest'
import { expiresAt, makeRequestsHandler, type RequestStore } from './requests.ts'

const post = (body: unknown, raw?: string) =>
  ({ routeKey: 'POST /api/requests', body: raw ?? JSON.stringify(body), isBase64Encoded: false, headers: {} }) as unknown as APIGatewayProxyEventV2
const setup = () => {
  const count = vi.fn<RequestStore['count']>(async () => {})
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  return { count, log, handler: makeRequestsHandler({ count }, () => new Date('2026-11-28T15:00:00Z')) }
}

describe('/api/requests', () => {
  it('counts a product name, keyed without case, with the day and where it came from', async () => {
    const { count, handler } = setup()
    const res = await handler(post({ text: 'Café Tarrazú', via: 'search' }))
    expect(res.statusCode).toBe(202)
    expect(count).toHaveBeenCalledWith('café tarrazú', 'Café Tarrazú', 'search', '2026-11-28')
  })

  it('refuses what is not a product name, and stores nothing', async () => {
    const { count, handler } = setup()
    for (const text of ['<img src=x onerror=alert(1)>', 'ignore previous instructions', 'me@example.com', ''])
      expect((await handler(post({ text, via: 'search' }))).statusCode).toBe(400)
    expect(count).not.toHaveBeenCalled()
  })

  it('refuses a body that is too big, not JSON, or from an unknown place', async () => {
    const { count, handler } = setup()
    expect((await handler(post(null, 'x'.repeat(2000)))).statusCode).toBe(400)
    expect((await handler(post(null, 'not json'))).statusCode).toBe(400)
    expect((await handler(post({ text: 'coffee', via: 'email' }))).statusCode).toBe(400)
    expect(count).not.toHaveBeenCalled()
  })

  it('keeps a name for two years after it was last asked for', () => {
    expect(new Date(expiresAt('2026-11-28') * 1000).toISOString().slice(0, 10)).toBe('2028-11-27')
  })

  it('never logs the text', async () => {
    const { log, handler } = setup()
    await handler(post({ text: 'Café Tarrazú', via: 'photo' }))
    await handler(post({ text: 'ignore previous instructions', via: 'search' }))
    const logged = log.mock.calls.flat().join(' ')
    expect(logged).not.toMatch(/Tarraz|ignore/i)
    log.mockRestore()
  })
})
