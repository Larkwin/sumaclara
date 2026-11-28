// Where each part sits in a level's drawing: the prototype's 390 x 480 stage,
// a dash-dot centre line, parts floating above the thing they make, labels in
// a column on the right. Spanish names run long, so the axis sits left.
import type { Part } from './model.ts'

/** Half the drawn width of a glyph at scale 1, for placing the leader's start. */
export const GLYPH_HALF_WIDTH = 46

export const W = 390
export const H = 480
export const AXIS = 120
export const LABEL_X = 196
const TOP = 24
const BOTTOM = 360
const MAX_SCALE = 0.8

export interface Placed extends Part {
  y: number
  scale: number
}

/** Even slots from top to bottom, balloon 1 at the top. */
export function layout(parts: Part[]): Placed[] {
  const slot = (BOTTOM - TOP) / Math.max(parts.length, 1)
  const scale = Math.min(MAX_SCALE, (slot - 16) / 100)
  return [...parts]
    .sort((a, b) => a.n - b.n)
    .map((p, i) => ({ ...p, y: Math.round(TOP + slot * (i + 0.5)), scale }))
}

export function leader(p: Placed): string {
  const x0 = AXIS + GLYPH_HALF_WIDTH * p.scale + 6
  const x1 = LABEL_X - 6
  if (p.line !== 'cut') return `M${x0} ${p.y} H${x1}`
  const m = Math.round((x0 + x1) / 2)
  return `M${x0} ${p.y} H${m - 6} L${m - 2} ${p.y - 7} L${m + 4} ${p.y + 7} L${m + 8} ${p.y} H${x1}`
}
