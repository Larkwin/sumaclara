// Projections and paths shared by the base-map generator (tools/maps.ts) and
// the compiler, so a route lands on the coastline it was drawn against.
import { geoEqualEarth, geoPath, geoTransverseMercator, type GeoContext, type GeoPermissibleObjects, type GeoProjection } from 'd3-geo'
import type { BaseMap } from '../../src/maps/types.ts'
import type { MapIn } from './schema.ts'

export function baseProjection(type: MapIn['projection'], rotate: [number, number]): GeoProjection {
  const p = type === 'equal-earth' ? geoEqualEarth() : geoTransverseMercator()
  return p.rotate(rotate).precision(0.1)
}

/** The projection a generated base map was drawn with. */
export function projectionFor(map: BaseMap): GeoProjection {
  const p = baseProjection(map.projection.type, map.projection.rotate)
    .scale(map.projection.scale)
    .translate(map.projection.translate)
  if (map.projection.clip) p.clipExtent([[0, 0], map.frame])
  return p
}

type Ring = [number, number][]

/** Rings of a projected object, as d3 draws them (clipped and resampled). */
export function projectRings(projection: GeoProjection, object: GeoPermissibleObjects): Ring[] {
  const rings: Ring[] = []
  let ring: Ring = []
  const context: GeoContext = {
    moveTo(x: number, y: number) {
      if (ring.length) rings.push(ring)
      ring = [[x, y]]
    },
    lineTo(x: number, y: number) {
      ring.push([x, y])
    },
    closePath() {
      if (ring.length) ring.push(ring[0])
      rings.push(ring)
      ring = []
    },
    arc() {},
    beginPath() {},
  }
  geoPath(projection, context)(object)
  if (ring.length) rings.push(ring)
  return rings
}

/** Douglas–Peucker: drop points closer than `tolerance` to the line they sit on. */
export function simplify(points: Ring, tolerance: number): Ring {
  if (points.length < 3) return points
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack: [number, number][] = [[0, points.length - 1]]
  const t2 = tolerance * tolerance
  while (stack.length) {
    const [a, b] = stack.pop()!
    const [ax, ay] = points[a]
    const [bx, by] = points[b]
    const dx = bx - ax
    const dy = by - ay
    const len2 = dx * dx + dy * dy
    let worst = -1
    let worstD = t2
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i]
      let d: number
      if (len2 === 0) d = (px - ax) ** 2 + (py - ay) ** 2
      else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
        d = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2
      }
      if (d > worstD) {
        worst = i
        worstD = d
      }
    }
    if (worst > 0) {
      keep[worst] = 1
      stack.push([a, worst], [worst, b])
    }
  }
  return points.filter((_, i) => keep[i])
}

const round = (n: number) => Math.round(n * 10) / 10

function area(ring: Ring): number {
  let s = 0
  for (let i = 1; i < ring.length; i++) s += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1]
  return Math.abs(s / 2)
}

/** An SVG path from rings: simplified, rounded to 0.1, and without slivers smaller than `minArea`. */
export function toPath(rings: Ring[], tolerance = 0.4, minArea = 0): string {
  const parts: string[] = []
  for (const ring of rings) {
    const closed = ring.length > 2 && ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1]
    if (closed && minArea && area(ring) < minArea) continue
    const pts = simplify(ring, tolerance).map(([x, y]) => [round(x), round(y)])
    const dedup = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1])
    if (dedup.length < 2) continue
    parts.push('M' + dedup.map(([x, y]) => `${x},${y}`).join('L') + (closed ? 'Z' : ''))
  }
  return parts.join('')
}

/** Project a lon/lat point; null if it falls outside a clipped map's frame. */
export function projectPoint(map: BaseMap, projection: GeoProjection, lonLat: [number, number]): [number, number] | null {
  const p = projection(lonLat)
  if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null
  const [w, h] = map.frame
  if (map.projection.clip && (p[0] < 0 || p[0] > w || p[1] < 0 || p[1] > h)) return null
  return [round(p[0]), round(p[1])]
}
