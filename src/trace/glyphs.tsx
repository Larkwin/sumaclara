// Line drawings for parts, drawn by hand (models draw nothing here; decided
// 28 November). A part's drawing is chosen as the design doc says: its own
// library drawing if the data names one (`drawing`), else the generic drawing
// for its form. Each is drawn in a 100 x 100 box centred on 0,0, inside
// x ±46 (the leader line starts there), and styled by class only (l line,
// f filled shape, d dots), so the theme sets every colour.
import type { ReactElement } from 'react'
import type { Drawing, Form } from '../bundle/types.ts'

/** One per form, so every part has a drawing. */
const generic: Record<Form, ReactElement> = {
  liquid: (
    <>
      <ellipse className="f" cx="0" cy="0" rx="45" ry="13" />
      <path className="l" d="M-42 0 q10.5 -6 21 0 t21 0 t21 0 t21 0" />
    </>
  ),
  powder: (
    <>
      <path className="f" d="M-45 16 Q0 -34 45 16" />
      <ellipse className="f" cx="0" cy="16" rx="45" ry="10" />
      <g className="d">
        <circle cx="-18" cy="0" r="1.8" />
        <circle cx="-4" cy="-9" r="1.8" />
        <circle cx="12" cy="-4" r="1.8" />
        <circle cx="24" cy="6" r="1.8" />
        <circle cx="-28" cy="10" r="1.8" />
        <circle cx="4" cy="6" r="1.8" />
      </g>
    </>
  ),
  // A heap of cereal-like kernels, any grain.
  grains: (
    <>
      {[
        [-30, 22, -20],
        [-15, 24, 15],
        [0, 22, -10],
        [15, 24, 20],
        [30, 22, -15],
        [-22, 10, 25],
        [-7, 11, -20],
        [8, 10, 15],
        [23, 11, -25],
        [-14, -2, -15],
        [1, -2, 20],
        [16, -1, -10],
        [-6, -14, 10],
        [9, -13, -20],
      ].map(([x, y, r]) => (
        <ellipse key={`${x},${y}`} className="f" cx={x} cy={y} rx="8" ry="4.2" transform={`rotate(${r} ${x} ${y})`} />
      ))}
    </>
  ),
  container: (
    <>
      <path className="f" d="M-40 -24 L-32 28 Q0 40 32 28 L40 -24" />
      <ellipse className="f" cx="0" cy="-24" rx="40" ry="10" />
    </>
  ),
  energy: <polygon className="f" points="6,-46 -20,4 -2,4 -10,46 22,-8 4,-8 14,-46" />,
  sheet: (
    <>
      <path className="f" d="M-46 10 L-24 -10 L46 -10 L24 10 Z" />
      <path className="l" d="M-46 10 L-46 16 L24 16 L46 -4 L46 -10" />
    </>
  ),
  solid: <polygon className="f" points="-40,20 -30,-14 -6,-30 24,-22 42,4 30,26 -10,30" />,
  cell: (
    <>
      <path className="f" d="M-28 -34 V34 A28 8 0 0 0 28 34 V-34" />
      <ellipse className="f" cx="0" cy="-34" rx="28" ry="8" />
      <path className="f" d="M-8 -36 V-44 H8 V-36" />
    </>
  ),
  fruit: (
    <>
      <circle className="f" cx="0" cy="6" r="32" />
      <path className="l" d="M0 -26 Q4 -40 16 -44" />
      <path className="f" d="M4 -34 Q20 -46 30 -36 Q18 -28 4 -34 Z" />
    </>
  ),
  gas: (
    <path
      className="f"
      d="M-36 20 Q-48 20 -46 6 Q-44 -8 -30 -6 Q-28 -26 -8 -24 Q4 -38 20 -26 Q38 -28 38 -8 Q50 -4 46 10 Q44 22 30 20 Z"
    />
  ),
  service: <rect className="l dashed" x="-40" y="-28" width="80" height="56" rx="4" />,
  // A plain crate (the design doc's generic for anything else).
  other: (
    <>
      <rect className="f" x="-38" y="-26" width="76" height="52" rx="2" />
      <path className="l" d="M-38 -9 H38 M-38 9 H38" />
    </>
  ),
}

/** Named drawings for parts their form's generic drawing doesn't fit. */
const library: Record<Drawing, ReactElement> = {
  // Two coffee beans, each with its crease.
  'coffee-beans': (
    <>
      <ellipse className="f" cx="-16" cy="0" rx="20" ry="28" transform="rotate(-20 -16 0)" />
      <path className="l" d="M-22 -24 Q-10 0 -12 24" />
      <ellipse className="f" cx="20" cy="4" rx="20" ry="28" transform="rotate(18 20 4)" />
      <path className="l" d="M16 -20 Q28 4 26 30" />
    </>
  ),
  // Round pellets in a heap: fertiliser and the like.
  granules: (
    <>
      {[
        [-30, 22],
        [-15, 24],
        [0, 22],
        [15, 24],
        [30, 22],
        [-22, 10],
        [-7, 11],
        [8, 10],
        [23, 11],
        [-14, -2],
        [1, -2],
        [16, -1],
        [-6, -14],
        [9, -13],
        [2, -25],
      ].map(([x, y]) => (
        <circle key={`${x},${y}`} className="f" cx={x} cy={y} r="6.5" />
      ))}
    </>
  ),
  // Refined metal: three rounded briquettes.
  briquettes: (
    <>
      <rect className="f" x="-42" y="4" width="40" height="22" rx="9" />
      <rect className="f" x="2" y="4" width="40" height="22" rx="9" />
      <rect className="f" x="-20" y="-20" width="40" height="22" rx="9" />
      <path className="l" d="M-34 10 H-12 M10 10 H32 M-12 -14 H10" />
    </>
  ),
  bottle: (
    <>
      <path
        className="f"
        d="M-7 -46 H7 V-30 Q7 -22 15 -15 Q21 -9 21 1 V40 Q21 46 15 46 H-15 Q-21 46 -21 40 V1 Q-21 -9 -15 -15 Q-7 -22 -7 -30 Z"
      />
      <path className="l" d="M-21 6 H21 M-21 28 H21 M-7 -40 H7" />
    </>
  ),
  // A cardboard box, taped across the top.
  box: (
    <>
      <path className="f" d="M-42 -8 L2 6 L2 42 L-42 28 Z" />
      <path className="f" d="M2 6 L42 -8 L42 28 L2 42 Z" />
      <path className="f" d="M-42 -8 L-2 -22 L42 -8 L2 6 Z" />
      <path className="l" d="M-20 -15 L22 -1" />
    </>
  ),
  // A pouch with a one-way valve, as coffee comes in.
  bag: (
    <>
      <path className="f" d="M-28 -42 H28 L32 -34 V36 Q32 44 24 44 H-24 Q-32 44 -32 36 V-34 Z" />
      <path className="l" d="M-32 -32 H32" />
      <circle className="l" cx="0" cy="-14" r="6" />
      <circle className="d" cx="0" cy="-14" r="1.8" />
    </>
  ),
  // An open steel can, as a battery's case is before it is filled.
  can: (
    <>
      <path className="f" d="M-32 -26 V30 A32 9 0 0 0 32 30 V-26" />
      <ellipse className="f" cx="0" cy="-26" rx="32" ry="9" />
      <ellipse className="l" cx="0" cy="-26" rx="25" ry="5.5" />
    </>
  ),
  pineapple: (
    <>
      <ellipse className="f" cx="0" cy="14" rx="24" ry="32" />
      <path className="l" d="M-22 4 L6 44 M-13 -10 L20 30 M4 -16 L22 4 M22 4 L-6 44 M13 -10 L-20 30 M-4 -16 L-22 4" />
      <path className="f" d="M-5 -17 Q-20 -28 -20 -44 Q-8 -32 -2 -22 Q0 -36 0 -46 Q2 -36 2 -22 Q8 -32 20 -44 Q20 -28 5 -17 Z" />
    </>
  ),
  // A young plant: a sucker or shoot, ready to set out.
  shoot: (
    <>
      <path className="f" d="M-3 40 Q-28 16 -40 -16 Q-14 2 0 30 Z" />
      <path className="f" d="M3 40 Q28 12 40 -22 Q16 -2 0 30 Z" />
      <path className="f" d="M-4 40 Q-10 -8 0 -44 Q10 -8 4 40 Z" />
      <path className="l" d="M-22 42 H22" />
    </>
  ),
  // A hop cone, its scales overlapping.
  'hop-cone': (
    <>
      <path className="f" d="M0 -36 Q22 -26 22 0 Q20 28 0 44 Q-20 28 -22 0 Q-22 -26 0 -36 Z" />
      <path className="l" d="M-17 -16 Q-8 -8 0 -16 Q8 -8 17 -16 M-21 2 Q-10 10 0 2 Q10 10 21 2 M-16 22 Q-8 30 0 22 Q8 30 16 22" />
      <path className="l" d="M0 -36 Q4 -42 12 -46" />
    </>
  ),
  // Heat from burning fuel, as in a roaster.
  flame: (
    <>
      <path
        className="f"
        d="M0 -44 Q18 -22 16 2 Q24 -4 24 -16 Q38 6 30 26 Q22 44 0 44 Q-22 44 -30 26 Q-36 8 -22 -8 Q-20 6 -12 10 Q-18 -16 0 -44 Z"
      />
      <path className="l" d="M0 40 Q-12 36 -10 22 Q-8 12 0 4 Q2 16 8 20 Q12 32 0 40 Z" />
    </>
  ),
}

export function Glyph({ form, drawing, x, y, scale }: { form: Form; drawing?: Drawing; x: number; y: number; scale: number }) {
  const shape = (drawing && library[drawing]) ?? generic[form] ?? generic.other
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>{shape}</g>
}
