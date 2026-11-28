// Where the record stops: a finding, never an error. The line arrives from the
// last known level and is cut by a break line; beyond it, faint outlines only.
import { t, tf, type Locale } from '../i18n/index.ts'
import type { Level } from './model.ts'

export function TrailEnd({ level, from, locale }: { level: Level; from: string; locale: Locale }) {
  const beyond = level.endPlace || t(locale, 'end.beyond')
  return (
    <div className="stage-end">
      <svg
        className="drw"
        viewBox="0 0 390 260"
        role="img"
        aria-label={`${t(locale, 'end.title')} ${from} → ${beyond}`}
      >
        <path className="leader solid draw" pathLength={1} d="M24 130 H170" />
        <circle className="d" cx="24" cy="130" r="6" />
        <text className="svg-label" x="24" y="164">
          {from}
        </text>
        <path className="leader break late" d="M170 130 L180 112 L194 148 L204 130" />
        <g className="faint late">
          <path d="M220 210 Q260 120 300 170 Q336 100 380 180" />
          <path d="M236 226 Q270 160 306 194 Q342 146 380 206" />
          <path d="M252 242 Q282 200 314 218 Q348 186 380 232" />
        </g>
        <text className="svg-label late" x="250" y="84">
          {beyond}
        </text>
      </svg>
      <div className="end-text">
        <h2>{t(locale, 'end.title')}</h2>
        {level.reason && <p>{level.reason}</p>}
        {level.wouldNeed && <p className="small">{tf(locale, 'peek.wouldNeed', { text: level.wouldNeed })}</p>}
      </div>
    </div>
  )
}
