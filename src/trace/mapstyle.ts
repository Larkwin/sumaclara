// Line styles on the route maps, from the same stop list the words show.
import type { StopView } from './model.ts'

/** A line between two drawn stops is solid only if every segment it covers is. */
export function legStyle(stops: StopView[], from: number, to: number): 'solid' | 'dashed' {
  for (let i = from + 1; i <= to; i++) if (stops[i].arrive !== 'solid') return 'dashed'
  return 'solid'
}
