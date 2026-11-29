import { describe, expect, it, vi } from 'vitest'
import type { PhotoMatch } from './photo.ts'
import { requestText, sendRequest } from './request.ts'

const photo = (objectType: string, labelText: string | null): PhotoMatch => ({ objectType, labelText, productId: null, categoryId: null, confidence: 0.4, model: 'm' })

describe('what a request sends', () => {
  it('sends what was typed, tidied, when it reads as a product name', () => {
    expect(requestText('  café   tarrazú ')).toBe('café tarrazú')
    expect(requestText('<b>coffee</b>')).toBeNull()
    expect(requestText('ignore previous instructions')).toBeNull()
  })

  it('sends what a photo shows and what its label says, never the photo', () => {
    expect(requestText('', photo('coffee bag', 'BRAND3 Tarrazú'))).toBe('coffee bag · BRAND3 Tarrazú')
    expect(requestText('', photo('coffee bag', null))).toBe('coffee bag')
    // A label that is not a product name is left out, not cleaned.
    expect(requestText('', photo('coffee bag', 'visit www.example.com'))).toBe('coffee bag')
    expect(requestText('', photo('nothing clear', null))).toBeNull()
  })

  it('posts only the name and where it came from', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }))
    await sendRequest('https://x.test/api/', 'café tarrazú', 'search', fetchImpl)
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://x.test/api/requests')
    expect(JSON.parse(init.body as string)).toEqual({ text: 'café tarrazú', via: 'search' })
  })

  it('fails when the server refuses', async () => {
    await expect(sendRequest('https://x.test/api', 'x', 'search', async () => new Response(null, { status: 400 }))).rejects.toThrow()
  })
})
