// The home page's script. The page reads in full without it (English is
// filled in at build time); this adds:
//
// 1. Language: Español / English, from site/i18n, remembered in this browser.
// 2. The hero: each part's name on the coffee drawing opens what is known about it.
// 3. The battery's route: drawn from its compiled bundle on the base map it was
//    projected onto, leg by leg, with its distance and borders as counters.
// 4. The scenes playing once as they come into view, numbers counting up.
import type { Bundle } from '../src/bundle/types.ts'
import type { Locale } from '../src/i18n/index.ts'
import type { BaseMap } from '../src/maps/types.ts'
import { startPage } from './base.ts'
import { drawMap, esc, loadCatalogue, loadFeatured, routeFailed, routeTallies, type Tally } from './journey.ts'
import { countUp, stopCounts, watch } from './motion.ts'

const $ = <T extends Element>(sel: string) => document.querySelector<T>(sel)!

// ---- The hero's drawing -----------------------------------------------------

function wireDemo() {
  const demo = $<HTMLElement>('#demo')
  const pills = [...demo.querySelectorAll<HTMLButtonElement>('.pill')]
  const items = [...demo.querySelectorAll<HTMLElement>('.peek-item')]
  let open: string | undefined
  for (const pill of pills) {
    pill.addEventListener('click', () => {
      demo.classList.add('touched')
      open = open === pill.dataset.part ? undefined : pill.dataset.part
      for (const p of pills) p.setAttribute('aria-pressed', String(p.dataset.part === open))
      for (const item of items) item.hidden = item.dataset.peek !== (open ?? 'intro')
    })
  }
}

// ---- The route --------------------------------------------------------------

let featured: { bundle: Bundle; map: BaseMap } | 'failed' | undefined

function tallyHtml(t: Tally): string {
  return `<span class="tally-n" data-count>${esc(t.figure)}</span><span class="tally-label">${esc(t.label)}</span><span class="tally-grade">${esc(t.grade)}</span>`
}

function renderRoute(locale: Locale, count: boolean) {
  const box = $<HTMLElement>('#route-map')
  if (!featured) return
  if (featured === 'failed') return routeFailed(box, locale)
  // Redrawn for a new language: in place, without playing again.
  if (!count) $('#map-card').classList.add('settled')
  try {
    drawMap(box, featured.bundle, featured.map, locale)
    const tallies = routeTallies(featured.bundle, locale)
    for (const key of ['distance', 'borders'] as const) {
      const el = $<HTMLElement>(`#tally-${key}`)
      const tally = tallies[key]
      el.hidden = !tally
      el.innerHTML = tally ? tallyHtml(tally) : ''
    }
    // Counters that arrive after their list was seen count up now; later ones count when it is.
    if (count && $('#tallies').classList.contains('in')) {
      for (const el of document.querySelectorAll<HTMLElement>('#tally-distance [data-count], #tally-borders [data-count]')) countUp(el, locale)
    }
  } catch {
    featured = 'failed'
    routeFailed(box, locale)
  }
}

async function loadRoute(locale: () => Locale) {
  try {
    const found = await loadFeatured(await loadCatalogue(), true)
    featured = found.map ? { bundle: found.bundle, map: found.map } : 'failed'
  } catch {
    featured = 'failed'
  }
  renderRoute(locale(), true)
}

// ---- Page ---------------------------------------------------------------------

const locale = startPage((next) => {
  stopCounts()
  renderRoute(next, false)
})
wireDemo()
watch(document.querySelectorAll('.watch'), (el) => {
  for (const n of el.querySelectorAll<HTMLElement>('[data-count]')) countUp(n, locale())
})
void loadRoute(locale)
