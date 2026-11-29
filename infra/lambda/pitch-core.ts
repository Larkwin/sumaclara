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

async function pipe(bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer())
}
