// The journey lens: the chosen part's route on the map, then the same stops
// as words, each segment styled by the weaker of its two grades. A trace saved
// before maps (no route geometry) shows the words alone.
import { useEffect, useRef } from 'react'
import type { Bundle } from '../bundle/types.ts'
import { gradeWord, t, type Locale } from '../i18n/index.ts'
import { pick } from './format.ts'
import { stopsFor, type StopView } from './model.ts'
import { RouteMap } from './RouteMap.tsx'

function Mark({ kind }: { kind: StopView['mark'] }) {
  if (kind === 'exact') return <circle className="d" cx="16" cy="28" r="6" />
  if (kind === 'approx') return <circle className="f" cx="16" cy="28" r="6" />
  if (kind === 'area') return <ellipse className="l dashed" cx="16" cy="28" rx="10" ry="7" />
  return <circle className="l dashed" cx="16" cy="28" r="6" />
}

function Segment({ line, top }: { line: StopView['arrive']; top: boolean }) {
  if (!line) return null
  const [y0, y1] = top ? [0, 20] : [36, 56]
  if (line === 'cut') {
    const m = (y0 + y1) / 2
    return <path className="leader cut" d={`M16 ${y0} V${m - 5} L11 ${m - 2} L21 ${m + 2} L16 ${m + 5} V${y1}`} />
  }
  return <path className={`leader ${line}`} d={`M16 ${y0} V${y1}`} />
}

/** The stop's detail, plus a note when a named place can't go on the map: its coordinates aren't recorded yet. */
function detailFor(bundle: Bundle, s: StopView, offMap: boolean, locale: Locale): string {
  const place = s.stop.place ? bundle.places[s.stop.place] : undefined
  const noCoordinates = offMap && place && place.lat === undefined && !s.stop.unknownPlace && !s.stop.missingPlace
  return [s.detail, noCoordinates ? t(locale, 'stop.noLocation') : ''].filter(Boolean).join(' · ')
}

export function Journey(props: {
  bundle: Bundle
  locale: Locale
  route: string
  onRoute: (route: string) => void
  selected?: number
  onPick: (i: number) => void
}) {
  const { bundle, locale, route, onRoute, selected, onPick } = props
  const stops = stopsFor(bundle, route, locale)
  const r = bundle.routes[route]
  const hasMap = Boolean(r.geo && bundle.view && bundle.mapVersion)
  const chips = useRef<HTMLDivElement>(null)

  // Keep the chosen part's chip in view: chips scroll sideways.
  useEffect(() => {
    chips.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [route])

  return (
    <div className="stage-journey">
      <div className="chips" ref={chips} role="group" aria-label={t(locale, 'journey.parts')}>
        {Object.keys(bundle.routes).map((id) => (
          <button
            key={id}
            type="button"
            className="chip"
            aria-pressed={id === route}
            onClick={() => onRoute(id)}
          >
            {pick(bundle.nodes[id].name, locale)}
          </button>
        ))}
      </div>
      {hasMap && <RouteMap key={route} bundle={bundle} route={route} stops={stops} locale={locale} selected={selected} onPick={onPick} />}
      {r.roundTrip && <p className="round-trip">{t(locale, 'journey.roundTrip')}</p>}
      <ol className="stops">
        {stops.map((s, i) => (
          <li key={i}>
            <button
              type="button"
              className="stop"
              aria-pressed={selected === i}
              onClick={() => onPick(i)}
            >
              <svg className="drw stop-rail" viewBox="0 0 32 56" aria-hidden="true">
                <Segment line={s.arrive} top />
                <Segment line={stops[i + 1]?.arrive} top={false} />
                <Mark kind={s.mark} />
              </svg>
              <span className="stop-text">
                <span className="stop-name">{s.name}</span>
                {detailFor(bundle, s, hasMap && !r.geo!.at[i], locale) && (
                  <span className="stop-detail">{detailFor(bundle, s, hasMap && !r.geo!.at[i], locale)}</span>
                )}
              </span>
              <span className="word">{gradeWord(locale, s.grade)}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}
