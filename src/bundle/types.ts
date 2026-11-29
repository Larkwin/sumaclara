// The compiled bundle: one frozen file per item, read by the app and kept as-is
// by a save. Maps are keyed by id, so a shared record appears once.
import type { Grade } from './grades.ts'

export type { Grade } from './grades.ts'

export type Locale = 'es' | 'en'

/** Text in every language we have. Spanish is the source and always present. */
export interface Text {
  es: string
  en?: string
}

export type Form =
  | 'liquid'
  | 'powder'
  | 'grains'
  | 'container'
  | 'energy'
  | 'sheet'
  | 'solid'
  | 'cell'
  | 'fruit'
  | 'gas'
  | 'service'
  | 'other'

/**
 * A drawing from the library, for a part its form's generic drawing doesn't
 * fit (coffee beans are grains, but not every grain is a bean). Hand-drawn in
 * src/trace/glyphs.tsx; the design doc's drawing_id.
 */
export type Drawing =
  | 'coffee-beans'
  | 'granules'
  | 'briquettes'
  | 'bottle'
  | 'box'
  | 'bag'
  | 'can'
  | 'pineapple'
  | 'shoot'
  | 'hop-cone'
  | 'flame'

export type Mode = 'road' | 'sea' | 'air' | 'rail' | 'grid' | 'pipe' | 'unknown'

export interface Value {
  n?: number
  /** "3 of 4": n out of `of`. */
  of?: number
  lo?: number
  hi?: number
  text?: Text
  list?: Text[]
  yes?: boolean
  /** A bracketed placeholder still waiting for a source, such as "[##]". */
  placeholder?: string
}

export type Predicate = 'contains' | 'amount' | 'origin' | 'location' | 'here' | 'measure'

export interface Claim {
  p: Predicate
  grade: Grade
  /** Measure type id, for measure claims. */
  m?: string
  /** Null when the value is unknown. */
  value?: Value | null
  unit?: string
  per?: Text
  /** Source id. Absent only when the grade is unknown or the source is missing. */
  src?: string
  note?: Text
  reason?: Text
  wouldNeed?: Text
  /** Present on figures the compiler calculated. */
  calc?: { basis: 'great-circle' | 'count'; atLeast: boolean }
  /** The category item this figure was taken from, because the item has none of its own. */
  from?: string
}

export interface BNode {
  name: Text
  form: Form
  /** A library drawing; without one, the form's generic drawing. */
  drawing?: Drawing
  /** The step that made this node. Opening the node shows that step. */
  step?: string
}

export interface BInput {
  /** Balloon number on the drawing. */
  n: number
  node: string
  principal: boolean
  contains: string
  amount?: string
  /** The origin claim. Its grade sets the leader line's style. */
  origin: string
  note?: Text
}

export interface BStep {
  title?: Text
  summary?: Text
  /** False where the record stops: the maker is not known. */
  known: boolean
  place?: string
  operator?: string
  location?: string
  inputs: BInput[]
  /** Claim ids shown in this level's "What it took". */
  rows: string[]
  reason?: Text
  wouldNeed?: Text
}

export interface BPlace {
  kind: 'country' | 'region' | 'zone' | 'city' | 'site' | 'port'
  iso2: string
  /** Absent for countries: the app names them from the ISO code. */
  name?: Text
  lat?: number
  lon?: number
  precision?: 'exact' | 'approx' | 'centroid'
}

export interface BOrg {
  name: string
  fictional: boolean
}

export interface BSource {
  /** A plain string in bundles compiled before source names were translated. */
  name: Text | string
  kind: string
  publisher?: string
  url?: string
  published?: string
  fictional: boolean
}

export interface BMeasure {
  label: Text
  group: 'journey' | 'environment' | 'labour'
  unit?: string
  headline?: number
}

export interface Stop {
  /** The steps or legs merged into this stop, in order. */
  refs: string[]
  /** What happened at a stop on the way, such as "Shipped". Steps use their title. */
  activity?: Text
  place?: string
  grade: Grade
  /** How it travelled to this stop. */
  by?: Mode
  orgs: string[]
  /** A stop on the way that is not a step, such as a port. */
  via: boolean
  /** The place is unknown: a finding, drawn as a dashed ring or left off. */
  unknownPlace: boolean
  /** The place has not been recorded yet: a gap in our data. */
  missingPlace: boolean
}

/** A route drawn on the trace's base map, in the map's frame units. */
export interface RouteGeo {
  /** Where each stop sits, by index; null when its place has no coordinates or lies off the map. */
  at: ([number, number] | null)[]
  /** Lines between consecutive stops that can be placed; stops in between that can't are skipped. */
  legs: {
    from: number
    to: number
    d: string
    /** The leg starts beyond the map's edge: where and in which direction it comes in, and its length. */
    enters?: { x: number; y: number; angle: number; km: number }
  }[]
}

export interface Route {
  stops: Stop[]
  /** Absent in bundles compiled before maps. */
  geo?: RouteGeo
  distance: string
  borders: string
  handoffs: string
  known: string
  roundTrip: boolean
  continents: string[]
}

export interface Missing {
  at: string
  field: string
}

export interface Bundle {
  v: 1
  item: string
  /** First 12 hex characters of the SHA-256 of the bundle without this field. */
  hash: string
  sample: boolean
  status: 'draft' | 'published'
  map: 'cr' | 'world'
  /** Which drawing of the map the routes were projected onto (src/maps/<map>@<version>.json). */
  mapVersion?: number
  /** The part of the map this trace shows: x, y, width, height in frame units. */
  view?: [number, number, number, number]
  title: Text
  /** What tells this record apart from others of the same product. */
  variant?: Text
  /** The category this item is a kind of; it fills the measures the item lacks. */
  kindOf?: { item: string; title: Text }
  /** Other records of the same product: possibly the same thing, from somewhere else. */
  others?: { item: string; variant: Text }[]
  per: Text
  root: string
  here?: string
  nodes: Record<string, BNode>
  steps: Record<string, BStep>
  claims: Record<string, Claim>
  places: Record<string, BPlace>
  orgs: Record<string, BOrg>
  sources: Record<string, BSource>
  measures: Record<string, BMeasure>
  /** One route per part at the top level, keyed by the part's node id. */
  routes: Record<string, Route>
  /** Claim ids for the item's "What it took". */
  took: string[]
  missing: Missing[]
  translated: Record<Exclude<Locale, 'es'>, { done: number; total: number }>
}

/** One row of the catalogue the app searches and lists. */
export interface CatalogueEntry {
  item: string
  hash: string
  file: string
  title: Text
  /** Items of one product are records of possibly the same thing. */
  product: string
  kind: 'product' | 'service' | 'category'
  /** The category this item is a kind of, offered beside it on Confirm. */
  kindOf?: string
  /** How many levels deep the trace goes. */
  levels?: number
  variant?: Text
  sample: boolean
  status: 'draft' | 'published'
  map: 'cr' | 'world'
  aliases: string[]
}
