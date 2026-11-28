// Base maps and routes drawn on them: places land on the right coastline, every
// drawn point sits inside its frame, and legs skip stops that can't be placed.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { geoBounds, geoContains } from 'd3-geo'
import type { FeatureCollection } from 'geojson'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import { describe, expect, it } from 'vitest'
import type { BPlace, Stop } from '../../src/bundle/types.ts'
import type { BaseMap } from '../../src/maps/types.ts'
import { check } from './check.ts'
import { compileItem } from './compile.ts'
import { projectionFor } from './geo.ts'
import { loadDir } from './load.ts'
import { routeGeo } from './routemap.ts'

const root = fileURLToPath(new URL('../..', import.meta.url))
const cr = JSON.parse(readFileSync(`${root}/src/maps/cr@1.json`, 'utf8')) as BaseMap
const world = JSON.parse(readFileSync(`${root}/src/maps/world@1.json`, 'utf8')) as BaseMap

function country(source: string, id: string) {
  const topo = JSON.parse(readFileSync(`${root}/node_modules/world-atlas/${source}.json`, 'utf8')) as Topology
  const fc = feature(topo, topo.objects.countries as GeometryCollection) as FeatureCollection
  return fc.features.find((f) => f.id === id)!
}

/** The projected bounding box of a country, from its lon/lat bounds' corners and edges. */
function projectedBox(map: BaseMap, id: string, source: string) {
  const p = projectionFor(map)
  const [[w, s], [e, n]] = geoBounds(country(source, id))
  const pts = [] as [number, number][]
  for (let i = 0; i <= 10; i++)
    for (let j = 0; j <= 10; j++) pts.push(p([w + ((e - w) * i) / 10, s + ((n - s) * j) / 10])!)
  return {
    x0: Math.min(...pts.map((q) => q[0])),
    x1: Math.max(...pts.map((q) => q[0])),
    y0: Math.min(...pts.map((q) => q[1])),
    y1: Math.max(...pts.map((q) => q[1])),
  }
}

const inside = (pt: [number, number], b: { x0: number; x1: number; y0: number; y1: number }) =>
  pt[0] >= b.x0 && pt[0] <= b.x1 && pt[1] >= b.y0 && pt[1] <= b.y1

describe('base maps', () => {
  it('puts San José and Puerto Caldera inside Costa Rica, and Ulsan inside Korea', () => {
    const crBox = projectedBox(cr, '188', 'countries-10m')
    const toCr = projectionFor(cr)
    // San José is inland; Puerto Caldera sits on the waterline, so only its box is checked.
    expect(geoContains(country('countries-10m', '188'), [-84.08, 9.93])).toBe(true)
    for (const at of [[-84.08, 9.93], [-84.72, 9.91]] as [number, number][]) expect(inside(toCr(at)!, crBox)).toBe(true)
    const krBox = projectedBox(world, '410', 'countries-110m')
    expect(inside(projectionFor(world)([129.31, 35.54])!, krBox)).toBe(true)
  })

  it('records how many units make the scale bar, close to the true 50 km', () => {
    expect(cr.scaleBar?.km).toBe(50)
    // About 340 km of Costa Rica, west to east, across most of 390 units.
    expect(cr.scaleBar!.units).toBeGreaterThan(40)
    expect(cr.scaleBar!.units).toBeLessThan(70)
  })
})

describe('routes on the map', () => {
  const ds = loadDir(`${root}/data`)
  const report = check(ds)
  const battery = compileItem(ds, report.items['bateria-marca-aa'])
  const coffee = compileItem(ds, report.items['cafe-tarrazu-taza'])

  it('gives every route of both items its geometry, with every point inside the frame', () => {
    for (const [b, map] of [[battery, world], [coffee, cr]] as const) {
      expect(b.mapVersion).toBe(map.version)
      for (const route of Object.values(b.routes)) {
        expect(route.geo!.at).toHaveLength(route.stops.length)
        for (const pt of route.geo!.at) {
          if (!pt) continue
          expect(pt[0]).toBeGreaterThanOrEqual(0)
          expect(pt[0]).toBeLessThanOrEqual(map.frame[0])
          expect(pt[1]).toBeGreaterThanOrEqual(0)
          expect(pt[1]).toBeLessThanOrEqual(map.frame[1])
        }
        for (const leg of route.geo!.legs) {
          expect(route.geo!.at[leg.to]).not.toBeNull()
          expect(leg.from).toBeLessThan(leg.to)
        }
      }
    }
  })

  it('crops the world map around the stops, at the display shape', () => {
    const [x, y, w, h] = battery.view!
    expect(w / h).toBeCloseTo(world.display[0] / world.display[1], 2)
    expect(x).toBeGreaterThanOrEqual(0)
    expect(x + w).toBeLessThanOrEqual(world.frame[0] + 0.1)
    expect(y + h).toBeLessThanOrEqual(world.frame[1] + 0.1)
    for (const route of Object.values(battery.routes))
      for (const pt of route.geo!.at) if (pt) expect(inside(pt, { x0: x, x1: x + w, y0: y, y1: y + h })).toBe(true)
    expect(coffee.view).toEqual([0, 0, 390, 360])
  })

  it('leaves an unknown origin off the map, with no line into the first known stop', () => {
    const geo = battery.routes['metales-catodo'].geo!
    expect(geo.at[0]).toBeNull()
    expect(geo.legs.some((l) => l.to === 1)).toBe(false)
  })

  it('draws past stops with no coordinates yet: Los Santos to San José skips the mills', () => {
    const geo = coffee.routes['cafe-molido'].geo!
    expect(geo.at.map((p) => p !== null)).toEqual([true, false, false, true, true])
    expect(geo.legs.map((l) => [l.from, l.to])).toEqual([[0, 3]])
  })

  it('brings a leg from beyond a regional map in at its edge, with its length', () => {
    const places: Record<string, BPlace> = {
      managua: { kind: 'site', iso2: 'NI', lat: 12.13, lon: -86.25, precision: 'approx' },
      sj: { kind: 'site', iso2: 'CR', lat: 9.93, lon: -84.08, precision: 'approx' },
    }
    const stop = (place: string): Stop => ({ refs: [], place, grade: 'typical', orgs: [], via: false, unknownPlace: false, missingPlace: false })
    const geo = routeGeo(cr, projectionFor(cr), [stop('managua'), stop('sj')], places)
    expect(geo.at[0]).toBeNull()
    const leg = geo.legs[0]
    expect(leg.enters).toBeDefined()
    const { x, y, km } = leg.enters!
    expect(Math.min(x, y, cr.frame[0] - x, cr.frame[1] - y)).toBeLessThan(0.5)
    expect(km).toBeGreaterThan(300)
    expect(km).toBeLessThan(380)
  })
})
