import Anthropic from '@anthropic-ai/sdk'
import type { APIGatewayProxyEventV2 } from 'aws-lambda'
import { describe, expect, it, vi } from 'vitest'
import { anthropicProvider, makeMatchHandler, MAX_IMAGE_BYTES, ProviderError, type Provider } from './match.ts'
import type { MatchCatalogue } from './match-core.ts'

const catalogue: MatchCatalogue = {
  products: [{ id: 'cerveza-marca3', class: 'beer bottle', description: 'BRAND3 beer.', mustRead: ['BRAND3'] }],
  categories: [{ item: 'bateria-aa-tipica', class: 'AA battery' }],
}
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100)])
const event = (body: unknown, origin?: string): APIGatewayProxyEventV2 =>
  ({ routeKey: 'POST /api/match', body: JSON.stringify(body), isBase64Encoded: false, headers: origin ? { origin } : {} }) as unknown as APIGatewayProxyEventV2
const answer = (o: object) => JSON.stringify({ object_type: 'beer bottle', product_id: null, confidence: 0.9, label_text: null, ...o })
const provider = (name: string, ask: Provider['ask']): Provider => ({ name, ask })
const handler = (providers: Provider[]) => makeMatchHandler({ catalogue: async () => catalogue, providers, origins: ['capacitor://localhost'], log: () => {} })
const body = (res: Awaited<ReturnType<ReturnType<typeof handler>>>) => JSON.parse(res.body as string)

describe('/api/match', () => {
  it('answers with the match, the category for what it saw, and which model answered', async () => {
    const res = await handler([provider('haiku', async () => answer({ product_id: 'cerveza-marca3', label_text: 'BRAND3 lager' }))])(event({ image: jpeg.toString('base64') }))
    expect(res.statusCode).toBe(200)
    expect(body(res)).toMatchObject({ productId: 'cerveza-marca3', objectType: 'beer bottle', model: 'haiku', categoryId: null })
  })

  it('offers the category trace when it saw an AA battery of a brand we have no record for', async () => {
    const res = await handler([provider('haiku', async () => answer({ object_type: 'AA battery', product_id: 'cerveza-marca3', label_text: 'DURACELL' }))])(event({ image: jpeg.toString('base64') }))
    expect(body(res)).toMatchObject({ productId: null, categoryId: 'bateria-aa-tipica', labelText: 'DURACELL' })
  })

  it('falls back to the next model when the first fails, but not on a bad request', async () => {
    const fails = (fallback: boolean) => provider('first', async () => { throw new ProviderError('nope', fallback) })
    const second = provider('second', async () => answer({}))
    expect(body(await handler([fails(true), second])(event({ image: jpeg.toString('base64') }))).model).toBe('second')
    expect((await handler([fails(false), second])(event({ image: jpeg.toString('base64') }))).statusCode).toBe(502)
  })

  it('refuses anything but a JPEG, and anything too big, before asking a model', async () => {
    const ask = vi.fn(async () => answer({}))
    const h = handler([provider('m', ask)])
    expect((await h(event({ image: Buffer.from('GIF89a...').toString('base64') }))).statusCode).toBe(400)
    const big = Buffer.concat([jpeg, Buffer.alloc(MAX_IMAGE_BYTES)])
    expect((await h(event({ image: big.toString('base64') }))).statusCode).toBe(400)
    expect((await h(event({ picture: 'x' }))).statusCode).toBe(400)
    expect(ask).not.toHaveBeenCalled()
  })

  it('answers CORS for the native app on OPTIONS and on the answer', async () => {
    const h = handler([provider('m', async () => answer({}))])
    const pre = await h({ routeKey: 'OPTIONS /api/match', headers: { origin: 'capacitor://localhost' } } as unknown as APIGatewayProxyEventV2)
    expect(pre.statusCode).toBe(204)
    expect(pre.headers?.['access-control-allow-origin']).toBe('capacitor://localhost')
    expect((await h(event({ image: jpeg.toString('base64') }, 'capacitor://localhost'))).headers?.['access-control-allow-origin']).toBe('capacitor://localhost')
  })
})

describe('the Anthropic key', () => {
  const apiError = (status: number) =>
    status === 401 ? new Anthropic.AuthenticationError(401, undefined, 'bad key', new Headers()) : new Anthropic.RateLimitError(429, undefined, 'slow down', new Headers())

  it('skips to the next model when no real key is stored', async () => {
    const p = anthropicProvider('claude-haiku-5-5', { get: async () => null, drop: () => {} })
    await expect(p.ask(jpeg, 's', 'p')).rejects.toMatchObject({ fallback: true })
  })

  it('reads the key again once after a 401, so a replaced key works without a redeploy', async () => {
    const keys = ['sk-ant-old', 'sk-ant-new']
    const drop = vi.fn(() => void keys.shift())
    const used: string[] = []
    const client = (apiKey: string) => {
      used.push(apiKey)
      return { messages: { create: async () => { throw apiError(401) } } } as unknown as Pick<Anthropic, 'messages'>
    }
    const p = anthropicProvider('claude-haiku-5-5', { get: async () => keys[0] ?? null, drop }, client)
    await expect(p.ask(jpeg, 's', 'p')).rejects.toMatchObject({ fallback: true })
    expect(drop).toHaveBeenCalledTimes(1)
    expect(used).toEqual(['sk-ant-old', 'sk-ant-new'])
  })

  it('falls back on rate limits, but surfaces a bad request', async () => {
    const withError = (err: Error) =>
      anthropicProvider('claude-haiku-5-5', { get: async () => 'sk-ant-key', drop: () => {} }, () => ({ messages: { create: async () => { throw err } } }) as unknown as Pick<Anthropic, 'messages'>)
    await expect(withError(apiError(429)).ask(jpeg, 's', 'p')).rejects.toMatchObject({ fallback: true })
    const bad = new Anthropic.BadRequestError(400, undefined, 'invalid', new Headers())
    await expect(withError(bad).ask(jpeg, 's', 'p')).rejects.toMatchObject({ fallback: false })
  })
})
