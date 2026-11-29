// The parts of the site drawn from the trace data, as in the app: the battery
// sample's cathode route (on the home page's map, and as figures and stops on
// the details page) and the count of every fact in the catalogue by grade.
// The data draws them; nothing here is written for one product but the choice
// of which route to feature, whose copy is written about it.
import { GRADES, type Grade, type LineStyle } from '../src/bundle/grades.ts'
import type { Bundle, CatalogueEntry } from '../src/bundle/types.ts'
import { loadBundle, loadCatalogue } from '../src/data/bundles.ts'
import { gradeWord, t, tf, type Locale } from '../src/i18n/index.ts'
import { loadBaseMap } from '../src/maps/load.ts'
import type { BaseMap } from '../src/maps/types.ts'
import { formatValue, pick } from '../src/trace/format.ts'
import { groupStops, placeLabels } from '../src/trace/maplabels.ts'
import { stopsFor, type StopView } from '../src/trace/model.ts'
import { STRINGS } from './lang.ts'

/** The trace and part the site features. Its copy is written about this route. */
export const FEATURED = { item: 'bateria-marca-aa', route: 'metales-catodo' }

/** Seconds between one leg of the route starting to draw and the next. */
const LEG_STEP = 0.45

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// ---- Loading ----------------------------------------------------------------

export async function loadFeatured(catalogue: CatalogueEntry[], withMap: boolean): Promise<{ bundle: Bundle; map?: BaseMap }> {
  const entry = catalogue.find((e) => e.item === FEATURED.item)
  if (!entry) throw new Error('featured item missing')
  const bundle = await loadBundle(entry)
  if (!withMap) return { bundle }
  const map = bundle.mapVersion ? await loadBaseMap(bundle.map, bundle.mapVersion) : undefined
  if (!map) throw new Error('featured item has no map')
  return { bundle, map }
}

export { loadCatalogue, loadBundle }

// ---- The route on its map ---------------------------------------------------

function featuredRoute(bundle: Bundle) {
  const route = bundle.routes[FEATURED.route]
  if (!route) throw new Error('featured route missing')
  return route
}

/** A line between two drawn stops is solid only if every segment it covers is (as in the app). */
function legStyle(stops: StopView[], from: number, to: number): 'solid' | 'dashed' {
  for (let i = from + 1; i <= to; i++) if (stops[i].arrive !== 'solid') return 'dashed'
  return 'solid'
}

/**
 * Draw the route on its base map, with the app's rules for stops, line styles
 * and labels. Each leg draws on in turn, and each stop's label arrives with it,
 * once the box's .watch ancestor is in view.
 */
export function drawMap(box: HTMLElement, bundle: Bundle, map: BaseMap, locale: Locale) {
  const route = featuredRoute(bundle)
  const geo = route.geo
  if (!geo || !bundle.view) throw new Error('featured route has no map')

  const stops = stopsFor(bundle, FEATURED.route, locale)
  const [vx, vy, vw, vh] = bundle.view
  const [dw, dh] = map.display
  const [fw, fh] = map.frame
  const u = vw / dw
  const last = stops.length - 1

  // When each stop is reached: the first leg's start at once, the others as their leg ends.
  const arrives = (i: number) => {
    const k = geo.legs.findIndex((l) => l.to === i)
    return k < 0 ? 0 : k * LEG_STEP + 0.5
  }
  const delay = (s: number) => `--d:${s.toFixed(2)}s`

  const legs = geo.legs
    .map((leg, k) => {
      const id = `rm-${k}`
      return `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${fw}" height="${fh}">
          <path class="draw" d="${leg.d}" stroke-width="${14 * u}" pathLength="1" style="${delay(k * LEG_STEP)}"/>
        </mask>
        <path class="map-route ${legStyle(stops, leg.from, leg.to)}" d="${leg.d}" mask="url(#${id})"/>`
    })
    .join('')

  // A cut where the route starts after an unknown place, as in the app.
  const cuts = geo.at
    .map((p, i) =>
      p && stops[i].arrive === 'cut' && !geo.legs.some((l) => l.to === i)
        ? `<path class="map-cut pop" style="${delay(arrives(i))}" transform="translate(${p[0]} ${p[1]}) scale(${u})" d="M-30 0 H-24 L-21 -5 L-15 5 L-12 0 H-8"/>`
        : '',
    )
    .join('')

  const markers = geo.at
    .map((p, i) => {
      if (!p) return ''
      const at = `transform="translate(${p[0]} ${p[1]}) scale(${u})"`
      const timing = `style="${delay(arrives(i))}"`
      if (i === last) return `<circle class="map-here pop" ${timing} ${at} r="7"/>`
      if (stops[i].mark === 'area') return `<ellipse class="map-area pop" ${timing} ${at} rx="14" ry="9"/>`
      if (stops[i].mark === 'exact') return `<circle class="map-exact pop" ${timing} ${at} r="5"/>`
      return `<circle class="map-approx pop" ${timing} ${at} r="5"/>`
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
          `<span class="map-label pop" aria-hidden="true" style="${delay(Math.min(...l.stops.map(arrives)))};left:${(l.left / dw) * 100}%;top:${(l.top / dh) * 100}%;width:${(l.width / dw) * 100}%;height:${(l.height / dh) * 100}%">${esc(l.text)}</span>`,
      )
      .join('')}
    <p class="map-credit">${esc(t(locale, 'map.credit'))}</p>`
}

export function routeFailed(box: HTMLElement, locale: Locale) {
  box.innerHTML = `<p class="route-status">${esc(STRINGS[locale]['journey.error'])}</p>`
}

// ---- The route's figures ----------------------------------------------------

export interface Tally {
  /** The number alone, as the app writes it. */
  figure: string
  /** What it counts, with "at least" when the figure is a minimum. */
  label: string
  grade: string
}

/** The route's distance and borders, for the home page's counters. */
export function routeTallies(bundle: Bundle, locale: Locale): { distance?: Tally; borders?: Tally } {
  const route = featuredRoute(bundle)
  const number = new Intl.NumberFormat(locale)
  const tally = (claimId: string | undefined, what: (unit: string) => string): Tally | undefined => {
    const claim = claimId ? bundle.claims[claimId] : undefined
    const n = claim?.value?.n
    if (!claim || typeof n !== 'number') return undefined
    const label = what(claim.unit ?? '')
    return {
      figure: number.format(n),
      label: claim.calc?.atLeast ? STRINGS[locale]['route.atLeast'].replace('{label}', label) : label,
      grade: gradeWord(locale, claim.grade),
    }
  }
  return {
    distance: tally(route.distance, (unit) => unit),
    borders: tally(route.borders, () => STRINGS[locale]['route.borders']),
  }
}

function lineSvg(style: LineStyle | undefined): string {
  if (!style) return '<svg viewBox="0 0 36 12" aria-hidden="true"></svg>'
  const d = style === 'cut' ? 'M2 6 H12 L15 1 L21 11 L24 6' : 'M2 6 H34'
  return `<svg viewBox="0 0 36 12" aria-hidden="true"><path class="lg ${style === 'dashed' ? 'dashed' : ''}" d="${d}"/></svg>`
}

/** The details page's figures (each with its grade in words) and its stop-by-stop list. */
export function drawRouteDetails(bundle: Bundle, locale: Locale, at: { figures: HTMLElement; roundTrip: HTMLElement; stops: HTMLElement }) {
  const route = featuredRoute(bundle)
  at.figures.innerHTML = (['distance', 'borders', 'handoffs', 'known'] as const)
    .map((key) => {
      const claim = bundle.claims[route[key]]
      if (!claim) return ''
      const label = pick(claim.m ? bundle.measures[claim.m]?.label : undefined, locale)
      const note = claim.calc?.basis === 'great-circle' ? `<span class="fig-note">${esc(t(locale, 'calc.greatCircle'))}</span>` : ''
      return `<div><dt>${esc(label)}</dt><dd><span class="fig-value">${esc(formatValue(claim, locale))}</span><span class="fig-grade">${esc(gradeWord(locale, claim.grade))}</span>${note}</dd></div>`
    })
    .join('')

  at.roundTrip.hidden = !route.roundTrip
  at.roundTrip.textContent = route.roundTrip ? t(locale, 'journey.roundTrip') : ''

  at.stops.innerHTML = stopsFor(bundle, FEATURED.route, locale)
    .map(
      (s) => `<li>${lineSvg(s.arrive)}<div><p class="stop-name">${esc(s.name)}</p>${
        s.detail ? `<p class="stop-detail">${esc(s.detail)}</p>` : ''
      }<p class="stop-grade">${esc(gradeWord(locale, s.grade))}</p></div></li>`,
    )
    .join('')
}

// ---- Grade counts -----------------------------------------------------------

export function drawCounts(bundles: Bundle[], locale: Locale, at: { text: HTMLElement; bars: HTMLElement }) {
  const counts = Object.fromEntries(GRADES.map((g) => [g, 0])) as Record<Grade, number>
  for (const b of bundles) for (const c of Object.values(b.claims)) counts[c.grade]++
  const facts = GRADES.reduce((sum, g) => sum + counts[g], 0)
  const most = Math.max(1, ...GRADES.map((g) => counts[g]))
  const n = new Intl.NumberFormat(locale)

  at.text.textContent = STRINGS[locale]['count.text'].replace('{facts}', n.format(facts)).replace('{records}', n.format(bundles.length))
  // One ink for every bar: the grade is the word beside it, never a colour.
  at.bars.innerHTML = GRADES.map(
    (g) => `<li>
      <span class="cb-word">${esc(gradeWord(locale, g))}</span>
      <span class="cb-track" aria-hidden="true"><span class="cb-bar" style="--w:${((counts[g] / most) * 100).toFixed(1)}%"></span></span>
      <span class="cb-n">${n.format(counts[g])}</span>
    </li>`,
  ).join('')
}
