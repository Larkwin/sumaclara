import { describe, expect, it } from 'vitest'
import { checkSlide, deckTitles, decodeNotes, encodeNotes, linkNotes, MAX_SLIDES, presenterLink, screenLink } from './pitch-core.ts'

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

  it('reads the deck’s slide titles from its page', () => {
    expect(deckTitles("const S=[\n {t:'Title',sec:15,cap:'x'},\n {t:'Local isn’t local',sec:20}]")).toEqual(['Title', 'Local isn’t local'])
  })

  it('turns the private notes into the link’s: <b> as **bold**, other tags dropped', () => {
    const notes = linkNotes([{ t: 'A', notes: ['Hi <b>you</b>, <i>really</i>'] }, { t: 'B', notes: [] }], ['A', 'B'])
    expect(notes).toEqual([['Hi **you**, really'], []])
  })

  it('refuses notes written for another version of the deck', () => {
    expect(() => linkNotes([{ t: 'A', notes: [] }], ['A', 'B'])).toThrow(/1 slides of notes, but the deck has 2/)
    expect(() => linkNotes([{ t: 'A', notes: [] }, { t: 'C', notes: [] }], ['A', 'B'])).toThrow(/slide 2.*"C".*"B"/)
  })

  it('makes links with a query, so a browser’s old copy of /pitch is never reused', () => {
    expect(presenterLink('https://sumaclara.org', 'K3y', 'abc')).toBe('https://sumaclara.org/pitch?remote#remote=K3y&n=abc')
    expect(screenLink('https://sumaclara.org')).toBe('https://sumaclara.org/pitch?screen#present')
  })
})
