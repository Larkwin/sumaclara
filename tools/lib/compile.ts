// Turns one checked item into a frozen bundle: every record it reaches, every
// claim it shows, both languages, and the journey measures already calculated.
import { createHash } from 'node:crypto'
import type {
  BInput,
  BMeasure,
  BNode,
  BOrg,
  BPlace,
  BSource,
  BStep,
  Bundle,
  CatalogueEntry,
  Claim,
  Predicate,
  Route,
  Text,
  Value,
} from '../../src/bundle/types.ts'
import type { ItemReport } from './check.ts'
import { weakest } from '../../src/bundle/grades.ts'
import { isPlaceholder } from './graph.ts'
import { resolve } from 'node:path'
import type { BaseMap } from '../../src/maps/types.ts'
import { projectionFor } from './geo.ts'
import { calculate, principalInput, routeFor, type Calc } from './journey.ts'
import { loadBaseMap, routeGeo, viewFor } from './routemap.ts'

const repoRoot = resolve(import.meta.dirname, '../..')
const baseMaps = new Map<string, BaseMap>()
function baseMap(id: string, version: number): BaseMap {
  const key = `${id}@${version}`
  if (!baseMaps.has(key)) baseMaps.set(key, loadBaseMap(repoRoot, id, version))
  return baseMaps.get(key)!
}
import type { Dataset } from './load.ts'
import type { MatchCatalogue } from '../../infra/lambda/match-core.ts'
import type * as S from './schema.ts'

export function hash12(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 12)
}

/** A data string with no English yet, or whose Spanish changed since it was translated (stale). */
export interface Untranslated {
  key: string
  es: string
  stale: boolean
}

/** Text in Spanish, plus English where a translation matches the current Spanish. */
class Strings {
  total = 0
  done = 0
  private readonly translations: Dataset['translations']
  private readonly untranslated: Untranslated[] | undefined
  constructor(translations: Dataset['translations'], untranslated?: Untranslated[]) {
    this.translations = translations
    this.untranslated = untranslated
  }
  t(key: string, es: string): Text {
    this.total++
    const tr = this.translations[key]
    if (tr && tr.hash === hash12(es)) {
      this.done++
      return { es, en: tr.text }
    }
    this.untranslated?.push({ key, es, stale: tr !== undefined })
    return { es }
  }
  maybe(key: string, es: string | undefined): Text | undefined {
    return es === undefined ? undefined : this.t(key, es)
  }
}

type ClaimLike = S.ClaimIn & {
  value?: S.ValueIn
  unit?: string
  per?: string
  measure?: string
}

/** Compile one item. Pass `untranslated` to collect the data strings that have no current English. */
export function compileItem(ds: Dataset, report: ItemReport, untranslated?: Untranslated[]): Bundle {
  const r = report.reach
  const item = r.item
  const str = new Strings(ds.translations, untranslated)
  const claims: Record<string, Claim> = {}
  const usedMeasures = new Set<string>()

  const toValue = (v: S.ValueIn | undefined, key: string): Value | null | undefined => {
    if (v === undefined) return undefined
    if (v === null) return null
    if ('n' in v) return typeof v.n === 'number' ? { n: v.n } : { placeholder: v.n }
    if ('lo' in v) return { lo: v.lo, hi: v.hi }
    if ('text' in v) return { text: str.t(`${key}.text`, v.text) }
    if ('list' in v) return { list: v.list.map((x, i) => str.t(`${key}.list.${i}`, x)) }
    return { yes: v.yes }
  }

  const addClaim = (id: string, p: Predicate, c: ClaimLike): string => {
    if (claims[id]) return id
    if (c.measure) usedMeasures.add(c.measure)
    claims[id] = {
      p,
      grade: c.grade,
      m: c.measure,
      value: toValue(c.value, `claim.${id}.value`),
      unit: c.unit,
      per: str.maybe(`claim.${id}.per`, c.per),
      src: c.source && !isPlaceholder(c.source) ? c.source : undefined,
      note: str.maybe(`claim.${id}.note`, c.note),
      reason: str.maybe(`claim.${id}.reason`, c.reason),
      wouldNeed: str.maybe(`claim.${id}.would_need`, c.would_need),
    }
    return id
  }
  const addRow = (row: (typeof r.rows)[number]) => addClaim(`${row.on}:${row.measure}`, 'measure', row)

  const nodes: Record<string, BNode> = {}
  for (const nid of r.nodes) {
    const n = ds.nodes[nid]
    nodes[nid] = { name: str.t(`node.${nid}.name`, n.name), form: n.form, ...(n.drawing && { drawing: n.drawing }), step: n.made_by }
  }

  const steps: Record<string, BStep> = {}
  for (const sid of r.steps) {
    const s = ds.steps[sid]
    const outputs = r.nodes.filter((n) => ds.nodes[n].made_by === sid)
    const country = s.place ? ds.places[s.place]?.iso2 : undefined
    const contexts = r.contexts.filter((cid) => {
      const ctx = ds.contexts[cid]
      return ds.places[ctx.place]?.iso2 === country && outputs.some((n) => ds.nodes[n].commodity === ctx.commodity)
    })
    const subjects = new Set([
      `step/${sid}`,
      ...(s.operator ? [`org/${s.operator}`] : []),
      ...contexts.map((c) => `context/${c}`),
      ...outputs.map((n) => `node/${n}`),
    ])
    const principal = principalInput(s)
    const inputs: BInput[] = s.inputs.map((input) => ({
      n: input.n,
      node: input.node,
      principal: input === principal,
      contains: addClaim(`${sid}#${input.n}.contains`, 'contains', input.contains),
      amount: input.amount ? addClaim(`${sid}#${input.n}.amount`, 'amount', input.amount) : undefined,
      origin: addClaim(`${sid}#${input.n}.origin`, 'origin', input.origin),
      note: str.maybe(`step.${sid}.inputs.${input.n}.note`, input.note),
    }))
    steps[sid] = {
      title: str.maybe(`step.${sid}.title`, s.title),
      summary: str.maybe(`step.${sid}.summary`, s.summary),
      known: s.known,
      place: s.place && ds.places[s.place] ? s.place : undefined,
      operator: s.operator && ds.orgs[s.operator] ? s.operator : undefined,
      location: s.location ? addClaim(`${sid}.location`, 'location', s.location) : undefined,
      inputs,
      rows: r.rows.filter((row) => subjects.has(row.on)).map(addRow),
      reason: str.maybe(`step.${sid}.reason`, s.reason),
      wouldNeed: str.maybe(`step.${sid}.would_need`, s.would_need),
    }
  }

  const here = item.here ? addClaim('here', 'here', item.here) : undefined

  const calcClaim = (id: string, measure: string, calc: Calc, unit?: string): string => {
    usedMeasures.add(measure)
    claims[id] = {
      p: 'measure',
      m: measure,
      grade: calc.grade,
      value: calc.value === null ? { placeholder: '[not recorded]' } : { n: calc.value, of: calc.of },
      unit,
      calc: { basis: measure === 'distance' ? 'great-circle' : 'count', atLeast: calc.atLeast },
    }
    return id
  }

  const routes: Record<string, Route> = {}
  const rootStep = ds.nodes[item.root]?.made_by
  const principalRoute: string[] = []
  if (rootStep && ds.steps[rootStep]) {
    const principal = principalInput(ds.steps[rootStep])
    for (const input of ds.steps[rootStep].inputs) {
      const { stops, links } = routeFor(ds, item, rootStep, input, (k, es) => str.t(k, es))
      const j = calculate(ds, stops, links)
      const base = `route/${input.node}`
      const ids = {
        distance: calcClaim(`${base}:distance`, 'distance', j.distance, 'km'),
        borders: calcClaim(`${base}:borders`, 'borders', j.borders),
        handoffs: calcClaim(`${base}:handoffs`, 'handoffs', j.handoffs),
        known: calcClaim(`${base}:chain_known`, 'chain_known', j.known),
      }
      routes[input.node] = { stops, ...ids, roundTrip: j.roundTrip, continents: j.continents }
      // A category has no journey of its own to measure: its routes are only what is typical.
      if (input === principal && item.kind !== 'category') principalRoute.push(ids.distance, ids.borders, ids.handoffs, ids.known)
    }
  }

  // A measure taken from the category is capped at Typical: a weaker grade stays
  // weaker. Its claim keeps the category's id, so the category's English applies.
  const inherited = new Map(r.inherited.map((x) => [x.row.measure, x]))
  const addInherited = (x: (typeof r.inherited)[number]) => {
    const id = addClaim(`${x.row.on}:${x.row.measure}`, 'measure', { ...x.row, grade: weakest([x.row.grade, 'typical']) })
    claims[id].from = x.from
    return id
  }
  const took = [
    ...principalRoute,
    ...r.rows
      .filter((row) => row.on === `item/${item.id}` || row.on.startsWith('context/'))
      .map((row) => (inherited.has(row.measure) ? addInherited(inherited.get(row.measure)!) : addRow(row))),
  ]
  for (const x of r.inherited) {
    const id = addInherited(x)
    if (!took.includes(id)) took.push(id)
  }
  const category = item.kind_of ? ds.items[item.kind_of] : undefined

  const places: Record<string, BPlace> = {}
  for (const pid of r.places) {
    const p = ds.places[pid]
    places[pid] = {
      kind: p.kind,
      iso2: p.iso2,
      name: p.kind === 'country' ? undefined : str.maybe(`place.${pid}.name`, p.name),
      lat: typeof p.lat === 'number' ? p.lat : undefined,
      lon: typeof p.lon === 'number' ? p.lon : undefined,
      precision: p.precision,
    }
  }
  // Routes on the trace's base map, when its map is defined in the registry.
  const mapDef = ds.maps[item.map]
  let mapVersion: number | undefined
  let view: Bundle['view']
  if (mapDef) {
    const map = baseMap(item.map, mapDef.version)
    const projection = projectionFor(map)
    for (const route of Object.values(routes)) route.geo = routeGeo(map, projection, route.stops, places)
    mapVersion = map.version
    view = viewFor(map, Object.values(routes).map((x) => x.geo!))
  }

  const orgs: Record<string, BOrg> = {}
  for (const oid of r.orgs) orgs[oid] = { name: ds.orgs[oid].name, fictional: ds.orgs[oid].fictional }
  const sources: Record<string, BSource> = {}
  for (const sid of r.sources) {
    const s = ds.sources[sid]
    sources[sid] = {
      name: str.t(`source.${sid}.name`, s.name),
      kind: s.kind,
      publisher: s.publisher,
      url: s.url,
      published: s.published,
      fictional: s.fictional,
    }
  }
  const measures: Record<string, BMeasure> = {}
  for (const mid of [...usedMeasures].sort()) {
    const m = ds.measures[mid]
    if (!m) continue
    measures[mid] = { label: str.t(`measure.${mid}.label`, m.label), group: m.group, unit: m.unit, headline: m.headline }
  }

  const bundle: Bundle = {
    v: 1,
    item: item.id,
    hash: '',
    sample: item.sample,
    status: item.status,
    map: item.map,
    mapVersion,
    view,
    title: str.t(`node.${item.root}.name`, ds.nodes[item.root].name),
    variant: str.maybe(`item.${item.id}.variant`, item.variant),
    kindOf: category ? { item: category.id, title: str.t(`node.${category.root}.name`, ds.nodes[category.root].name) } : undefined,
    others: othersOf(ds, item.id, str),
    per: str.t(`item.${item.id}.per`, item.per),
    root: item.root,
    here,
    nodes,
    steps,
    claims,
    places,
    orgs,
    sources,
    measures,
    routes,
    took,
    missing: report.missing.map((m) => ({ at: `${m.file} ${m.at}`, field: m.field })),
    translated: { en: { done: str.done, total: str.total } },
  }
  bundle.hash = hash12(JSON.stringify(bundle))
  return bundle
}

/** Other records of the same product, frozen into the bundle so a saved copy still names them. */
function othersOf(ds: Dataset, itemId: string, str: Strings): Bundle['others'] {
  const product = ds.items[itemId].product
  const others = Object.values(ds.items)
    .filter((i) => i.product === product && i.id !== itemId)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((i) => ({ item: i.id, variant: str.t(`item.${i.id}.variant`, i.variant ?? i.id) }))
  return others.length ? others : undefined
}

/** How many levels deep the trace goes, as the depth strip counts them: the principal chain from the root. */
function levelsOf(bundle: Bundle): number {
  let levels = 1
  let node = bundle.root
  const seen = new Set([node])
  for (;;) {
    const stepId = bundle.nodes[node].step
    const step = stepId ? bundle.steps[stepId] : undefined
    const next = step?.known ? step.inputs.find((i) => i.principal) : undefined
    if (!next || !bundle.nodes[next.node].step || seen.has(next.node)) return levels
    node = next.node
    seen.add(node)
    levels++
  }
}

/** What the photo-matching function matches against (infra/lambda/match.ts reads it from the site). */
export function matchCatalogue(ds: Dataset): MatchCatalogue {
  const products = new Map<string, MatchCatalogue['products'][number]>()
  const categories: MatchCatalogue['categories'] = []
  for (const item of Object.values(ds.items).sort((a, b) => a.id.localeCompare(b.id))) {
    if (!item.photo) continue
    if (item.kind === 'category') categories.push({ item: item.id, class: item.photo.class })
    else if (!products.has(item.product)) {
      products.set(item.product, {
        id: item.product,
        class: item.photo.class,
        description: item.photo.description ?? '',
        mustRead: item.photo.must_read ?? [],
      })
    }
  }
  return { products: [...products.values()], categories }
}

export function catalogueEntry(ds: Dataset, bundle: Bundle, file: string): CatalogueEntry {
  return {
    item: bundle.item,
    hash: bundle.hash,
    file,
    title: bundle.title,
    product: ds.items[bundle.item].product,
    kind: ds.items[bundle.item].kind,
    kindOf: ds.items[bundle.item].kind_of,
    levels: levelsOf(bundle),
    variant: bundle.variant,
    sample: bundle.sample,
    status: bundle.status,
    map: bundle.map,
    aliases: ds.items[bundle.item].aliases,
  }
}
