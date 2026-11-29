// The pitch remote's shared rules, used by the function (lambda/pitch.ts), the
// deck (site/pitch-remote.ts) and the link script (scripts/pitch-link.ts).
// Temporary: it goes after the hackathon, with the rest of the remote.
//
// The speaker notes travel in the presenter's link, after the #, which browsers
// never send to a server: deflated JSON, base64url-encoded. It runs in browsers
// too, so nothing here may need Node.

/** More slides than the deck will ever have; anything past it is refused. */
export const MAX_SLIDES = 50

/** A slide number the deck could show, or null. */
export function checkSlide(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < MAX_SLIDES ? v : null
}

/** Each slide's notes, as text with **bold**, packed for a link's fragment. */
export async function encodeNotes(notes: string[][]): Promise<string> {
  const packed = await pipe(new TextEncoder().encode(JSON.stringify(notes)), new CompressionStream('deflate-raw'))
  return btoa(String.fromCharCode(...packed)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** The notes from a link; throws on anything else. */
export async function decodeNotes(s: string): Promise<string[][]> {
  const bytes = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
  const notes: unknown = JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw'))))
  if (!Array.isArray(notes) || !notes.every((n) => Array.isArray(n) && n.every((x) => typeof x === 'string'))) throw new Error('not notes')
  return notes as string[][]
}

/** The slide titles in the deck's page (site/pitch.html), in order. */
export function deckTitles(html: string): string[] {
  return [...html.matchAll(/\{t:'([^']*)'/g)].map((m) => m[1])
}

/**
 * The private copy's notes ({ t, notes }[], notes in HTML with <b>) as the
 * link carries them: text with **bold**. Refuses notes written for another
 * version of the deck, by count and by each slide's title.
 */
export function linkNotes(entries: { t: string; notes: string[] }[], titles: string[]): string[][] {
  if (entries.length !== titles.length) throw new Error(`${entries.length} slides of notes, but the deck has ${titles.length}`)
  entries.forEach((e, i) => {
    if (e.t !== titles[i]) throw new Error(`slide ${i + 1} is "${e.t}" in the notes but "${titles[i]}" in the deck`)
  })
  return entries.map((e) => e.notes.map((n) => n.replace(/<b>(.*?)<\/b>/g, '**$1**').replace(/<[^>]*>/g, '')))
}

/**
 * The presenter's phone link, and the big screen's. The query makes each a
 * different address from /pitch, so a browser never reuses an old copy of the
 * page (it was once cached for a year); CloudFront ignores it.
 */
export const presenterLink = (site: string, key: string, notes: string) => `${site}/pitch?remote#remote=${encodeURIComponent(key)}&n=${notes}`
export const screenLink = (site: string) => `${site}/pitch?screen#present`

async function pipe(bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer())
}
