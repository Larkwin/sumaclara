// What may be kept when someone asks for a trace we don't have: a short
// product name, and nothing else. Anyone can send anything, so the text is
// refused, never "cleaned", unless it reads like the name of a thing you can
// buy: no markup or code characters, no links, email addresses or phone
// numbers, nothing phrased as instructions to a model. The app runs this for
// a quick answer; the server runs it again, and only the server's counts.
//
// The text is only ever stored as a plain value and counted. No model reads
// it, no code runs it, it is never put into HTML, and exports escape it.

export const MAX_CHARS = 60
export const MAX_WORDS = 10

export type Refusal = 'empty' | 'tooLong' | 'notAName'

/** Letters of any language, accents, digits, spaces, and the punctuation product names use. */
const ALLOWED = /^[\p{L}\p{M}\p{N} .,'’\-–&/()%·]+$/u
const LINK = /:\/\/|www\.|\.[a-z]{2,}\/|\.(com|net|org|io|ai|co|cr|app|dev)\b/i
const PHONE_OR_ID = /\d[\d\s\-.]{6,}\d/
const INSTRUCTION = /\b(ignore|disregard|forget|instructions?|system|prompt|assistant|you are|act as|jailbreak|ignora|instrucciones|eres)\b/i

/** The product name to keep, or why it can't be kept. */
export function checkRequest(input: unknown): { text: string } | { refused: Refusal } {
  if (typeof input !== 'string') return { refused: 'empty' }
  if (input.length > 200) return { refused: 'tooLong' }
  // One form for look-alike characters; whitespace of any kind becomes one space.
  const text = input.normalize('NFKC').replace(/\s+/gu, ' ').trim()
  if (text.length < 2 || !/\p{L}/u.test(text)) return { refused: 'empty' }
  if (text.length > MAX_CHARS || text.split(' ').length > MAX_WORDS) return { refused: 'tooLong' }
  if (!ALLOWED.test(text) || LINK.test(text) || PHONE_OR_ID.test(text) || INSTRUCTION.test(text)) return { refused: 'notAName' }
  return { text }
}

/** The key two requests for the same thing share: case and spacing aside. */
export function requestKey(text: string): string {
  return text.toLocaleLowerCase('es').replace(/\s*·\s*/g, ' · ')
}

/** A cell that a spreadsheet won't read as a formula. */
export function safeCell(text: string): string {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
}
