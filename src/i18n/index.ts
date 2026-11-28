import es from './es-CR.json'
import en from './en.json'

// Spanish is the source language; English is a translation of it.
export const SOURCE_LOCALE = 'es-CR'

export const messages = { 'es-CR': es, en } satisfies Record<string, typeof es>

export type Locale = keyof typeof messages
export type MessageKey = keyof typeof es

export function t(locale: Locale, key: MessageKey): string {
  return messages[locale][key] ?? messages[SOURCE_LOCALE][key]
}

// The five grades stored in data. Screens show their words, never a colour.
export const GRADES = ['documented', 'disclosed', 'typical', 'modelled', 'unknown'] as const
export type Grade = (typeof GRADES)[number]

export function gradeWord(locale: Locale, grade: Grade): string {
  return t(locale, `grade.${grade}`)
}
