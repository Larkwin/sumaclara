// npm run maps: draw each base map in data/registry/maps.yaml from Natural
// Earth outlines (the world-atlas package, public domain) into
// src/maps/<id>@<version>.json. Run it when a map's definition changes, and
// commit the output: builds and CI never redraw maps.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { geoGraticule } from 'd3-geo'
import type { Feature, FeatureCollection, Geometry, Polygon } from 'geojson'
import { feature, mesh } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import type { BaseMap, MapLabel } from '../src/maps/types.ts'
import { baseProjection, projectRings, toPath } from './lib/geo.ts'
import { loadDir } from './lib/load.ts'
import type { MapIn } from './lib/schema.ts'

const root = resolve(import.meta.dirname, '..')
const ds = loadDir(join(root, 'data'))
if (ds.issues.length) {
  for (const i of ds.issues) console.error(`✗ ${i.file} ${i.path}: ${i.message}`)
  process.exit(1)
}

/** A lon/lat box as a polygon with densified edges, so fitting follows the projection's curves. */
function box([[w, s], [e, n]]: [[number, number], [number, number]]): Feature<Polygon> {
  const steps = 16
  const ring: [number, number][] = []
  for (let i = 0; i <= steps; i++) ring.push([w + ((e - w) * i) / steps, s])
  for (let i = 1; i <= steps; i++) ring.push([e, s + ((n - s) * i) / steps])
  for (let i = 1; i <= steps; i++) ring.push([e - ((e - w) * i) / steps, n])
  for (let i = 1; i <= steps; i++) ring.push([w, n - ((n - s) * i) / steps])
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring.reverse()] } }
}

function draw(id: string, def: MapIn): BaseMap {
  const topo = JSON.parse(readFileSync(join(root, 'node_modules/world-atlas', `${def.source}.json`), 'utf8')) as Topology
  const countries = topo.objects.countries as GeometryCollection
  const all = (feature(topo, countries) as FeatureCollection<Geometry, { name: string }>).features

  const [w, h] = def.frame
  const projection = baseProjection(def.projection, def.rotate)
  if (def.fit === 'sphere') projection.fitSize([w, h], { type: 'Sphere' })
  else projection.fitExtent([[0, 0], [w, h]], box(def.fit))
  const clip = def.fit !== 'sphere'
  if (clip) projection.clipExtent([[0, 0], [w, h]])

  // A finer tolerance for the small regional map; the world is shown cropped and enlarged.
  const tolerance = clip ? 0.35 : 0.6
  const minArea = clip ? 0.5 : 1.5
  const home = all.filter((f) => f.id === def.home)
  const others = all.filter((f) => f.id !== def.home)
  const fc = (features: typeof all): FeatureCollection => ({ type: 'FeatureCollection', features })

  const lines = mesh(topo, countries)
  const map: BaseMap = {
    id,
    version: def.version,
    frame: def.frame,
    display: def.display ?? def.frame,
    projection: {
      type: def.projection,
      rotate: def.rotate,
      scale: Math.round(projection.scale() * 1000) / 1000,
      translate: projection.translate().map((n) => Math.round(n * 1000) / 1000) as [number, number],
      clip,
    },
    crop: def.crop,
    sea: clip ? `M0,0H${w}V${h}H0Z` : toPath(projectRings(projection, { type: 'Sphere' }), tolerance),
    land: toPath(projectRings(projection, fc(others)), tolerance, minArea),
    home: toPath(projectRings(projection, fc(home)), tolerance, minArea),
    lines: toPath(projectRings(projection, lines), tolerance),
    graticule: def.graticule
      ? toPath(projectRings(projection, geoGraticule().step([def.graticule, def.graticule])()), tolerance)
      : undefined,
    labels: def.labels.flatMap((l): MapLabel[] => {
      const p = projection(l.at)
      if (!p) return []
      const at = { x: Math.round(p[0] * 10) / 10, y: Math.round(p[1] * 10) / 10 }
      return 'country' in l ? [{ ...at, country: l.country }] : [{ ...at, sea: l.sea }]
    }),
    north: def.north,
  }

  if (def.scale_bar_km) {
    // How many frame units make the bar's length, at the frame's centre.
    const [lon, lat] = projection.invert!([w / 2, h / 2])!
    const dLon = def.scale_bar_km / (111.32 * Math.cos((lat * Math.PI) / 180))
    const a = projection([lon, lat])!
    const b = projection([lon + dLon, lat])!
    map.scaleBar = { km: def.scale_bar_km, units: Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 10) / 10 }
  }
  return map
}

for (const [id, entry] of Object.entries(ds.maps)) {
  const map = draw(id, entry)
  const file = join(root, 'src/maps', `${id}@${map.version}.json`)
  writeFileSync(file, JSON.stringify(map) + '\n')
  const kb = (Buffer.byteLength(JSON.stringify(map)) / 1024).toFixed(1)
  console.log(`  wrote src/maps/${id}@${map.version}.json (${kb} KB)`)
}
