// The shape of the YAML in data/. Strict objects, so a misspelt key is an
// error rather than a silently ignored field.
import { z } from 'zod'

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]*$/, 'ids use letters, digits and hyphens')

export const Grade = z.enum(['documented', 'disclosed', 'typical', 'modelled', 'unknown'])
export const Mode = z.enum(['road', 'sea', 'air', 'rail', 'grid', 'pipe', 'unknown'])
export const Form = z.enum([
  'liquid',
  'powder',
  'grains',
  'container',
  'energy',
  'sheet',
  'solid',
  'cell',
  'fruit',
  'gas',
  'service',
  'other',
])

// Library drawings (src/trace/glyphs.tsx), for parts whose form's generic drawing doesn't fit.
export const Drawing = z.enum([
  'coffee-beans',
  'granules',
  'briquettes',
  'bottle',
  'box',
  'bag',
  'can',
  'pineapple',
  'shoot',
  'hop-cone',
  'flame',
])

// A coordinate may still be a bracketed placeholder such as "[##]".
const coord = z.union([z.number(), z.string()])

const claimShape = {
  grade: Grade,
  source: z.string().optional(),
  note: z.string().optional(),
  reason: z.string().optional(),
  would_need: z.string().optional(),
}

export const ClaimIn = z.object(claimShape).strict()

export const ValueIn = z
  .union([
    z.object({ n: z.union([z.number(), z.string()]) }).strict(),
    z.object({ lo: z.number(), hi: z.number() }).strict(),
    z.object({ text: z.string() }).strict(),
    z.object({ list: z.array(z.string()) }).strict(),
    z.object({ yes: z.boolean() }).strict(),
  ])
  .nullable()

export const AmountIn = z.object({ ...claimShape, value: ValueIn, unit: z.string() }).strict()
export const OriginIn = z.object({ ...claimShape, place: z.string().optional() }).strict()

export const LegIn = z
  .object({
    place: z.string(),
    activity: z.string().optional(),
    mode: Mode.optional(),
    org: z.string().optional(),
    location: ClaimIn.optional(),
  })
  .strict()

export const InputIn = z
  .object({
    n: z.number().int().positive(),
    node: z.string(),
    principal: z.boolean().optional(),
    by: Mode.optional(),
    contains: ClaimIn,
    amount: AmountIn.optional(),
    origin: OriginIn,
    note: z.string().optional(),
    legs: z.array(LegIn).optional(),
  })
  .strict()

export const NodeIn = z
  .object({
    name: z.string(),
    form: Form,
    drawing: Drawing.optional(),
    made_by: z.string().optional(),
    commodity: z.string().optional(),
  })
  .strict()

export const StepIn = z
  .object({
    title: z.string().optional(),
    summary: z.string().optional(),
    known: z.boolean().default(true),
    place: z.string().optional(),
    location: ClaimIn.optional(),
    operator: z.string().optional(),
    inputs: z.array(InputIn).default([]),
    reason: z.string().optional(),
    would_need: z.string().optional(),
  })
  .strict()

export const HereIn = z
  .object({
    ...claimShape,
    place: z.string(),
    activity: z.string().optional(),
    org: z.string().optional(),
    by: Mode.optional(),
    legs: z.array(LegIn).optional(),
  })
  .strict()

export const ItemIn = z
  .object({
    id,
    product: z.string(),
    /** What tells this record apart from others of the same product, such as where it was made. */
    variant: z.string().optional(),
    kind: z.enum(['product', 'service', 'category']),
    sample: z.boolean(),
    status: z.enum(['draft', 'published']),
    map: z.enum(['cr', 'world']),
    per: z.string(),
    root: z.string(),
    here: HereIn.optional(),
    aliases: z.array(z.string()).default([]),
    kind_of: z.string().optional(),
    /**
     * How a photo of it looks, for photo matching. Written for the model, in
     * English, never shown. `must_read`: words on the label that must be read
     * before a photo counts as this product (brands, never only the object).
     */
    photo: z
      .object({
        class: z.string(),
        description: z.string().optional(),
        must_read: z.array(z.string().min(2)).optional(),
      })
      .strict()
      .optional(),
  })
  .strict()

export const ClaimRowIn = z
  .object({
    ...claimShape,
    on: z.string().regex(/^(item|node|step|org|context)\/.+$/, 'on: item/, node/, step/, org/ or context/'),
    measure: z.string(),
    value: ValueIn.optional(),
    unit: z.string().optional(),
    per: z.string().optional(),
  })
  .strict()

export const ItemFile = z
  .object({
    item: ItemIn.optional(),
    nodes: z.record(id, NodeIn).default({}),
    steps: z.record(id, StepIn).default({}),
    claims: z.array(ClaimRowIn).default([]),
  })
  .strict()

export const PlaceIn = z
  .object({
    kind: z.enum(['country', 'region', 'zone', 'city', 'site', 'port']),
    iso2: z.string().regex(/^[A-Z]{2}$/),
    name: z.string().optional(),
    lat: coord.optional(),
    lon: coord.optional(),
    precision: z.enum(['exact', 'approx', 'centroid']).optional(),
    fictional: z.boolean().default(false),
  })
  .strict()

export const OrgIn = z
  .object({
    name: z.string(),
    kind: z.string().optional(),
    iso2: z.string().regex(/^[A-Z]{2}$/).optional(),
    fictional: z.boolean().default(false),
  })
  .strict()

export const SourceIn = z
  .object({
    name: z.string(),
    publisher: z.string().optional(),
    kind: z.enum(['registry', 'company', 'statistics', 'study', 'press', 'records', 'observation', 'calculation']),
    url: z.string().optional(),
    published: z.string().optional(),
    retrieved: z.string().optional(),
    fictional: z.boolean().default(false),
  })
  .strict()

export const MeasureIn = z
  .object({
    group: z.enum(['journey', 'environment', 'labour']),
    value: z.enum(['quantity', 'count', 'share', 'text', 'list', 'yesno']),
    unit: z.string().optional(),
    label: z.string(),
    headline: z.number().int().positive().optional(),
    computed: z.boolean().default(false),
  })
  .strict()

export const ContextIn = z.object({ place: z.string(), commodity: z.string() }).strict()

export const TranslationIn = z
  .object({ text: z.string(), hash: z.string(), origin: z.string().optional() })
  .strict()

const lonLat = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])

/** A base map: how `npm run maps` draws it, and the frame routes are projected into. */
export const MapIn = z
  .object({
    version: z.number().int().positive(),
    projection: z.enum(['transverse-mercator', 'equal-earth']),
    /** d3 rotate: [-central meridian, -central parallel]. */
    rotate: z.tuple([z.number(), z.number()]),
    /** Width and height of the drawing, in the stage's design pixels. */
    frame: z.tuple([z.number().int().positive(), z.number().int().positive()]),
    /** Shape of the map on screen, in design pixels, for a cropped map. Defaults to the frame. */
    display: z.tuple([z.number().int().positive(), z.number().int().positive()]).optional(),
    /** What fills the frame: the whole globe, or a lon/lat box. */
    fit: z.union([z.literal('sphere'), z.tuple([lonLat, lonLat])]),
    /** Natural Earth outlines from world-atlas. */
    source: z.enum(['countries-10m', 'countries-50m', 'countries-110m']),
    /** world-atlas id (ISO 3166-1 numeric) of the country drawn as home. */
    home: z.string().regex(/^\d{3}$/),
    /** Each trace shows only the part of the map around its stops. */
    crop: z.boolean().default(false),
    graticule: z.number().positive().optional(),
    scale_bar_km: z.number().positive().optional(),
    north: z.boolean().default(false),
    labels: z
      .array(
        z.union([
          z.object({ at: lonLat, country: z.string().regex(/^[A-Z]{2}$/) }).strict(),
          z.object({ at: lonLat, sea: z.object({ es: z.string(), en: z.string() }).strict() }).strict(),
        ]),
      )
      .default([]),
  })
  .strict()

export const registryFiles = {
  'places.yaml': z.record(id, PlaceIn),
  'orgs.yaml': z.record(id, OrgIn),
  'sources.yaml': z.record(id, SourceIn),
  'measures.yaml': z.record(z.string(), MeasureIn),
  'contexts.yaml': z.record(id, ContextIn),
  'maps.yaml': z.record(id, MapIn),
} as const

export type MapIn = z.infer<typeof MapIn>
export type ClaimIn = z.infer<typeof ClaimIn>
export type ValueIn = z.infer<typeof ValueIn>
export type InputIn = z.infer<typeof InputIn>
export type LegIn = z.infer<typeof LegIn>
export type NodeIn = z.infer<typeof NodeIn>
export type StepIn = z.infer<typeof StepIn>
export type HereIn = z.infer<typeof HereIn>
export type ItemIn = z.infer<typeof ItemIn>
export type ClaimRowIn = z.infer<typeof ClaimRowIn>
export type PlaceIn = z.infer<typeof PlaceIn>
export type OrgIn = z.infer<typeof OrgIn>
export type SourceIn = z.infer<typeof SourceIn>
export type MeasureIn = z.infer<typeof MeasureIn>
export type ContextIn = z.infer<typeof ContextIn>
