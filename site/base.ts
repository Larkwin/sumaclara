// What every page of the site shares: the bundled fonts (nothing comes from
// the network), the stylesheet, the language switch and the nav's menu.
//
// Each page's <head> sets html.motion before the first paint when the visitor
// hasn't asked for reduced motion; startPage marks the page ready, so that
// guard leaves the animations on.
import '@fontsource/fraunces/latin-400.css'
import '@fontsource/fraunces/latin-400-italic.css'
import '@fontsource/source-serif-4/latin-400.css'
import '@fontsource/source-serif-4/latin-400-italic.css'
import '@fontsource/source-serif-4/latin-600.css'
import './site.css'
import type { Locale } from '../src/i18n/index.ts'
import { startLanguage } from './lang.ts'

/** Whether this page animates (set in each page's <head>). */
export const animating = () => document.documentElement.classList.contains('motion')

/**
 * The menu is a <details> element, so it opens and closes without a script.
 * This adds what a script can: Escape closes it, and so does a tap outside it
 * or on one of its links.
 */
function wireMenu() {
  const menu = document.querySelector<HTMLDetailsElement>('.menu')
  if (!menu) return
  const summary = menu.querySelector('summary')
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menu.open) return
    menu.open = false
    summary?.focus()
  })
  document.addEventListener('click', (e) => {
    if (menu.open && !menu.contains(e.target as Node)) menu.open = false
  })
  menu.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a')) menu.open = false
  })
}

/** Starts the language switch and the menu. Returns a getter for the current language. */
export function startPage(onChange?: (locale: Locale) => void): () => Locale {
  const locale = startLanguage(onChange)
  wireMenu()
  document.documentElement.classList.add('ready')
  return locale
}
