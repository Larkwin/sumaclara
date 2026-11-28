// One part's route on the trace's base map. The compiler projected every stop;
// this only layers lines, markers and label buttons over the drawing. Line
// styles come from the same stop list the words show, so the two can't differ.
import { useEffect, useId, useState } from 'react'
import type { Bundle } from '../bundle/types.ts'
import { tf, type Locale } from '../i18n/index.ts'
import { hasBaseMap, loadBaseMap } from '../maps/load.ts'
import type { BaseMap } from '../maps/types.ts'
import { groupStops, placeLabels } from './maplabels.ts'
import { pick } from './format.ts'
import type { StopView } from './model.ts'

function regionName(iso2: string, locale: Locale): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(iso2) ?? iso2
  } catch {
    return iso2
  }
}

/** A line between two drawn stops is solid only if every segment it covers is. */
function legStyle(stops: StopView[], from: number, to: number): 'solid' | 'dashed' {
  for (let i = from + 1; i <= to; i++) if (stops[i].arrive !== 'solid') return 'dashed'
  return 'solid'
}

export function RouteMap(props: {
  bundle: Bundle
  route: string
  stops: StopView[]
  locale: Locale
  selected?: number
  onPick: (i: number) => void
}) {
  const { bundle, route, stops, locale, selected, onPick } = props
  const [map, setMap] = useState<BaseMap | null | 'failed'>(null)
  const ids = useId()

  useEffect(() => {
    let live = true
    loadBaseMap(bundle.map, bundle.mapVersion!)?.then(
      (m) => live && setMap(m),
      () => live && setMap('failed'),
    )
    return () => {
      live = false
    }
  }, [bundle.map, bundle.mapVersion])

  const geo = bundle.routes[route].geo!
  const [vx, vy, vw, vh] = bundle.view!
  // Without its drawing (a build that lacks it, or a web page offline before it loaded) the list says it all.
  if (map === 'failed' || !hasBaseMap(bundle.map, bundle.mapVersion!)) return null
  if (!map) return <div className="route-map" style={{ aspectRatio: `${vw} / ${vh}` }} />

  const [dw, dh] = map.display
  // Frame units per display pixel: sizes meant in pixels are multiplied by this.
  const u = vw / dw
  const toDisplay = (p: [number, number]) => [(p[0] - vx) / u, (p[1] - vy) / u] as const
  const last = stops.length - 1

  // Where you are is labelled first, and names any label it shares; then the route in order.
  const order = [last, ...stops.keys()].filter((i, k, all) => all.indexOf(i) === k)
  const points = order.flatMap((i) => {
    const p = geo.at[i]
    return p ? [{ i, x: toDisplay(p)[0], y: toDisplay(p)[1], name: stops[i].name }] : []
  })
  const labels = placeLabels(groupStops(points), [dw, dh])
  const cuts = geo.at.flatMap((p, i) => (p && stops[i].arrive === 'cut' && !geo.legs.some((l) => l.to === i) ? [i] : []))
  const named = stops.filter((_, i) => geo.at[i]).map((s) => s.name)
  const alt = tf(locale, 'map.alt', { name: pick(bundle.nodes[route]?.name, locale), stops: [...new Set(named)].join('; ') })

  const textSize = 10 * u
  const inView = (x: number, y: number) => x > vx && x < vx + vw && y > vy && y < vy + vh

  return (
    <div className="route-map" style={{ aspectRatio: `${dw} / ${dh}` }}>
      <svg className="drw map-svg" viewBox={`${vx} ${vy} ${vw} ${vh}`} role="img" aria-label={alt}>
        <path className="map-sea" d={map.sea} />
        {map.graticule && <path className="map-grat" d={map.graticule} />}
        <path className="map-land" d={map.land} />
        <path className="map-home" d={map.home} />
        <path className="map-lines" d={map.lines} />
        <g className="map-names" fontSize={textSize} letterSpacing={1.5 * u}>
          {map.labels
            .filter((l) => inView(l.x, l.y))
            .map((l, i) => (
              <text key={i} x={l.x} y={l.y} fontStyle={l.sea ? 'italic' : undefined}>
                {l.country ? regionName(l.country, locale).toUpperCase() : locale === 'en' ? l.sea!.en : l.sea!.es}
              </text>
            ))}
        </g>

        {geo.legs.map((leg, k) => {
          const mask = `${ids}-m${k}`
          return (
            <g key={`${route}-${k}`}>
              <mask id={mask} maskUnits="userSpaceOnUse" x={vx} y={vy} width={vw} height={vh}>
                <path className="map-draw" d={leg.d} strokeWidth={14 * u} pathLength={1} style={{ animationDelay: `${k * 0.35}s` }} />
              </mask>
              <path className={`map-route ${legStyle(stops, leg.from, leg.to)}`} d={leg.d} mask={`url(#${mask})`} />
              {leg.enters && (
                <path
                  className="map-arrow"
                  transform={`translate(${leg.enters.x} ${leg.enters.y}) rotate(${leg.enters.angle}) scale(${u})`}
                  d="M14 0 L2 -6 L5 0 L2 6 Z"
                />
              )}
            </g>
          )
        })}

        {cuts.map((i) => {
          const [x, y] = geo.at[i]!
          return <path key={`cut${i}`} className="map-cut" transform={`translate(${x} ${y}) scale(${u})`} d="M-30 0 H-24 L-21 -5 L-15 5 L-12 0 H-8" />
        })}

        {geo.at.map((p, i) => {
          if (!p) return null
          const mark = stops[i].mark
          const k = `mk${i}`
          const at = `translate(${p[0]} ${p[1]}) scale(${u})`
          if (i === last) return <circle key={k} className="map-here" transform={at} r={7} />
          if (mark === 'area') return <ellipse key={k} className="map-area" transform={at} rx={14} ry={9} />
          if (mark === 'exact') return <circle key={k} className="map-exact" transform={at} r={5} />
          return <circle key={k} className="map-approx" transform={at} r={5} />
        })}

        {map.scaleBar && !map.crop && (
          <g className="map-scale" transform={`translate(${vx + 22 * u} ${vy + vh - 18 * u})`}>
            <path d={`M0 0 H${map.scaleBar.units}`} />
            <text x={map.scaleBar.units + 6 * u} y={4 * u} fontSize={textSize}>
              {map.scaleBar.km} KM
            </text>
          </g>
        )}
        {map.north && (
          <g className="map-north" transform={`translate(${vx + 22 * u} ${vy + vh - 40 * u}) scale(${u})`}>
            <path d="M-6 0 L0 -18 L6 0 L0 -5 Z" />
            <text y={-24} textAnchor="middle" fontSize={10}>
              N
            </text>
          </g>
        )}
      </svg>

      {geo.legs.map((leg, k) => {
        if (!leg.enters) return null
        const [x, y] = toDisplay([leg.enters.x, leg.enters.y])
        const text = tf(locale, 'map.from', { place: stops[leg.from].name, km: new Intl.NumberFormat(locale).format(leg.enters.km) })
        return (
          <p
            key={`from${k}`}
            className="map-from"
            style={{ left: `${(Math.min(Math.max(x, 8), dw - 160) / dw) * 100}%`, top: `${(Math.min(Math.max(y + 10, 8), dh - 28) / dh) * 100}%` }}
          >
            {text}
          </p>
        )
      })}

      {labels.map((l) => (
        <button
          key={l.stops.join('-')}
          type="button"
          className="map-stop"
          aria-pressed={l.stops.includes(selected ?? -1)}
          onClick={() => onPick(l.stops[0])}
          style={{
            left: `${(l.left / dw) * 100}%`,
            top: `${(l.top / dh) * 100}%`,
            width: `${(l.width / dw) * 100}%`,
            height: `${(l.height / dh) * 100}%`,
          }}
        >
          {l.text}
        </button>
      ))}
      <p className="map-credit">{tf(locale, 'map.credit', {})}</p>
    </div>
  )
}
