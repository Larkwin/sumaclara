// The exploded drawing of one level, built from its parts. Labels are HTML
// buttons over the SVG; leader lines show the origin claim's grade: solid
// for proven, dashed for not proven, a cut for unknown.
import type { Bundle } from '../bundle/types.ts'
import { gradeWord, t, tf, type Locale } from '../i18n/index.ts'
import { Glyph } from './glyphs.tsx'
import { AXIS, GLYPH_HALF_WIDTH, H, LABEL_X, layout, leader, W } from './layout.ts'
import type { Level } from './model.ts'

export function MadeOf(props: {
  bundle: Bundle
  level: Level
  locale: Locale
  selected?: number
  onPick: (n: number) => void
}) {
  const { bundle, level, locale, selected, onPick } = props
  const placed = layout(level.parts)
  const self = bundle.nodes[level.node]
  const alt = tf(locale, 'drawing.alt', {
    name: level.title,
    parts: placed.map((p) => p.name).join(', '),
  })

  return (
    <div className="stage-made">
      <svg className="drw" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={alt}>
        <line className="c" x1={AXIS} y1="8" x2={AXIS} y2={H - 8} />
        {placed.map((p) => (
          <g key={p.n} className="ex" style={{ ['--dy' as string]: `${420 - p.y}px` }}>
            <Glyph form={p.form} drawing={p.drawing} x={AXIS} y={p.y} scale={p.scale} />
          </g>
        ))}
        <Glyph form={self.form} drawing={self.drawing} x={AXIS} y={420} scale={0.9} />
        <g className="late">
          {placed.map((p) => (
            <g key={p.n}>
              <circle className="d" cx={AXIS + GLYPH_HALF_WIDTH * p.scale + 6} cy={p.y} r="2.5" />
              <path className={`leader ${p.line}`} d={leader(p)} />
            </g>
          ))}
        </g>
      </svg>
      {placed.map((p) => (
        <button
          key={p.n}
          type="button"
          className={`part-label late${selected === p.n ? ' on' : ''}`}
          style={{ left: `${(LABEL_X / W) * 100}%`, top: `${((p.y - 20) / H) * 100}%` }}
          aria-pressed={selected === p.n}
          aria-label={tf(locale, p.opens ? 'drawing.lookInside' : 'drawing.part', {
            name: p.name,
            grade: gradeWord(locale, p.grade),
          })}
          onClick={() => onPick(p.n)}
        >
          {p.name}
          {p.opens && (
            <span className="part-more" aria-hidden="true">
              ›
            </span>
          )}
        </button>
      ))}
      <p className="not-to-scale">{t(locale, 'drawing.notToScale')}</p>
    </div>
  )
}
