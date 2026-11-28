// Routes and the journey measures calculated from them. A part's route walks
// its principal inputs upstream, adds stops on the way (ports, the dry mill),
// and ends where the item is used or sold.
import { weakest } from '../../src/bundle/grades.ts'
import type { Grade, Mode, Stop, Text } from '../../src/bundle/types.ts'
import { isPlaceholder } from './graph.ts'
import type { Dataset } from './load.ts'
import type * as S from './schema.ts'

interface RawStop {
  ref: string
  activity?: string
  place?: string
  grade: Grade
  by?: Mode
  org?: string
  via: boolean
  unknownPlace: boolean
}

interface Walk {
  stops: RawStop[]
  /** Origin grades of the principal links, upstream first. */
  links: Grade[]
  /** How the part travelled into the step that uses it. */
  by?: Mode
}

export function principalInput(step: S.StepIn): S.InputIn | undefined {
  return step.inputs.find((i) => i.principal) ?? [...step.inputs].sort((a, b) => a.n - b.n)[0]
}

function stepStop(ds: Dataset, sid: string, by?: Mode): RawStop {
  const step = ds.steps[sid]
  return {
    ref: `step:${sid}`,
    place: step.place,
    grade: step.location?.grade ?? 'unknown',
    by,
    org: step.operator,
    via: false,
    unknownPlace: !step.place && (!step.known || step.location?.grade === 'unknown'),
  }
}

function legStops(sid: string, n: number, legs: S.LegIn[] | undefined, prefix = 'leg'): RawStop[] {
  return (legs ?? []).map((leg, j) => ({
    ref: `${prefix}:${sid}#${n}/${j}`,
    activity: leg.activity,
    place: leg.place,
    grade: leg.location?.grade ?? 'unknown',
    by: leg.mode,
    org: leg.org,
    via: true,
    unknownPlace: false,
  }))
}

function walkInput(ds: Dataset, sid: string, input: S.InputIn, depth = 0): Walk {
  if (depth > 64) throw new Error(`route from ${sid} is deeper than 64 steps; is there a loop?`)
  const node = ds.nodes[input.node]
  const stops: RawStop[] = []
  const links: Grade[] = []
  const producer = node?.made_by
  if (producer && ds.steps[producer]) {
    const principal = principalInput(ds.steps[producer])
    const inner = principal ? walkInput(ds, producer, principal, depth + 1) : { stops: [], links: [], by: undefined }
    stops.push(...inner.stops, stepStop(ds, producer, inner.by))
    links.push(...inner.links)
  } else {
    // No producing step: the origin claim says where it came from. An unknown
    // origin is a finding; any other origin without a place is a gap in our data.
    stops.push({
      ref: `origin:${sid}#${input.n}`,
      place: input.origin.place,
      grade: input.origin.grade,
      via: false,
      unknownPlace: !input.origin.place && input.origin.grade === 'unknown',
    })
  }
  stops.push(...legStops(sid, input.n, input.legs))
  links.push(input.origin.grade)
  return { stops, links, by: input.by }
}

type ToText = (key: string, es: string) => Text

function merge(raw: RawStop[], text: ToText): Stop[] {
  const out: Stop[] = []
  for (const s of raw) {
    const resolved = s.place && !isPlaceholder(s.place) ? s.place : undefined
    const prev = out.at(-1)
    if (prev && resolved && prev.place === resolved) {
      prev.refs.push(s.ref)
      prev.grade = weakest([prev.grade, s.grade])
      if (s.org) prev.orgs.push(s.org)
      prev.via = prev.via && s.via
      continue
    }
    out.push({
      refs: [s.ref],
      activity: s.activity === undefined ? undefined : text(`stop.${s.ref}.activity`, s.activity),
      place: resolved,
      grade: s.grade,
      by: s.by,
      orgs: s.org ? [s.org] : [],
      via: s.via,
      unknownPlace: s.unknownPlace,
      missingPlace: !resolved && !s.unknownPlace,
    })
  }
  return out
}

/** The route of one top-level part, from its origin to where the item ends up. */
export function routeFor(ds: Dataset, item: S.ItemIn, rootStep: string, input: S.InputIn, text: ToText) {
  const walk = walkInput(ds, rootStep, input)
  const raw = [...walk.stops, stepStop(ds, rootStep, walk.by)]
  if (item.here) {
    raw.push(...legStops('here', 0, item.here.legs, 'here-leg'))
    raw.push({
      ref: 'here',
      activity: item.here.activity,
      place: item.here.place,
      grade: item.here.grade,
      by: item.here.by,
      org: item.here.org,
      via: false,
      unknownPlace: false,
    })
  }
  return { stops: merge(raw, text), links: walk.links }
}

export interface Calc {
  /** Null when a place on the route is not recorded yet. */
  value: number | null
  of?: number
  atLeast: boolean
  grade: Grade
}

export interface Journey {
  distance: Calc
  borders: Calc
  handoffs: Calc
  known: Calc
  continents: string[]
  roundTrip: boolean
}

const EARTH_RADIUS_KM = 6371

export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLon = (b.lon - a.lon) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h))
}

// Enough to tell when a route leaves a continent and comes back.
const CONTINENT: Record<string, string> = {
  CA: 'north-america', US: 'north-america', MX: 'north-america', GT: 'north-america', BZ: 'north-america',
  SV: 'north-america', HN: 'north-america', NI: 'north-america', CR: 'north-america', PA: 'north-america',
  CO: 'south-america', VE: 'south-america', EC: 'south-america', PE: 'south-america', BR: 'south-america',
  BO: 'south-america', CL: 'south-america', AR: 'south-america', UY: 'south-america', PY: 'south-america',
  KR: 'asia', KP: 'asia', JP: 'asia', CN: 'asia', TW: 'asia', VN: 'asia', TH: 'asia', MY: 'asia',
  SG: 'asia', ID: 'asia', PH: 'asia', IN: 'asia',
  CD: 'africa', ZA: 'africa', MA: 'africa',
  AU: 'oceania', NZ: 'oceania',
  DE: 'europe', NL: 'europe', BE: 'europe', FR: 'europe', ES: 'europe', IT: 'europe', GB: 'europe',
  NO: 'europe', FI: 'europe', SE: 'europe', PL: 'europe',
}

export function calculate(ds: Dataset, stops: Stop[], links: Grade[]): Journey {
  const placed = stops.filter((s) => s.place)
  const anyMissing = stops.some((s) => s.missingPlace)
  const anyUnknownPlace = stops.some((s) => s.unknownPlace)
  const anyUnknownMaker = stops.some((s) =>
    s.refs.some((r) => r.startsWith('step:') && ds.steps[r.slice(5)]?.known === false),
  )

  let km = 0
  let coordsMissing = false
  for (let i = 1; i < placed.length; i++) {
    const a = ds.places[placed[i - 1].place!]
    const b = ds.places[placed[i].place!]
    if (typeof a.lat === 'number' && typeof a.lon === 'number' && typeof b.lat === 'number' && typeof b.lon === 'number') {
      km += haversineKm({ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon })
    } else {
      coordsMissing = true
    }
  }
  const distance: Calc = {
    value: anyMissing || coordsMissing ? null : Math.round(km),
    atLeast: anyUnknownPlace,
    grade: 'modelled',
  }

  // A stop on the way counts only if its country differs from both neighbours.
  const seq = placed.map((s) => ({ c: ds.places[s.place!].iso2, via: s.via, grade: s.grade }))
  const counted = seq.filter((s, i) => !(s.via && (seq[i - 1]?.c === s.c || seq[i + 1]?.c === s.c)))
  const crossings = counted.filter((s, i) => i > 0 && s.c !== counted[i - 1].c).length
  const borders: Calc = {
    value: anyMissing ? null : crossings,
    atLeast: anyUnknownPlace,
    grade: weakest(counted.map((s) => s.grade)),
  }

  const orgs = stops.flatMap((s) => s.orgs)
  const changes = orgs.filter((o, i) => i > 0 && o !== orgs[i - 1]).length
  const handoffs: Calc = {
    value: changes,
    atLeast: anyUnknownMaker || anyUnknownPlace,
    grade: weakest(stops.filter((s) => s.orgs.length).map((s) => s.grade)),
  }

  const known: Calc = {
    value: links.filter((g) => g !== 'unknown').length,
    of: links.length,
    atLeast: false,
    grade: 'documented',
  }

  const continents: string[] = []
  for (const s of counted) {
    const c = CONTINENT[s.c] ?? s.c
    if (continents.at(-1) !== c) continents.push(c)
  }
  const roundTrip = new Set(continents).size < continents.length

  return { distance, borders, handoffs, known, continents, roundTrip }
}
