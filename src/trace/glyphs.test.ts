import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Glyph } from './glyphs.tsx'

const draw = (props: Parameters<typeof Glyph>[0]) => renderToStaticMarkup(createElement('svg', null, createElement(Glyph, props)))
const at = { x: 0, y: 0, scale: 1 }

describe('which drawing a part gets', () => {
  it('uses the drawing the data names, before its form', () => {
    expect(draw({ form: 'grains', drawing: 'coffee-beans', ...at })).toBe(draw({ form: 'other', drawing: 'coffee-beans', ...at }))
    expect(draw({ form: 'grains', drawing: 'coffee-beans', ...at })).not.toBe(draw({ form: 'grains', ...at }))
  })

  it('falls back to the generic drawing for the form', () => {
    expect(draw({ form: 'liquid', ...at })).toContain('<ellipse')
    expect(draw({ form: 'grains', ...at })).not.toBe(draw({ form: 'other', ...at }))
  })
})
