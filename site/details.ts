// The details page's script. The page reads in full without it (English is
// filled in at build time); this adds the language switch and the parts that
// come from the trace data: the battery's figures and stops, and the count of
// every fact in the catalogue by grade. Sections rise into place as they are
// first seen.
import type { Bundle } from '../src/bundle/types.ts'
import type { Locale } from '../src/i18n/index.ts'
import { animating, startPage } from './base.ts'
import { drawCounts, drawRouteDetails, esc, FEATURED, loadBundle, loadCatalogue } from './journey.ts'
import { STRINGS } from './lang.ts'
import { watch } from './motion.ts'

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!

let records: Bundle[] | 'failed' | undefined

function render(locale: Locale) {
  if (!records) return
  const status = $('#route-status')
  if (records === 'failed') {
    status.textContent = STRINGS[locale]['journey.error']
    return
  }
  const battery = records.find((b) => b.item === FEATURED.item)
  try {
    if (!battery) throw new Error('featured item missing')
    drawRouteDetails(battery, locale, { figures: $('#route-figures'), roundTrip: $('#route-roundtrip'), stops: $('#route-stops') })
    status.hidden = true
  } catch {
    status.innerHTML = esc(STRINGS[locale]['journey.error'])
  }
  drawCounts(records, locale, { text: $('#count-text'), bars: $('#count-bars') })
}

async function load(locale: () => Locale) {
  try {
    records = await Promise.all((await loadCatalogue()).map(loadBundle))
  } catch {
    records = 'failed'
  }
  render(locale())
}

/** Items that rise into place, in order, as their section comes into view. */
const REVEAL = '.stat, .steps > li, .lens, .grade-list > div, .principles > li, .record, .plans > li'

const locale = startPage(render)
if (animating()) {
  for (const section of document.querySelectorAll('main section')) {
    section.querySelectorAll<HTMLElement>(REVEAL).forEach((el, k) => {
      el.classList.add('rv')
      el.style.setProperty('--k', String(k))
    })
  }
}
watch(document.querySelectorAll('main section'))
void load(locale)
