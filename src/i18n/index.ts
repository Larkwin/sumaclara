import es from './es-CR.json'
import en from './en.json'

// Spanish is the source language; English is a translation of it.
export const SOURCE_LOCALE = 'es-CR'

export const messages = { 'es-CR': es, en } satisfies Record<string, typeof es>

export type Locale = keyof typeof messages

// The app opens in English: this weekend's audience reads English (decided 28 Nov 2026).
// Spanish is one tap away, and stays the language data is written in.
export const DEFAULT_LOCALE: Locale = 'en'
export type MessageKey = keyof typeof es

export function t(locale: Locale, key: MessageKey): string {
  return messages[locale][key] ?? messages[SOURCE_LOCALE][key]
}

/** t() with {placeholders} filled in. */
export function tf(locale: Locale, key: MessageKey, vars: Record<string, string | number>): string {
  return t(locale, key).replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`))
}

/** Data text is stored as es and en; screens use es-CR and en. */
export function dataLocale(locale: Locale): 'es' | 'en' {
  return locale === 'en' ? 'en' : 'es'
}

import { GRADES, type Grade } from '../bundle/grades.ts'

export { GRADES, type Grade }

// Screens show a grade's word, never a colour.
export function gradeWord(locale: Locale, grade: Grade): string {
  return t(locale, `grade.${grade}`)
}
