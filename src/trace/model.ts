// The trace screen's view of any bundle. Nothing here knows which item it is:
// coffee and the battery go through the same functions.
import { lineStyle, weakest, type LineStyle } from '../bundle/grades.ts'
import type { Bundle, Claim, Drawing, Form, Grade, Stop } from '../bundle/types.ts'
import { t, tf, type Locale } from '../i18n/index.ts'
import { formatValue, pick, placeName } from './format.ts'

export type Lens = 'made' | 'journey' | 'took'

export interface Part {
  n: number
  node: string
  name: string
  form: Form
  drawing?: Drawing
  /** The origin claim's grade: it sets the leader line. */
  grade: Grade
  line: LineStyle
  origin: string
  contains: string
  amount?: string
  note: string
  /** The node to open with "Look inside", when there is a deeper level. */
  opens?: string
}

export interface Level {
  node: string
  title: string
  summary: string
  /** True where the record stops: the maker is not known. */
  isEnd: boolean
  parts: Part[]
  /** Claim ids for "What it took" at this level. */
  rows: string[]
  /** Text for the record-stops-here screen. */
  reason: string
  wouldNeed: string
  endPlace: string
}

export interface DepthDot {
  node: string
  label: string
  state: 'visited' | 'current' | 'ahead'
  /** The last dot ahead, where the record stops: drawn dashed. */
  last: boolean
}

export function levelFor(bundle: Bundle, node: string, locale: Locale): Level {
  const n = bundle.nodes[node]
  const step = n.step ? bundle.steps[n.step] : undefined
  const isRoot = node === bundle.root
  const parts: Part[] = (step?.known ? step.inputs : []).map((input) => {
    const origin = bundle.claims[input.origin]
    const child = bundle.nodes[input.node]
    return {
      n: input.n,
      node: input.node,
      name: pick(child.name, locale),
      form: child.form,
      drawing: child.drawing,
      grade: origin.grade,
      line: lineStyle(origin.grade),
      origin: input.origin,
      contains: input.contains,
      amount: input.amount,
      note: pick(input.note, locale),
      opens: child.step ? input.node : undefined,
    }
  })
  return {
    node,
    title: pick(step?.title, locale) || pick(n.name, locale),
    summary: pick(step?.summary, locale),
    isEnd: step?.known === false,
    parts,
    rows: isRoot ? bundle.took : (step?.rows ?? []),
    reason: pick(step?.reason, locale),
    wouldNeed: pick(step?.wouldNeed, locale),
    endPlace: placeName(bundle, step?.place, locale),
  }
}

/** Visited levels, then the principal chain ahead down to where the record stops. */
export function depthFor(bundle: Bundle, path: string[], locale: Locale): DepthDot[] {
  const dots: DepthDot[] = path.map((node, i) => ({
    node,
    label: shortName(bundle, node, locale),
    state: i === path.length - 1 ? 'current' : 'visited',
    last: false,
  }))
  let node = path.at(-1)!
  const seen = new Set(path)
  for (;;) {
    const step = bundle.nodes[node].step ? bundle.steps[bundle.nodes[node].step!] : undefined
    const next = step?.known ? step.inputs.find((i) => i.principal) : undefined
    if (!next || !bundle.nodes[next.node].step || seen.has(next.node)) break
    node = next.node
    seen.add(node)
    dots.push({ node, label: shortName(bundle, node, locale), state: 'ahead', last: false })
  }
  const end = dots.at(-1)!
  const endStep = bundle.nodes[end.node].step
  end.last = endStep ? bundle.steps[endStep].known === false : false
  return dots
}

function shortName(bundle: Bundle, node: string, locale: Locale): string {
  return pick(bundle.nodes[node].name, locale)
}

export interface MeasureGroup {
  group: 'journey' | 'environment' | 'labour'
  label: string
  rows: { id: string; label: string; value: string; claim: Claim }[]
}

const GROUP_ORDER = ['journey', 'environment', 'labour'] as const

export function groupsFor(bundle: Bundle, rows: string[], locale: Locale): MeasureGroup[] {
  return GROUP_ORDER.map((group) => ({
    group,
    label: t(locale, `group.${group}`),
    rows: rows
      .map((id) => ({ id, claim: bundle.claims[id] }))
      .filter(({ claim }) => claim.m && bundle.measures[claim.m]?.group === group)
      .map(({ id, claim }) => ({
        id,
        claim,
        label: pick(bundle.measures[claim.m!].label, locale),
        value: formatValue(claim, locale),
      })),
  })).filter((g) => g.rows.length > 0)
}

export function tookSummary(bundle: Bundle, rows: string[], locale: Locale): string {
  const unknown = rows.filter((id) => bundle.claims[id].grade === 'unknown').length
  return tf(locale, 'took.summary', { n: rows.length, unknown })
}

export interface StopView {
  name: string
  detail: string
  grade: Grade
  /** Style of the segment arriving at this stop: the weaker of its two ends. */
  arrive?: LineStyle
  mark: 'exact' | 'approx' | 'area' | 'unknown' | 'missing'
  stop: Stop
}

function segment(a: Stop, b: Stop): LineStyle {
  if (a.unknownPlace || a.missingPlace || b.unknownPlace || b.missingPlace) return 'cut'
  return lineStyle(weakest([a.grade, b.grade]))
}

export function stopsFor(bundle: Bundle, route: string, locale: Locale): StopView[] {
  const stops = bundle.routes[route].stops
  return stops.map((stop, i) => {
    const place = stop.place ? bundle.places[stop.place] : undefined
    const name = stop.unknownPlace
      ? t(locale, 'stop.unknown')
      : stop.missingPlace
        ? t(locale, 'stop.missing')
        : placeName(bundle, stop.place, locale)
    const what = stop.refs
      .map((ref) => {
        if (ref.startsWith('step:')) {
          const step = bundle.steps[ref.slice(5)]
          return pick(step?.title, locale)
        }
        return ''
      })
      .filter(Boolean)
    if (stop.activity) what.push(pick(stop.activity, locale))
    const said = [...new Set(what)].filter((w) => w !== name)
    const by = stop.by ? t(locale, `stop.by.${stop.by}`) : ''
    const mark: StopView['mark'] = stop.unknownPlace
      ? 'unknown'
      : stop.missingPlace
        ? 'missing'
        : place?.kind === 'zone' || place?.kind === 'region' || place?.kind === 'country'
          ? 'area'
          : place?.precision === 'exact'
            ? 'exact'
            : 'approx'
    return {
      name,
      detail: [...said, ...(by ? [by] : [])].join(' · '),
      grade: stop.grade,
      arrive: i > 0 ? segment(stops[i - 1], stop) : undefined,
      mark,
      stop,
    }
  })
}

/**
 * A count with its noun, singular or plural by the count itself ("1 border",
 * "at least 3 borders"). Without a number it reads as the measure and its state.
 */
function counted(bundle: Bundle, claimId: string, noun: 'borders' | 'handoffs', locale: Locale): string {
  const claim = bundle.claims[claimId]
  const n = claim.value?.n
  if (n === undefined) return labelled(bundle, claimId, locale)
  const form = new Intl.PluralRules(locale).select(n) === 'one' ? 'one' : 'other'
  return tf(locale, `journey.${noun}.${form}`, { n: formatValue(claim, locale) })
}

function labelled(bundle: Bundle, claimId: string, locale: Locale): string {
  const claim = bundle.claims[claimId]
  const value = formatValue(claim, locale)
  if (claim.value?.n !== undefined) return value
  return tf(locale, 'journey.labelled', { label: pick(bundle.measures[claim.m ?? '']?.label, locale), value: value.toLowerCase() })
}

/** The "All parts" chip on Journey: every top-level part's route at once. */
export const ALL_PARTS = '*'

/** Every top-level part's distance added up, "at least" when any of them is a minimum or not recorded. */
export function allSummary(bundle: Bundle, locale: Locale): string {
  const claims = Object.values(bundle.routes).map((r) => bundle.claims[r.distance])
  const km = claims.reduce((sum, c) => sum + (c.value?.n ?? 0), 0)
  const atLeast = claims.some((c) => c.calc?.atLeast || c.value?.n === undefined)
  const value = `${new Intl.NumberFormat(locale).format(km)} km`
  return tf(locale, 'journey.allSummary', { distance: atLeast ? tf(locale, 'value.atLeast', { value }) : value, n: claims.length })
}

export function routeSummary(bundle: Bundle, route: string, locale: Locale): string {
  const r = bundle.routes[route]
  return tf(locale, 'journey.summary', {
    distance: labelled(bundle, r.distance, locale),
    borders: counted(bundle, r.borders, 'borders', locale),
    handoffs: counted(bundle, r.handoffs, 'handoffs', locale),
  })
}
