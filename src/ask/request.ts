// Asking for a trace we don't have: the name of the thing goes to the server,
// which counts it. Nothing else is sent: no photo, no device ID.
//
//   POST {base}/requests  { text, via: "search" | "photo" }  → 202
//
// The same rule decides what may be sent here and what is kept there
// (infra/lambda/request-core.ts), so the app only offers what the server keeps.
import { checkRequest } from '../../infra/lambda/request-core.ts'
import type { PhotoMatch } from './photo.ts'

export type Via = 'search' | 'photo'

const TIMEOUT_MS = 8000

/**
 * The name to ask for, or null when there is nothing that may be sent: what
 * was typed, or for a photo, what it shows and what its label says.
 */
export function requestText(query: string, photo?: PhotoMatch): string | null {
  const shows = photo && photo.objectType !== 'nothing clear' ? photo.objectType : null
  const candidates = photo ? [shows && photo.labelText ? `${shows} · ${photo.labelText}` : null, photo.labelText, shows] : [query]
  for (const c of candidates) {
    if (!c) continue
    const checked = checkRequest(c)
    if ('text' in checked) return checked.text
  }
  return null
}

export async function sendRequest(base: string, text: string, via: Via, fetchImpl: typeof fetch = (...a) => fetch(...a)): Promise<void> {
  const res = await fetchImpl(`${base.replace(/\/+$/, '')}/requests`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, via }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`server answered ${res.status}`)
}

// Names asked for while the app is open, so Back and forth doesn't count one
// twice. In memory only: nothing is stored on the phone.
const asked = new Set<string>()
export const alreadyAsked = (text: string) => asked.has(text.toLocaleLowerCase('es'))
export const markAsked = (text: string) => void asked.add(text.toLocaleLowerCase('es'))
