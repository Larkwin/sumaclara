// One part's route on the trace's base map. The compiler projected every stop;
// this only layers lines, markers and label buttons over the drawing. Line
// styles come from the same stop list the words show, so the two can't differ.
//
// A wide route plays a tour the first time it's shown (maptour.ts): the map
// flies along it a step at a time, then pulls back to the whole route. Skip,
// tapping a stop, or choosing one in the list ends it; Replay plays it again.
// With reduced motion there is no tour, and lines appear without drawing on.
import { memo, useEffect, useId, useMemo, useState } from 'react'
import type { Bundle } from '../bundle/types.ts'
import { t, tf, type Locale } from '../i18n/index.ts'
import { hasBaseMap, loadBaseMap } from '../maps/load.ts'
import type { BaseMap } from '../maps/types.ts'
import { pick } from './format.ts'
import { groupStops, placeLabels } from './maplabels.ts'
import { planTour, tourFrame, type View } from './maptour.ts'
import { legStyle } from './mapstyle.ts'
import { stopsFor, type StopView } from './model.ts'

function regionName(iso2: string, locale: Locale): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(iso2) ?? iso2
  } catch {
    return iso2
  }
}


const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Parts that have played their tour in this session, so switching back doesn't replay it. */
const toured = new Set<string>()

/** The drawing itself: drawn once, not on every frame of a tour. */
export const BaseLayer = memo(function BaseLayer({ map }: { map: BaseMap }) {
  return (
    <>
      <path className="map-sea" d={map.sea} />
      {map.graticule && <path className="map-grat" d={map.graticule} />}
      <path className="map-land" d={map.land} />
      <path className="map-home" d={map.home} />
      <path className="map-lines" d={map.lines} />
    </>
  )
})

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
  const geo = bundle.routes[route].geo!
  const full = bundle.view!
  const tourKey = `${bundle.hash}:${route}`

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

  const frameSize = typeof map === 'object' && map ? map.frame : null
  const tour = useMemo(
    () => (frameSize && !reducedMotion() ? planTour(geo, full, frameSize) : null),
    [geo, full, frameSize],
  )

  // A play of the tour: when its clock started (null until the first frame), and
  // which stop was chosen then; choosing another stop ends it.
  const [play, setPlay] = useState<{ at: number | null; sel: number | undefined } | null>(() =>
    toured.has(tourKey) || reducedMotion() ? null : { at: null, sel: selected },
  )
  const [now, setNow] = useState(0)
  const running = Boolean(play && tour && play.sel === selected)

  useEffect(() => {
    if (!running || !play || !tour) return
    toured.add(tourKey)
    let raf = 0
    const tick = (time: number) => {
      if (play.at === null) return setPlay({ ...play, at: time })
      setNow(time)
      if (time - play.at >= tour.total) return setPlay(null)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [running, play, tour, tourKey])

  // Without its drawing (a build that lacks it, or a web page offline before it loaded) the list says it all.
  if (map === 'failed' || !hasBaseMap(bundle.map, bundle.mapVersion!)) return null
  if (!map) return <div className="route-map" style={{ aspectRatio: `${full[2]} / ${full[3]}` }} />

  const frame = running && tour ? tourFrame(tour, geo, play!.at === null ? 0 : Math.max(0, now - play!.at)) : null
  const view: View = frame?.view ?? full
  const [vx, vy, vw, vh] = view
  const [dw, dh] = map.display
  // Frame units per display pixel, for the view on screen now: sizes meant in pixels are multiplied by this.
  const u = vw / dw
  const toDisplay = (p: [number, number]) => [(p[0] - vx) / u, (p[1] - vy) / u] as const
  const last = stops.length - 1
  const shows = (i: number) => !frame || i <= frame.markersUpTo

  // Where you are is labelled first, and names any label it shares; then the route in order.
  const labelled = !frame ? null : frame.moving ? [] : frame.labels === 'all' ? null : frame.labels
  const order = [last, ...stops.keys()].filter((i, k, all) => all.indexOf(i) === k && shows(i) && (!labelled || labelled.includes(i)))
  const points = order.flatMap((i) => {
    const p = geo.at[i]
    return p ? [{ i, x: toDisplay(p)[0], y: toDisplay(p)[1], name: stops[i].name }] : []
  })
  // Labels keep clear of the tour button (bottom left) and the credit (bottom right).
  const overlays = [
    ...(tour ? [{ left: 0, top: dh - 40, width: 170, height: 40 }] : []),
    { left: dw - 170, top: dh - 20, width: 170, height: 20 },
  ]
  const labels = placeLabels(groupStops(points), [dw, dh], overlays)
  const cuts = geo.at.flatMap((p, i) => (p && shows(i) && stops[i].arrive === 'cut' && !geo.legs.some((l) => l.to === i) ? [i] : []))
  const named = stops.filter((_, i) => geo.at[i]).map((s) => s.name)
  const alt = tf(locale, 'map.alt', { name: pick(bundle.nodes[route]?.name, locale), stops: [...new Set(named)].join('; ') })
  const textSize = 10 * u
  const inView = (x: number, y: number) => x > vx && x < vx + vw && y > vy && y < vy + vh
  // A map name shows only if all of it fits: centred text about 0.7 em per letter, plus its letter spacing.
  const fits = (x: number, y: number, text: string) => {
    const half = (text.length * (0.7 * textSize + 1.5 * u)) / 2
    return inView(x, y) && x - half > vx && x + half < vx + vw
  }
  const mapName = (l: BaseMap['labels'][number]) =>
    l.country ? regionName(l.country, locale).toUpperCase() : locale === 'en' ? l.sea!.en : l.sea!.es
  const [fw, fh] = map.frame

  const pickStop = (i: number) => {
    setPlay(null)
    onPick(i)
  }

  return (
    <div className="route-map" style={{ aspectRatio: `${dw} / ${dh}` }}>
      <svg className="drw map-svg" viewBox={`${vx} ${vy} ${vw} ${vh}`} role="img" aria-label={alt}>
        <BaseLayer map={map} />
        <g className="map-names" fontSize={textSize} letterSpacing={1.5 * u}>
          {map.labels
            .filter((l) => fits(l.x, l.y, mapName(l)))
            .map((l, i) => (
              <text key={i} x={l.x} y={l.y} fontStyle={l.sea ? 'italic' : undefined}>
                {mapName(l)}
              </text>
            ))}
        </g>

        {geo.legs.map((leg, k) => {
          // In a tour, legs ahead of the camera wait; the current one draws as the clock runs.
          if (frame && k >= frame.drawn && frame.drawing?.leg !== k) return null
          const mask = `${ids}-m${k}`
          const progress = frame?.drawing?.leg === k ? frame.drawing.progress : undefined
          return (
            <g key={`${route}-${k}`}>
              <mask id={mask} maskUnits="userSpaceOnUse" x={0} y={0} width={fw} height={fh}>
                <path
                  className={tour ? 'map-draw-still' : 'map-draw'}
                  d={leg.d}
                  strokeWidth={14 * u}
                  pathLength={1}
                  style={progress !== undefined ? { strokeDashoffset: 1 - progress } : tour ? undefined : { animationDelay: `${k * 0.35}s` }}
                />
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
          if (!p || !shows(i)) return null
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
        if (!leg.enters || frame) return null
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
          onClick={() => pickStop(l.stops[0])}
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

      {tour &&
        (running ? (
          <button type="button" className="map-tour" onClick={() => setPlay(null)}>
            {t(locale, 'map.skip')}
          </button>
        ) : (
          <button type="button" className="map-tour" onClick={() => setPlay({ at: null, sel: selected })}>
            {t(locale, 'map.replay')}
          </button>
        ))}
      <p className="map-credit">{tf(locale, 'map.credit', {})}</p>
    </div>
  )
}

/**
 * "All parts": every top-level part's route on one map, as in the prototype.
 * No tour; each part's origin is labelled with the part's name, and tapping it
 * shows that part's journey.
 */
export function AllRoutesMap(props: { bundle: Bundle; locale: Locale; onRoute: (route: string) => void }) {
  const { bundle, locale, onRoute } = props
  const [map, setMap] = useState<BaseMap | null | 'failed'>(null)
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
  const full = bundle.view!
  if (map === 'failed' || !hasBaseMap(bundle.map, bundle.mapVersion!)) return null
  if (!map) return <div className="route-map" style={{ aspectRatio: `${full[2]} / ${full[3]}` }} />

  const [vx, vy, vw, vh] = full
  const [dw, dh] = map.display
  const u = vw / dw
  const parts = Object.keys(bundle.routes)
  const lines = parts.flatMap((id) => {
    const stops = stopsFor(bundle, id, locale)
    return bundle.routes[id].geo!.legs.map((leg, k) => ({ key: `${id}-${k}`, d: leg.d, style: legStyle(stops, leg.from, leg.to) }))
  })
  // Each part from where it starts on the map; the trace's end once.
  const origins = parts.flatMap((id, i) => {
    const at = bundle.routes[id].geo!.at
    const first = at.find((p) => p !== null)
    return first ? [{ i, p: first, name: pick(bundle.nodes[id].name, locale) }] : []
  })
  const endAt = bundle.routes[parts[0]].geo!.at.filter((p) => p !== null).at(-1)
  const labels = placeLabels(
    groupStops(origins.map((o) => ({ i: o.i, x: (o.p[0] - vx) / u, y: (o.p[1] - vy) / u, name: o.name }))),
    [dw, dh],
    [{ left: dw - 170, top: dh - 20, width: 170, height: 20 }],
  )
  const alt = tf(locale, 'map.alt', { name: pick(bundle.nodes[bundle.root]?.name, locale), stops: origins.map((o) => o.name).join('; ') })

  return (
    <div className="route-map" style={{ aspectRatio: `${dw} / ${dh}` }}>
      <svg className="drw map-svg" viewBox={`${vx} ${vy} ${vw} ${vh}`} role="img" aria-label={alt}>
        <BaseLayer map={map} />
        {lines.map((l) => (
          <path key={l.key} className={`map-route ${l.style}`} d={l.d} />
        ))}
        {origins.map((o) => (
          <circle key={o.i} className="map-approx" transform={`translate(${o.p[0]} ${o.p[1]}) scale(${u})`} r={5} />
        ))}
        {endAt && <circle className="map-here" transform={`translate(${endAt[0]} ${endAt[1]}) scale(${u})`} r={7} />}
      </svg>
      {labels.map((l) => (
        <button
          key={l.stops.join('-')}
          type="button"
          className="map-stop"
          onClick={() => onRoute(parts[l.stops[0]])}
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
