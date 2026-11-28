// Stand-in line drawings, one per form: the generic set from the design doc.
// The generated library replaces these; the layout around them stays.
// Each glyph is drawn in a 100 x 100 box centred on 0,0 and styled by class
// only (l line, f filled shape, d dots), so the theme sets every colour.
import type { ReactElement } from 'react'
import type { Form } from '../bundle/types.ts'

const shapes: Record<Form, ReactElement> = {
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
  grains: (
    <>
      <ellipse className="f" cx="-16" cy="0" rx="20" ry="28" transform="rotate(-20 -16 0)" />
      <path className="l" d="M-22 -24 Q-10 0 -12 24" />
      <ellipse className="f" cx="20" cy="4" rx="20" ry="28" transform="rotate(18 20 4)" />
      <path className="l" d="M16 -20 Q28 4 26 30" />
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
  other: (
    <>
      <rect className="f" x="-36" y="-30" width="72" height="60" />
      <path className="l" d="M-36 -30 L36 30 M36 -30 L-36 30" />
    </>
  ),
}

export function Glyph({ form, x, y, scale }: { form: Form; x: number; y: number; scale: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>{shapes[form] ?? shapes.other}</g>
}
