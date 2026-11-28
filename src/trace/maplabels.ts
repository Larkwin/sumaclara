// Where stop labels go on a route map, in the map's display pixels. Stops
// closer than 24 px share one label. Each label tries right, left, above, then
// below its marker, staying inside the frame and clear of other labels and
// markers. A stop whose label fits nowhere is still in the list under the map.

export interface StopPoint {
  /** Index of the stop in the route. */
  i: number
  x: number
  y: number
  name: string
}

export interface LabelGroup {
  stops: number[]
  x: number
  y: number
  text: string
}

export interface PlacedLabel extends LabelGroup {
  left: number
  top: number
  width: number
  height: number
}

const MERGE_PX = 24
const HEIGHT = 32
const GAP = 4
const MARKER = 7
const OFFSET = 10

/** Rough width of a label at 14 px Source Serif, with its padding. Generous, so text never clips. */
export function labelWidth(text: string): number {
  return Math.ceil(text.length * 7.4 + 26)
}

export function groupStops(points: StopPoint[]): LabelGroup[] {
  const groups: (LabelGroup & { names: string[] })[] = []
  for (const p of points) {
    const near = groups.find((g) => Math.hypot(g.x - p.x, g.y - p.y) < MERGE_PX)
    if (near) {
      near.stops.push(p.i)
      if (!near.names.includes(p.name)) near.names.push(p.name)
    } else groups.push({ stops: [p.i], x: p.x, y: p.y, text: '', names: [p.name] })
  }
  return groups.map(({ names, ...g }) => ({ ...g, text: names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0] }))
}

export type Box = { left: number; top: number; width: number; height: number }
const overlaps = (a: Box, b: Box) =>
  a.left < b.left + b.width + GAP &&
  b.left < a.left + a.width + GAP &&
  a.top < b.top + b.height + GAP &&
  b.top < a.top + a.height + GAP

/** Centred over the marker, slid sideways to stay inside the frame. */
const centred = (x: number, width: number, w: number) => Math.max(GAP, Math.min(w - GAP - width, x - width / 2))

/** Place labels; `avoid` holds other things drawn over the map, such as buttons and the credit. */
export function placeLabels(groups: LabelGroup[], size: [number, number], avoid: Box[] = []): PlacedLabel[] {
  const [w, h] = size
  const markers: Box[] = groups.map((g) => ({ left: g.x - MARKER, top: g.y - MARKER, width: MARKER * 2, height: MARKER * 2 }))
  const placed: PlacedLabel[] = []
  groups.forEach((g, gi) => {
    const width = labelWidth(g.text)
    const candidates: Box[] = [
      { left: g.x + OFFSET, top: g.y - HEIGHT / 2, width, height: HEIGHT },
      { left: g.x - OFFSET - width, top: g.y - HEIGHT / 2, width, height: HEIGHT },
      { left: centred(g.x, width, w), top: g.y - OFFSET - HEIGHT, width, height: HEIGHT },
      { left: centred(g.x, width, w), top: g.y + OFFSET, width, height: HEIGHT },
    ]
    const fits = candidates.find(
      (c) =>
        c.left >= GAP &&
        c.top >= GAP &&
        c.left + c.width <= w - GAP &&
        c.top + c.height <= h - GAP &&
        !placed.some((p) => overlaps(c, p)) &&
        !avoid.some((a) => overlaps(c, a)) &&
        !markers.some((m, mi) => mi !== gi && overlaps(c, m)),
    )
    if (fits) placed.push({ ...g, ...fits })
  })
  return placed
}
