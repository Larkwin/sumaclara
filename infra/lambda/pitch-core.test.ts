import { describe, expect, it } from 'vitest'
import { checkSlide, decodeNotes, encodeNotes, MAX_SLIDES } from './pitch-core.ts'

describe('pitch remote core', () => {
  it('accepts a slide number from 0 to the last slide, and nothing else', () => {
    expect(checkSlide(0)).toBe(0)
    expect(checkSlide(11)).toBe(11)
    expect(checkSlide(MAX_SLIDES - 1)).toBe(MAX_SLIDES - 1)
    for (const bad of [-1, 1.5, '3', MAX_SLIDES, null, undefined, Number.NaN]) expect(checkSlide(bad)).toBeNull()
  })

  it('carries notes through a link and back, accents, quotes and bold intact', async () => {
    const notes = [['Hi, I’m Ian. This is **Sumaclara**.', 'Café, Tarrazú, ñandú'], [], ['115 billion tonnes & “more”']]
    const encoded = await encodeNotes(notes)
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(await decodeNotes(encoded)).toEqual(notes)
  })

  it('refuses anything that is not notes', async () => {
    await expect(decodeNotes('nonsense')).rejects.toThrow()
    await expect(decodeNotes(await encodeNotes([['ok']]).then((s) => s.slice(0, 5)))).rejects.toThrow()
    const notArrays = Buffer.from(JSON.stringify({ a: 1 })).toString('base64url')
    await expect(decodeNotes(notArrays)).rejects.toThrow()
  })
})
