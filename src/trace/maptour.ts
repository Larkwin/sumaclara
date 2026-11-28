// A tour of a wide route: the map flies along it a step at a time, drawing each
// leg and naming its stops, then pulls back to the whole route. Which routes get
// one depends on the geometry alone: two legs or more, and at least one step
// that zooms in well past the whole view. Pure functions; RouteMap plays them.
import type { RouteGeo } from '../bundle/types.ts'

export type View = [number, number, number, number]

export interface TourStep {
  /** Indices into the route's legs, in order. */
  legs: number[]
  /** Stops named while the camera rests on this step. */
  stops: number[]
  view: View
  start: number
  moveEnd: number
  end: number
}

export interface Tour {
  steps: TourStep[]
  full: View
  /** When the camera starts back out to the whole route, and when it gets there. */
  finalStart: number
  total: number
}

export interface TourFrame {
  view: View
  /** Legs fully drawn, counted from the first. */
  drawn: number
  /** The leg drawing now, and how far along it is (0 to 1). */
  drawing?: { leg: number; progress: number }
  /** The highest stop index whose marker shows. */
  markersUpTo: number
  /** Stops to label now; 'all' once the camera is back on the whole route. */
  labels: number[] | 'all'
  moving: boolean
  done: boolean
}

const START = 400
const MOVE = 900
const LEG = 550
const HOLD = 600
const FINAL = 1000
/** Steps never zoom in further than this share of the whole view's width. */
export const MIN_ZOOM = 0.3
/** Consecutive legs share a step while together they fit in this share of the whole view. */
const MERGE = 0.45
/** A tour is worth playing only if some step zooms in to under this share of the whole view. */
const WORTH = 0.55

function legPoints(geo: RouteGeo, leg: RouteGeo['legs'][number]): [number, number][] {
  const from = geo.at[leg.from] ?? (leg.enters ? ([leg.enters.x, leg.enters.y] as [number, number]) : null)
  return [from, geo.at[leg.to]].filter((p): p is [number, number] => p !== null)
}

/** A view around some points, at the whole view's proportions, no closer than MIN_ZOOM, no wider than the whole view, inside the frame. */
export function fitView(points: [number, number][], full: View, frame: [number, number]): View {
  const aspect = full[2] / full[3]
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  let w = Math.max(...xs) - Math.min(...xs)
  let h = Math.max(...ys) - Math.min(...ys)
  const pad = Math.max(w, h) * 0.25 + full[2] * 0.06
  w += pad * 2
  h += pad * 2
  if (w / h < aspect) w = h * aspect
  else h = w / aspect
  // A step as wide as the whole route just shows the whole route.
  if (w >= full[2]) return full
  if (w < full[2] * MIN_ZOOM) {
    w = full[2] * MIN_ZOOM
    h = w / aspect
  }
  w = Math.min(w, frame[0])
  h = Math.min(h, frame[1])
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2
  return [Math.max(0, Math.min(frame[0] - w, cx - w / 2)), Math.max(0, Math.min(frame[1] - h, cy - h / 2)), w, h]
}

export function planTour(geo: RouteGeo, full: View, frame: [number, number]): Tour | null {
  if (geo.legs.length < 2) return null
  const groups: { legs: number[]; pts: [number, number][] }[] = []
  geo.legs.forEach((leg, i) => {
    const pts = legPoints(geo, leg)
    const cur = groups.at(-1)
    if (cur && fitView([...cur.pts, ...pts], full, frame)[2] <= full[2] * MERGE) {
      cur.legs.push(i)
      cur.pts.push(...pts)
    } else groups.push({ legs: [i], pts })
  })
  const views = groups.map((g) => fitView(g.pts, full, frame))
  if (!views.some((v) => v[2] < full[2] * WORTH)) return null

  let t = START
  const steps = groups.map((g, k): TourStep => {
    const first = geo.legs[g.legs[0]]
    const stops = [...new Set([first.from, ...g.legs.map((i) => geo.legs[i].to)])].filter((i) => geo.at[i])
    const step = { legs: g.legs, stops, view: views[k], start: t, moveEnd: t + MOVE, end: t + MOVE + g.legs.length * LEG + HOLD }
    t = step.end
    return step
  })
  return { steps, full, finalStart: t, total: t + FINAL }
}

const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2)

/** Between two views: the centre slides, the size changes geometrically, so zooming feels even. */
export function between(a: View, b: View, p: number): View {
  const e = ease(Math.max(0, Math.min(1, p)))
  const w = a[2] * (b[2] / a[2]) ** e
  const h = a[3] * (b[3] / a[3]) ** e
  const cx = a[0] + a[2] / 2 + (b[0] + b[2] / 2 - (a[0] + a[2] / 2)) * e
  const cy = a[1] + a[3] / 2 + (b[1] + b[3] / 2 - (a[1] + a[3] / 2)) * e
  return [cx - w / 2, cy - h / 2, w, h]
}

export function tourFrame(tour: Tour, geo: RouteGeo, t: number): TourFrame {
  const firstStop = geo.legs[0].from
  if (t >= tour.total) return { view: tour.full, drawn: geo.legs.length, markersUpTo: Infinity, labels: 'all', moving: false, done: true }
  if (t >= tour.finalStart) {
    const last = tour.steps.at(-1)!
    const p = (t - tour.finalStart) / (tour.total - tour.finalStart)
    return { view: between(last.view, tour.full, p), drawn: geo.legs.length, markersUpTo: Infinity, labels: [], moving: true, done: false }
  }
  let k = tour.steps.findIndex((s) => t < s.end)
  if (k === -1) k = tour.steps.length - 1
  const step = tour.steps[k]
  const before = k === 0 ? tour.full : tour.steps[k - 1].view
  const drawnBefore = step.legs[0]
  if (t < step.moveEnd) {
    const p = (t - step.start) / (step.moveEnd - step.start)
    const upTo = drawnBefore > 0 ? geo.legs[drawnBefore - 1].to : firstStop
    return { view: between(before, step.view, p), drawn: drawnBefore, markersUpTo: upTo, labels: [], moving: true, done: false }
  }
  const into = (t - step.moveEnd) / LEG
  const n = Math.min(step.legs.length, Math.floor(into))
  const drawing = n < step.legs.length ? { leg: step.legs[n], progress: into - n } : undefined
  const reached = drawing ? geo.legs[drawing.leg].from : geo.legs[step.legs.at(-1)!].to
  return {
    view: step.view,
    drawn: drawnBefore + n,
    drawing,
    markersUpTo: Math.max(reached, drawing && drawing.progress > 0.95 ? geo.legs[drawing.leg].to : reached),
    labels: step.stops,
    moving: false,
    done: false,
  }
}
