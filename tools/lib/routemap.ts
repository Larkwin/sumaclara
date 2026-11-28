// Routes drawn on a base map: where each stop sits, a great-circle line between
// consecutive stops that can be placed, and an entry arrow for a leg that
// starts beyond a regional map's edge. Line styles are left to the app, which
// takes them from the same stop list it shows as words.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { geoDistance, type GeoProjection } from 'd3-geo'
import type { BPlace, RouteGeo, Stop } from '../../src/bundle/types.ts'
import type { BaseMap } from '../../src/maps/types.ts'
import { projectPoint, projectRings, toPath } from './geo.ts'

const EARTH_KM = 6371

export function loadBaseMap(root: string, id: string, version: number): BaseMap {
  const file = join(root, 'src/maps', `${id}@${version}.json`)
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as BaseMap
  } catch {
    throw new Error(`no base map ${id}@${version}: run npm run maps`)
  }
}

/** Where a place is, if it can be drawn on this map. A whole country isn't a point on a regional map. */
function lonLat(map: BaseMap, place: BPlace | undefined): [number, number] | undefined {
  if (!place || place.lat === undefined || place.lon === undefined) return undefined
  if (map.projection.clip && place.kind === 'country') return undefined
  return [place.lon, place.lat]
}

export function routeGeo(map: BaseMap, projection: GeoProjection, stops: Stop[], places: Record<string, BPlace>): RouteGeo {
  const coords = stops.map((s) => (s.place ? lonLat(map, places[s.place]) : undefined))
  const at = coords.map((c) => (c ? projectPoint(map, projection, c) : null))
  const legs: RouteGeo['legs'] = []
  let prev: number | undefined
  for (let j = 0; j < stops.length; j++) {
    const c = coords[j]
    if (!c) continue
    if (prev !== undefined && at[j]) {
      const a = coords[prev]!
      const same = a[0] === c[0] && a[1] === c[1]
      const rings = same ? [] : projectRings(projection, { type: 'LineString', coordinates: [a, c] })
      const d = toPath(rings, 0.2)
      if (d) {
        const leg: RouteGeo['legs'][number] = { from: prev, to: j, d }
        if (!at[prev]) {
          // The leg starts off the map: an arrow where it crosses the edge.
          const [p0, p1] = [rings[0][0], rings[0][Math.min(1, rings[0].length - 1)]]
          leg.enters = {
            x: Math.round(p0[0] * 10) / 10,
            y: Math.round(p0[1] * 10) / 10,
            angle: Math.round((Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180) / Math.PI),
            km: Math.round(geoDistance(a, c) * EARTH_KM),
          }
        }
        legs.push(leg)
      }
    }
    prev = j
  }
  return { at, legs }
}

/**
 * The part of a cropped map a trace shows: every placed stop of every route,
 * with a margin, at the display's proportions, kept inside the drawing.
 */
export function viewFor(map: BaseMap, routes: RouteGeo[]): [number, number, number, number] {
  const [fw, fh] = map.frame
  if (!map.crop) return [0, 0, fw, fh]
  const pts = routes.flatMap((r) => r.at.filter((p): p is [number, number] => p !== null))
  if (!pts.length) return [0, 0, fw, fh]
  let x0 = Math.min(...pts.map((p) => p[0]))
  let x1 = Math.max(...pts.map((p) => p[0]))
  let y0 = Math.min(...pts.map((p) => p[1]))
  let y1 = Math.max(...pts.map((p) => p[1]))
  const pad = Math.max(x1 - x0, y1 - y0) * 0.12 + 24
  x0 -= pad
  x1 += pad
  y0 -= pad
  y1 += pad
  const [dw, dh] = map.display
  const aspect = dw / dh
  let w = x1 - x0
  let h = y1 - y0
  if (w / h < aspect) w = h * aspect
  else h = w / aspect
  w = Math.min(w, fw)
  h = Math.min(h, fh)
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const x = Math.max(0, Math.min(fw - w, cx - w / 2))
  const y = Math.max(0, Math.min(fh - h, cy - h / 2))
  const r = (n: number) => Math.round(n * 10) / 10
  return [r(x), r(y), r(w), r(h)]
}

