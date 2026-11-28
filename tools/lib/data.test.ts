import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Bundle, Claim } from '../../src/bundle/types.ts'
import { check } from './check.ts'
import { compileItem, hash12, type Untranslated } from './compile.ts'
import { loadDir, loadFromFiles } from './load.ts'

const dataDir = fileURLToPath(new URL('../../data', import.meta.url))

function build(ds: ReturnType<typeof loadDir>, id: string): Bundle {
  return compileItem(ds, check(ds).items[id])
}

function calc(b: Bundle, id: string): Claim {
  return b.claims[id]
}

// ---------------------------------------------------------------------------
// Normal: the real coffee and battery files
// ---------------------------------------------------------------------------

describe('the real data', () => {
  const ds = loadDir(dataDir)
  const report = check(ds)

  it('passes every check', () => {
    expect(report.errors).toEqual([])
  })

  it('keeps the coffee as a draft with its gaps listed', () => {
    const coffee = report.items['cafe-tarrazu-taza']
    expect(coffee.reach.item.status).toBe('draft')
    expect(coffee.missing.length).toBeGreaterThan(0)
    expect(coffee.missing).toContainEqual(
      expect.objectContaining({ at: 'beneficio-tarrazu.lat', field: 'coordinates' }),
    )
  })

  it('walks the battery round trip through the ports', () => {
    const b = build(ds, 'bateria-marca-aa')
    const route = b.routes['metales-catodo']
    expect(route.stops.map((s) => s.place ?? (s.unknownPlace ? 'unknown' : 'missing'))).toEqual([
      'unknown',
      'ontario',
      'puerto-vancouver',
      'refineria-kr',
      'puerto-manzanillo',
      'planta-mx',
      'puerto-manzanillo',
      'puerto-caldera',
      'tienda-sj',
    ])
    expect(route.roundTrip).toBe(true)
    expect(route.continents).toEqual(['north-america', 'asia', 'north-america'])

    const borders = calc(b, route.borders)
    expect(borders.value).toEqual({ n: 3 })
    expect(borders.calc?.atLeast).toBe(true)
    // Calculated from Ontario and Korea, which the company only discloses.
    expect(borders.grade).toBe('disclosed')

    expect(calc(b, route.known).value).toEqual({ n: 3, of: 4 })
    expect(calc(b, route.handoffs).value).toEqual({ n: 3 })

    const distance = calc(b, route.distance)
    expect(distance.grade).toBe('modelled')
    expect(distance.value?.n).toBeGreaterThan(20000)
    expect(distance.value?.n).toBeLessThan(30000)
  })

  it('starts an unpublished origin with an unknown stop, so counts read "at least"', () => {
    const b = build(ds, 'bateria-marca-aa')
    const route = b.routes['anodo']
    expect(route.stops[0].unknownPlace).toBe(true)
    expect(calc(b, route.borders).calc?.atLeast).toBe(true)
  })

  it('counts no borders for the coffee itself, and leaves its distance unrecorded', () => {
    const b = build(ds, 'cafe-tarrazu-taza')
    const route = b.routes['cafe-molido']
    expect(calc(b, route.borders).value).toEqual({ n: 0 })
    expect(calc(b, route.known).value).toEqual({ n: 3, of: 4 })
    expect(calc(b, route.distance).value).toEqual({ placeholder: '[not recorded]' })
  })

  it('shows the coffee labour list on the mill, not on the company', () => {
    const b = build(ds, 'cafe-tarrazu-taza')
    expect(b.steps['beneficiar'].rows).toContain('context/cr-cafe:labour_risk')
    expect(b.steps['tostar'].rows).not.toContain('context/cr-cafe:labour_risk')
  })

  // English is the default display language, so every item shown in the demo
  // needs all of its data text in English, or screens mix the two languages.
  it('shows the pineapple farm as a gap in the record: named, but with no location', () => {
    const pina = report.items['pina-marca2']
    expect(pina.missing).toContainEqual(expect.objectContaining({ at: 'finca-marca2.lat', field: 'coordinates' }))
    const b = build(ds, 'pina-marca2')
    const farm = b.routes['pina-fresca'].stops[0]
    expect(farm.place).toBe('finca-marca2')
    expect(b.places['finca-marca2'].lat).toBeUndefined()
    // No location, so the distance is not recorded rather than zero or unknown.
    expect(calc(b, b.routes['pina-fresca'].distance).value).toEqual({ placeholder: '[not recorded]' })
  })

  it('links the two records of the BRAND3 beer, each naming the other', () => {
    const cr = build(ds, 'cerveza-marca3-cr')
    const mx = build(ds, 'cerveza-marca3-mx')
    expect(cr.others).toEqual([{ item: 'cerveza-marca3-mx', variant: { es: 'Elaborada en México', en: 'Brewed in Mexico' } }])
    expect(mx.others?.map((o) => o.item)).toEqual(['cerveza-marca3-cr'])
    expect(cr.variant?.en).toBe('Brewed in Costa Rica')
    // One product: the malt is one shared node, reached from both breweries.
    expect(cr.nodes['malta-cebada']).toEqual(mx.nodes['malta-cebada'])
    expect(build(ds, 'bateria-marca-aa').others).toBeUndefined()
  })

  it('links the coffee to its category, which only gives figures it has sourced', () => {
    const b = build(ds, 'cafe-tarrazu-taza')
    expect(b.kindOf).toEqual({ item: 'cafe-cualquier-origen', title: { es: 'Café, cualquier origen', en: 'Coffee, any origin' } })
    for (const id of b.took.filter((id) => b.claims[id].from)) {
      expect(b.claims[id].value?.placeholder, id).toBeUndefined()
      expect(['typical', 'modelled', 'unknown'], id).toContain(b.claims[id].grade)
    }
  })

  it('has English for every string of every item', () => {
    for (const id of Object.keys(report.items)) {
      const missing: Untranslated[] = []
      compileItem(ds, report.items[id], missing)
      expect(missing.map((m) => m.key), id).toEqual([])
    }
  })

  it('compiles to the same hash every time', () => {
    expect(build(ds, 'cafe-tarrazu-taza').hash).toBe(build(ds, 'cafe-tarrazu-taza').hash)
  })
})

// ---------------------------------------------------------------------------
// A small fixture for the missing-data and failure cases
// ---------------------------------------------------------------------------

const registry: Record<string, string> = {
  'registry/places.yaml': `
CR:     { kind: country, iso2: CR, lat: 9.75, lon: -83.75 }
site-a: { kind: site, iso2: CR, name: Sitio A, lat: 9.9, lon: -84.1 }
site-b: { kind: site, iso2: CR, name: Sitio B, lat: 9.6, lon: -84.0 }
`,
  'registry/orgs.yaml': `
org-a:    { name: Org A }
org-fake: { name: BRAND9, fictional: true }
`,
  'registry/sources.yaml': `
s-a:    { name: Fuente A, kind: study }
s-fake: { name: Fuente (muestra), kind: study, fictional: true }
`,
  'registry/measures.yaml': `
water:    { group: environment, value: quantity, unit: L, label: Agua }
emissions: { group: environment, value: quantity, unit: g CO2e, label: Emisiones }
land:     { group: environment, value: quantity, unit: m², label: Tierra }
distance: { group: journey, value: quantity, unit: km, label: Distancia, computed: true }
`,
  'registry/contexts.yaml': '{}',
}

interface Fixture {
  status?: 'draft' | 'published'
  sample?: boolean
  title?: string
  operator?: string
  madeBy?: string
  originInputs?: string
  claims?: string
  kindOf?: string
  /** data/i18n/en.yaml */
  en?: string
}

function fixtureItem(f: Fixture = {}): string {
  return `
item: { id: prueba, product: prueba, kind: product, sample: ${f.sample ?? false}, status: ${f.status ?? 'published'}, map: cr, per: unidad, root: producto${f.kindOf ? `, kind_of: ${f.kindOf}` : ''} }
nodes:
  producto: { name: Producto, form: solid, made_by: ${f.madeBy ?? 'hacer'} }
  materia:  { name: Materia, form: solid, made_by: origen }
steps:
  hacer:
    title: "${f.title ?? 'Producto'}"
    place: site-a
    location: { grade: documented, source: s-a }
    operator: ${f.operator ?? 'org-a'}
    inputs:
      - n: 1
        node: materia
        principal: true
        contains: { grade: documented, source: s-a }
        origin: { grade: documented, source: s-a }
  origen:
    place: site-b
    location: { grade: documented, source: s-a }
    operator: org-a
${f.originInputs ?? ''}
claims:
${f.claims ?? '  - { on: item/prueba, measure: water, value: { n: 3 }, unit: L, grade: typical, source: s-a }'}
`
}

function fixture(f: Fixture = {}) {
  return loadFromFiles({ ...registry, 'items/prueba.yaml': fixtureItem(f), ...(f.en ? { 'i18n/en.yaml': f.en } : {}) })
}

const messages = (ds: ReturnType<typeof fixture>) => check(ds).errors.map((e) => `${e.file} ${e.path}: ${e.message}`)

describe('a clean item', () => {
  it('checks and compiles with nothing missing', () => {
    const ds = fixture()
    const report = check(ds)
    expect(report.errors).toEqual([])
    expect(report.items.prueba.missing).toEqual([])
    const b = compileItem(ds, report.items.prueba)
    expect(b.claims[b.routes.materia.distance].value?.n).toBeGreaterThan(0)
    expect(b.claims[b.routes.materia.borders].value).toEqual({ n: 0 })
  })
})

describe('English data text', () => {
  it('uses a translation whose hash matches the Spanish, and lists the rest', () => {
    const ds = fixture({
      en: `
node.producto.name: { text: Product, hash: ${hash12('Producto')} }
node.materia.name: { text: Raw material, hash: ${hash12('Otra materia')} }
`,
    })
    const missing: Untranslated[] = []
    const b = compileItem(ds, check(ds).items.prueba, missing)
    expect(b.title).toEqual({ es: 'Producto', en: 'Product' })
    expect(b.nodes.materia.name).toEqual({ es: 'Materia' })
    expect(missing).toContainEqual({ key: 'node.materia.name', es: 'Materia', stale: true })
    expect(missing).toContainEqual({ key: 'measure.water.label', es: 'Agua', stale: false })
    expect(missing.some((m) => m.key === 'node.producto.name')).toBe(false)
    expect(b.translated.en.total - b.translated.en.done).toBe(missing.length)
  })
})

describe('missing data', () => {
  it('fails a published real item that still has a placeholder', () => {
    expect(messages(fixture({ title: '[Nombre]' }))).toContain(
      'items/prueba.yaml item.status: published, but 1 field(s) are missing',
    )
  })

  it('builds a draft with the gap listed in the bundle', () => {
    const ds = fixture({ title: '[Nombre]', status: 'draft' })
    const report = check(ds)
    expect(report.errors).toEqual([])
    const b = compileItem(ds, report.items.prueba)
    expect(b.missing).toEqual([{ at: 'items/prueba.yaml steps.hacer.title', field: 'text' }])
  })

  it('lists a claim with no source as missing', () => {
    const ds = fixture({
      status: 'draft',
      claims: '  - { on: item/prueba, measure: water, value: { n: 3 }, unit: L, grade: typical }',
    })
    expect(check(ds).items.prueba.missing).toContainEqual(expect.objectContaining({ field: 'source' }))
  })
})

// ---------------------------------------------------------------------------
// Category fallback: an item takes the measures it lacks from its category
// ---------------------------------------------------------------------------

const categoryFile = (claims: string, kind = 'category') => `
item: { id: categoria, product: categoria, kind: ${kind}, sample: false, status: published, map: cr, per: unidad, root: tipico }
nodes:
  tipico: { name: Producto típico, form: solid, made_by: hacer-tipico }
steps:
  hacer-tipico:
    title: Producto típico
    location: { grade: unknown, reason: Se hace en cualquier lugar. }
claims:
${claims}
`
const categoryClaims = `
  - { on: item/categoria, measure: water, value: { n: 9 }, unit: L, grade: documented, source: s-a }
  - { on: item/categoria, measure: emissions, value: { n: 100 }, unit: g CO2e, grade: modelled, source: s-a }
  - { on: item/categoria, measure: land, value: { n: 5 }, unit: m², grade: typical, source: s-a }
`
function withCategory(itemClaims: string, claims = categoryClaims, kind = 'category') {
  return loadFromFiles({
    ...registry,
    'items/prueba.yaml': fixtureItem({ kindOf: 'categoria', claims: itemClaims }),
    'items/categoria.yaml': categoryFile(claims, kind),
  })
}

describe('category fallback', () => {
  it('fills the measures an item lacks, capped at Typical, keeping a weaker grade weaker', () => {
    const ds = withCategory('  - { on: item/prueba, measure: land, value: null, grade: unknown, would_need: Saber dónde. }')
    expect(messages(ds)).toEqual([])
    const b = build(ds, 'prueba')
    expect(b.kindOf?.item).toBe('categoria')
    // Documented in the category, so Typical here; Estimate stays an Estimate.
    expect(b.claims['item/categoria:water']).toMatchObject({ grade: 'typical', value: { n: 9 }, from: 'categoria' })
    expect(b.claims['item/categoria:emissions']).toMatchObject({ grade: 'modelled', from: 'categoria' })
    // The item's explicit Unknown wins over the category's figure.
    expect(b.took).toContain('item/prueba:land')
    expect(b.took).not.toContain('item/categoria:land')
    expect(b.claims['item/prueba:land'].from).toBeUndefined()
  })

  it('fills a placeholder on screen but still lists it as missing', () => {
    const ds = withCategory('  - { on: item/prueba, measure: water, value: { n: "[##]" }, unit: L, grade: typical, source: s-a }')
    const report = check(ds)
    expect(report.items.prueba.missing).toContainEqual(expect.objectContaining({ field: 'value' }))
    const b = compileItem(ds, report.items.prueba)
    expect(b.took).toContain('item/categoria:water')
    expect(b.took).not.toContain('item/prueba:water')
  })

  it('takes nothing from a category still waiting for its own figure', () => {
    const ds = withCategory(
      '  - { on: item/prueba, measure: water, value: { n: "[##]" }, unit: L, grade: typical, source: s-a }',
      '  - { on: item/categoria, measure: water, value: { n: "[##]" }, unit: L, grade: typical, source: s-a }',
    )
    const b = build(ds, 'prueba')
    expect(b.took).toContain('item/prueba:water')
    expect(b.took).not.toContain('item/categoria:water')
  })

  it('keeps the category’s claim ids, so its English applies', () => {
    const en = `"claim.item/categoria:land.would_need": { text: "Knowing where.", hash: "${hash12('Saber dónde.')}" }`
    const ds = loadFromFiles({
      ...registry,
      'items/prueba.yaml': fixtureItem({ kindOf: 'categoria', claims: '  []' }),
      'items/categoria.yaml': categoryFile('  - { on: item/categoria, measure: land, value: null, grade: unknown, would_need: Saber dónde. }'),
      'i18n/en.yaml': en,
    })
    const b = build(ds, 'prueba')
    expect(b.claims['item/categoria:land'].wouldNeed).toEqual({ es: 'Saber dónde.', en: 'Knowing where.' })
  })

  it('builds a category made anywhere, with its place an explicit Unknown', () => {
    const report = check(withCategory('  []'))
    expect(report.items.categoria.missing).toEqual([])
    const b = build(withCategory('  []'), 'categoria')
    expect(b.routes).toEqual({})
  })

  it('stops a real item from reaching an invented source through its category', () => {
    const ds = withCategory('  []', '  - { on: item/categoria, measure: water, value: { n: 9 }, unit: L, grade: typical, source: s-fake }')
    expect(messages(ds)).toContain('items/prueba.yaml item.sample: a real item reaches the fictional source "s-fake"')
  })

  it('refuses kind_of pointing at an item that is not a category', () => {
    expect(messages(withCategory('  []', categoryClaims, 'product'))).toContain(
      'items/prueba.yaml item.kind_of: "categoria" is not a category item',
    )
  })
})

describe('failures', () => {
  it('names the file and path of a reference that does not exist', () => {
    expect(messages(fixture({ madeBy: 'no-existe' }))).toContain(
      'items/prueba.yaml nodes.producto.made_by: unknown step "no-existe"',
    )
  })

  it('stops a real item from reaching an invented company', () => {
    expect(messages(fixture({ operator: 'org-fake' }))).toContain(
      'items/prueba.yaml item.sample: a real item reaches the fictional organisation "org-fake"',
    )
  })

  it('needs a variant on each item when a product has several', () => {
    const twin = loadFromFiles({
      ...registry,
      'items/prueba.yaml': fixtureItem(),
      'items/gemela.yaml': `
item: { id: gemela, product: prueba, variant: Hecha en B, kind: product, sample: false, status: draft, map: cr, per: unidad, root: gemelo }
nodes:
  gemelo: { name: Producto, form: solid }
`,
    })
    expect(messages(twin)).toContain('items/prueba.yaml item.variant: product "prueba" has 2 items; each needs a variant')
    expect(messages(twin).filter((m) => m.includes('gemela'))).toEqual([])
  })

  it('lets a sample use an invented company', () => {
    expect(messages(fixture({ operator: 'org-fake', sample: true }))).toEqual([])
  })

  it('refuses a chain that loops back on itself', () => {
    const loop = `    inputs:
      - n: 1
        node: producto
        contains: { grade: documented, source: s-a }
        origin: { grade: documented, source: s-a }`
    expect(messages(fixture({ originInputs: loop })).some((m) => m.includes('loops back'))).toBe(true)
  })

  it('requires a reason on an unknown claim', () => {
    const ds = fixture({ claims: '  - { on: item/prueba, measure: water, value: null, grade: unknown }' })
    expect(messages(ds)).toContain('items/prueba.yaml claims[0]: an unknown claim needs a reason or would_need')
  })

  it('refuses a calculated measure written by hand', () => {
    const ds = fixture({
      claims: '  - { on: item/prueba, measure: distance, value: { n: 5 }, unit: km, grade: modelled, source: s-a }',
    })
    expect(messages(ds).some((m) => m.includes('calculated by the compiler'))).toBe(true)
  })

  it('reports a misspelt key instead of ignoring it', () => {
    const ds = loadFromFiles({ ...registry, 'items/x.yaml': 'nodes:\n  a: { name: A, form: solid, mde_by: b }\n' })
    expect(check(ds).errors.some((e) => e.file === 'items/x.yaml' && e.message.includes('mde_by'))).toBe(true)
  })
})
