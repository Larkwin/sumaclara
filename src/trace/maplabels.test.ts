import { describe, expect, it } from 'vitest'
import { groupStops, labelWidth, placeLabels } from './maplabels.ts'

describe('map labels', () => {
  it('merges stops closer than 24 px into one label, naming the first and counting the rest', () => {
    const groups = groupStops([
      { i: 0, x: 100, y: 100, name: 'Roaster in San José' },
      { i: 1, x: 110, y: 105, name: 'Café in San José' },
      { i: 2, x: 200, y: 200, name: 'Port of Manzanillo' },
      { i: 3, x: 300, y: 50, name: 'Battery plant' },
      { i: 4, x: 201, y: 201, name: 'Port of Manzanillo' },
    ])
    expect(groups.map((g) => [g.stops, g.text])).toEqual([
      [[0, 1], 'Roaster in San José +1'],
      [[2, 4], 'Port of Manzanillo'],
      [[3], 'Battery plant'],
    ])
  })

  it('puts a label to the right of its marker when there is room', () => {
    const [p] = placeLabels([{ stops: [0], x: 50, y: 100, text: 'Ontario' }], [390, 300])
    expect(p.left).toBe(60)
    expect(p.top).toBe(84)
  })

  it('tries the left when the right edge is too close, and stays inside the frame', () => {
    const [p] = placeLabels([{ stops: [0], x: 370, y: 100, text: 'Shop in San José' }], [390, 300])
    expect(p.left + p.width).toBeLessThanOrEqual(360)
    expect(p.left).toBeGreaterThanOrEqual(4)
  })

  it('never overlaps two labels, and leaves out one that fits nowhere', () => {
    const crowd = Array.from({ length: 12 }, (_, i) => ({ stops: [i], x: 180 + (i % 3) * 30, y: 140 + Math.floor(i / 3) * 30, text: 'A long stop name here' }))
    const placed = placeLabels(crowd, [390, 300])
    expect(placed.length).toBeLessThan(crowd.length)
    for (const a of placed)
      for (const b of placed)
        if (a !== b)
          expect(a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top).toBe(true)
  })

  it('keeps clear of buttons and text drawn over the map', () => {
    const [p] = placeLabels([{ stops: [0], x: 50, y: 250, text: 'Ontario' }], [390, 300], [{ left: 0, top: 260, width: 170, height: 40 }])
    expect(p.top + p.height).toBeLessThanOrEqual(256)
  })

  it('sizes labels generously for their text', () => {
    expect(labelWidth('Ontario')).toBeGreaterThan(70)
  })
})
