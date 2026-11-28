// The map tour, planned from the real battery and coffee bundles.
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { check } from '../../tools/lib/check.ts'
import { compileItem } from '../../tools/lib/compile.ts'
import { loadDir } from '../../tools/lib/load.ts'
import type { Bundle } from '../bundle/types.ts'
import world from '../maps/world@1.json'
import cr from '../maps/cr@1.json'
import { MIN_ZOOM, between, planTour, tourFrame, type View } from './maptour.ts'

const ds = loadDir(fileURLToPath(new URL('../../data', import.meta.url)))
const report = check(ds)
const battery: Bundle = compileItem(ds, report.items['bateria-marca-aa'])
const coffee: Bundle = compileItem(ds, report.items['cafe-tarrazu-taza'])
const frameOf = (m: { frame: number[] }) => m.frame as [number, number]

const inside = (v: View, frame: [number, number]) => v[0] >= -0.01 && v[1] >= -0.01 && v[0] + v[2] <= frame[0] + 0.01 && v[1] + v[3] <= frame[1] + 0.01

describe('the map tour', () => {
  const geo = battery.routes['metales-catodo'].geo!
  const tour = planTour(geo, battery.view!, frameOf(world))!

  it('tours the cathode metals across the Pacific, every leg once and in order', () => {
    expect(tour).not.toBeNull()
    expect(tour.steps.flatMap((s) => s.legs)).toEqual(geo.legs.map((_, i) => i))
    expect(tour.steps.length).toBeGreaterThan(2)
    expect(tour.steps.length).toBeLessThan(geo.legs.length)
    // About ten seconds, end to end.
    expect(tour.total).toBeLessThan(13_000)
  })

  it('never zooms in past its limit, and keeps every view inside the map', () => {
    for (const s of tour.steps) {
      expect(s.view[2]).toBeGreaterThanOrEqual(battery.view![2] * MIN_ZOOM - 0.01)
      expect(inside(s.view, frameOf(world))).toBe(true)
    }
    for (let t = 0; t <= tour.total; t += 50) expect(inside(tourFrame(tour, geo, t).view, frameOf(world))).toBe(true)
  })

  it('starts and ends on the whole route, with every leg drawn and every label at the end', () => {
    expect(tourFrame(tour, geo, 0).view).toEqual(battery.view)
    const end = tourFrame(tour, geo, tour.total)
    expect(end.done).toBe(true)
    expect(end.view).toEqual(battery.view)
    expect(end.drawn).toBe(geo.legs.length)
    expect(end.labels).toBe('all')
  })

  it('hides labels while the camera moves, and names the step’s stops when it rests', () => {
    const s = tour.steps[1]
    expect(tourFrame(tour, geo, (s.start + s.moveEnd) / 2).labels).toEqual([])
    expect(tourFrame(tour, geo, s.moveEnd + 10).labels).toEqual(s.stops)
  })

  it('draws legs in order: none ahead of the step the camera is on', () => {
    let last = 0
    for (let t = 0; t <= tour.total; t += 25) {
      const f = tourFrame(tour, geo, t)
      expect(f.drawn).toBeGreaterThanOrEqual(last)
      last = f.drawn
    }
  })

  it('gives the coffee no tour: its one regional leg is already in view', () => {
    for (const route of Object.values(coffee.routes)) expect(planTour(route.geo!, coffee.view!, frameOf(cr))).toBeNull()
  })

  it('moves between views evenly from one to the other', () => {
    const a: View = [0, 0, 400, 300]
    const b: View = [100, 100, 100, 75]
    expect(between(a, b, 0)).toEqual(a)
    expect(between(a, b, 1).map((n) => Math.round(n))).toEqual(b)
  })
})
