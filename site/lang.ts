// The site's language, shared by its pages. English is filled in at build time
// (tools/site-html.ts); this switches every data-t element and data-t-*
// attribute from the same files. The choice is kept in the browser only when
// the visitor taps the button, under one key the privacy page names.
// ?lang=es or ?lang=en in the address picks one for a shared link.
import type { Locale } from '../src/i18n/index.ts'
import en from './i18n/en.json'
import es from './i18n/es-CR.json'

export type Strings = Record<string, string>
export const STRINGS: Record<Locale, Strings> = { 'es-CR': es, en }

/** The one thing the site stores in a browser. The privacy page lists it by this name. */
export const STORE_KEY = 'sumaclara-language'
const ATTRIBUTES = ['aria-label', 'content', 'href'] as const

export function initialLocale(): Locale {
  const asked = new URLSearchParams(location.search).get('lang')
  if (asked === 'es') return 'es-CR'
  if (asked === 'en') return 'en'
  try {
    const saved = localStorage.getItem(STORE_KEY)
    if (saved === 'es-CR' || saved === 'en') return saved
  } catch {
    // Storage can be blocked; English is the default.
  }
  return 'en'
}

export function applyStrings(locale: Locale) {
  const strings = STRINGS[locale]
  for (const el of document.querySelectorAll<HTMLElement | SVGElement>('[data-t]')) {
    const text = strings[el.getAttribute('data-t')!]
    if (text !== undefined) el.innerHTML = text
  }
  for (const attr of ATTRIBUTES) {
    for (const el of document.querySelectorAll(`[data-t-${attr}]`)) {
      const text = strings[el.getAttribute(`data-t-${attr}`)!]
      if (text !== undefined) el.setAttribute(attr, text)
    }
  }
  document.documentElement.lang = locale === 'en' ? 'en' : 'es'
  // Each page names its own title key on <title data-t="…">.
  const title = document.querySelector('title')?.getAttribute('data-t')
  if (title && strings[title]) document.title = strings[title]
  // The button names the other language, in that language.
  document.querySelector('#lang')?.setAttribute('lang', locale === 'en' ? 'es' : 'en')
}

/**
 * Applies the starting language and wires the #lang button. Calls onChange
 * after every switch. Returns a getter for the current language.
 */
export function startLanguage(onChange?: (locale: Locale) => void): () => Locale {
  let locale = initialLocale()
  if (locale !== 'en') applyStrings(locale)
  document.querySelector('#lang')?.addEventListener('click', () => {
    locale = locale === 'en' ? 'es-CR' : 'en'
    try {
      localStorage.setItem(STORE_KEY, locale)
    } catch {
      // Not remembered; the switch still works for this visit.
    }
    applyStrings(locale)
    onChange?.(locale)
  })
  return () => locale
}
