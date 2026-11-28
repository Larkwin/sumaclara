// The one-page site's script. The page reads in full without it (English is
// filled in at build time); this adds three things:
//
// 1. Language: Español / English, from site/i18n, remembered in this browser.
//    ?lang=es or ?lang=en in the address picks one for a shared link.
// 2. The journey: the battery sample's cathode route, drawn from its compiled
//    bundle on the base map it was projected onto, with the app's own rules for
//    stops, line styles, labels and words. The data draws it, as in the app.
// 3. The grade counts: every claim in every record in the catalogue, by grade.
//
// Fonts are bundled, as in the app.
import '@fontsource/fraunces/latin-400.css'
import '@fontsource/fraunces/latin-400-italic.css'
import '@fontsource/source-serif-4/latin-400.css'
import '@fontsource/source-serif-4/latin-400-italic.css'
import '@fontsource/source-serif-4/latin-600.css'
import './site.css'
import { GRADES, type Grade, type LineStyle } from '../src/bundle/grades.ts'
import type { Bundle } from '../src/bundle/types.ts'
import { loadBundle, loadCatalogue } from '../src/data/bundles.ts'
import { gradeWord, t, tf, type Locale } from '../src/i18n/index.ts'
import { loadBaseMap } from '../src/maps/load.ts'
import type { BaseMap } from '../src/maps/types.ts'
import { formatValue, pick } from '../src/trace/format.ts'
import { groupStops, placeLabels } from '../src/trace/maplabels.ts'
import { stopsFor, type StopView } from '../src/trace/model.ts'
import en from './i18n/en.json'
import es from './i18n/es-CR.json'

type Strings = Record<string, string>
const STRINGS: Record<Locale, Strings> = { 'es-CR': es, en }
const ATTRIBUTES = ['aria-label', 'content', 'href'] as const
const STORE_KEY = 'trace-site-locale'

/** The trace and part the journey section shows. Its copy is written about this route. */
const FEATURED = { item: 'bateria-marca-aa', route: 'metales-catodo' }

const $ = <T extends Element>(sel: string) => document.querySelector<T>(sel)
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// ---- Language -------------------------------------------------------------

function initialLocale(): Locale {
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

function applyStrings(locale: Locale) {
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
  document.title = strings['meta.title']
  // The button names the other language, in that language.
  $('#lang')?.setAttribute('lang', locale === 'en' ? 'es' : 'en')
}

// ---- The journey ----------------------------------------------------------

function lineSvg(style: LineStyle | undefined): string {
  if (!style) return '<svg viewBox="0 0 36 12" aria-hidden="true"></svg>'
  const d = style === 'cut' ? 'M2 6 H12 L15 1 L21 11 L24 6' : 'M2 6 H34'
  return `<svg viewBox="0 0 36 12" aria-hidden="true"><path class="lg ${style === 'dashed' ? 'dashed' : ''}" d="${d}"/></svg>`
}

/** A line between two drawn stops is solid only if every segment it covers is (as in the app). */
function legStyle(stops: StopView[], from: number, to: number): 'solid' | 'dashed' {
  for (let i = from + 1; i <= to; i++) if (stops[i].arrive !== 'solid') return 'dashed'
  return 'solid'
}

function drawRoute(bundle: Bundle, map: BaseMap, locale: Locale) {
  const box = $<HTMLElement>('#route-map')!
  const route = bundle.routes[FEATURED.route]
  const geo = route?.geo
  if (!route || !geo || !bundle.view) throw new Error('featured route has no map')

  const stops = stopsFor(bundle, FEATURED.route, locale)
  const [vx, vy, vw, vh] = bundle.view
  const [dw, dh] = map.display
  const [fw, fh] = map.frame
  const u = vw / dw
  const last = stops.length - 1

  const legs = geo.legs
    .map((leg, k) => {
      const id = `rm-${k}`
      return `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${fw}" height="${fh}">
          <path class="draw" d="${leg.d}" stroke-width="${14 * u}" pathLength="1" style="animation-delay:${(k * 0.35).toFixed(2)}s"/>
        </mask>
        <path class="map-route ${legStyle(stops, leg.from, leg.to)}" d="${leg.d}" mask="url(#${id})"/>`
    })
    .join('')

  // A cut where the route starts after an unknown place, as in the app.
  const cuts = geo.at
    .map((p, i) =>
      p && stops[i].arrive === 'cut' && !geo.legs.some((l) => l.to === i)
        ? `<path class="map-cut" transform="translate(${p[0]} ${p[1]}) scale(${u})" d="M-30 0 H-24 L-21 -5 L-15 5 L-12 0 H-8"/>`
        : '',
    )
    .join('')

  const markers = geo.at
    .map((p, i) => {
      if (!p) return ''
      const at = `translate(${p[0]} ${p[1]}) scale(${u})`
      if (i === last) return `<circle class="map-here" transform="${at}" r="7"/>`
      if (stops[i].mark === 'area') return `<ellipse class="map-area" transform="${at}" rx="14" ry="9"/>`
      if (stops[i].mark === 'exact') return `<circle class="map-exact" transform="${at}" r="5"/>`
      return `<circle class="map-approx" transform="${at}" r="5"/>`
    })
    .join('')

  // Labels in display units, placed by the app's own rules, clear of the credit.
  const toDisplay = (p: [number, number]) => [(p[0] - vx) / u, (p[1] - vy) / u] as const
  const points = [last, ...stops.keys()]
    .filter((i, k, all) => all.indexOf(i) === k && geo.at[i])
    .map((i) => {
      const [x, y] = toDisplay(geo.at[i]!)
      return { i, x, y, name: stops[i].name }
    })
  const labels = placeLabels(groupStops(points), [dw, dh], [{ left: dw - 150, top: dh - 20, width: 150, height: 20 }])
  const named = [...new Set(stops.filter((_, i) => geo.at[i]).map((s) => s.name))]
  const alt = tf(locale, 'map.alt', { name: pick(bundle.nodes[FEATURED.route]?.name, locale), stops: named.join('; ') })

  box.style.aspectRatio = `${dw} / ${dh}`
  box.innerHTML = `
    <svg class="route-svg" viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="${esc(alt)}">
      <path class="map-sea" d="${map.sea}"/>
      ${map.graticule ? `<path class="map-grat" d="${map.graticule}"/>` : ''}
      <path class="map-land" d="${map.land}"/>
      <path class="map-home" d="${map.home}"/>
      <path class="map-lines" d="${map.lines}"/>
      ${legs}${cuts}${markers}
    </svg>
    ${labels
      .map(
        (l) =>
          `<span class="map-label" aria-hidden="true" style="left:${(l.left / dw) * 100}%;top:${(l.top / dh) * 100}%;width:${(l.width / dw) * 100}%;height:${(l.height / dh) * 100}%">${esc(l.text)}</span>`,
      )
      .join('')}
    <p class="map-credit">${esc(t(locale, 'map.credit'))}</p>`

  // The figures: the route's journey measures, each with its grade in words.
  const figures = (['distance', 'borders', 'handoffs', 'known'] as const)
    .map((key) => {
      const claim = bundle.claims[route[key]]
      if (!claim) return ''
      const label = pick(claim.m ? bundle.measures[claim.m]?.label : undefined, locale)
      const note = claim.calc?.basis === 'great-circle' ? `<span class="fig-note">${esc(t(locale, 'calc.greatCircle'))}</span>` : ''
      return `<div><dt>${esc(label)}</dt><dd><span class="fig-value">${esc(formatValue(claim, locale))}</span><span class="fig-grade">${esc(gradeWord(locale, claim.grade))}</span>${note}</dd></div>`
    })
    .join('')
  $('#route-figures')!.innerHTML = figures

  const roundTrip = $<HTMLElement>('#route-roundtrip')!
  roundTrip.hidden = !route.roundTrip
  roundTrip.textContent = route.roundTrip ? t(locale, 'journey.roundTrip') : ''

  $('#route-stops')!.innerHTML = stops
    .map(
      (s) => `<li>${lineSvg(s.arrive)}<div><p class="stop-name">${esc(s.name)}</p>${
        s.detail ? `<p class="stop-detail">${esc(s.detail)}</p>` : ''
      }<p class="stop-grade">${esc(gradeWord(locale, s.grade))}</p></div></li>`,
    )
    .join('')
}

function routeFailed(locale: Locale) {
  const box = $<HTMLElement>('#route-map')!
  box.innerHTML = `<p class="route-status">${esc(STRINGS[locale]['journey.error'])}</p>`
}

// ---- Grade counts ---------------------------------------------------------

function drawCounts(bundles: Bundle[], locale: Locale) {
  const counts = Object.fromEntries(GRADES.map((g) => [g, 0])) as Record<Grade, number>
  for (const b of bundles) for (const c of Object.values(b.claims)) counts[c.grade]++
  const facts = GRADES.reduce((sum, g) => sum + counts[g], 0)
  const most = Math.max(1, ...GRADES.map((g) => counts[g]))
  const n = new Intl.NumberFormat(locale)

  $('#count-text')!.textContent = STRINGS[locale]['count.text']
    .replace('{facts}', n.format(facts))
    .replace('{records}', n.format(bundles.length))
  // One ink for every bar: the grade is the word beside it, never a colour.
  $('#count-bars')!.innerHTML = GRADES.map(
    (g) => `<li>
      <span class="cb-word">${esc(gradeWord(locale, g))}</span>
      <span class="cb-track" aria-hidden="true"><span class="cb-bar" style="--w:${((counts[g] / most) * 100).toFixed(1)}%"></span></span>
      <span class="cb-n">${n.format(counts[g])}</span>
    </li>`,
  ).join('')
}

// ---- Page -----------------------------------------------------------------

let locale = initialLocale()
let featured: { bundle: Bundle; map: BaseMap } | null | 'failed' = null
let records: Bundle[] | null = null

function renderData() {
  if (featured === 'failed') routeFailed(locale)
  else if (featured) {
    try {
      drawRoute(featured.bundle, featured.map, locale)
    } catch {
      featured = 'failed'
      routeFailed(locale)
    }
  }
  if (records) drawCounts(records, locale)
}

function setLocale(next: Locale) {
  locale = next
  try {
    localStorage.setItem(STORE_KEY, next)
  } catch {
    // Not remembered; the switch still works for this visit.
  }
  applyStrings(locale)
  renderData()
}

async function loadData() {
  try {
    const catalogue = await loadCatalogue()
    records = await Promise.all(catalogue.map(loadBundle))
    const bundle = records.find((b) => b.item === FEATURED.item)
    const map = bundle?.mapVersion ? await loadBaseMap(bundle.map, bundle.mapVersion) : undefined
    featured = bundle && map ? { bundle, map } : 'failed'
  } catch {
    featured = 'failed'
  }
  renderData()
}

/** Items that rise into place, in order, as their section comes into view. */
const REVEAL = '.stat, .steps > li, .lens, .grade-list > div, .principles > li, .record, .plans > li'

/**
 * Sections animate in once, the first time they are seen. Only this script
 * hides anything, so without it (or with reduced motion) all is shown at once.
 */
function watchSections() {
  const sections = document.querySelectorAll<HTMLElement>('main section')
  if (reducedMotion() || !('IntersectionObserver' in window)) {
    for (const s of sections) s.classList.add('in-view')
    return
  }
  for (const el of document.querySelectorAll(REVEAL)) el.classList.add('rv')
  document.documentElement.classList.add('motion')
  const seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        e.target.classList.add('in-view')
        seen.unobserve(e.target)
      }
    },
    { rootMargin: '0px 0px -15% 0px' },
  )
  for (const s of sections) {
    s.querySelectorAll<HTMLElement>('.rv').forEach((el, k) => el.style.setProperty('--k', String(k)))
    seen.observe(s)
  }
}

if (locale !== 'en') applyStrings(locale)
$('#lang')?.addEventListener('click', () => setLocale(locale === 'en' ? 'es-CR' : 'en'))
watchSections()
void loadData()
