// One trace screen for every item. Three bands that don't scroll: the top
// (back, title, sample stamp, how to read, save, depth), the stage (set by the
// lens) and the bottom (summary or peek card, then the lens bar).
import { useEffect, useState } from 'react'
import type { Bundle } from '../bundle/types.ts'
import { gradeWord, t, tf, type Locale, type MessageKey } from '../i18n/index.ts'
import type { SyncState } from '../saves/saves.ts'
import { pick } from './format.ts'
import { Journey } from './Journey.tsx'
import { MadeOf } from './MadeOf.tsx'
import { ALL_PARTS, allSummary, depthFor, levelFor, routeSummary, tookSummary, type Lens } from './model.ts'
import { peekFor, type Selection } from './peek.ts'
import { Took } from './Took.tsx'
import { TrailEnd } from './TrailEnd.tsx'
import { Toast, TOAST_MS } from '../Toast.tsx'
import { Sheet } from '../Sheet.tsx'
import { Tips } from './Tips.tsx'
import { setTipsSeen, shouldShowTips } from './tips.ts'
import './trace.css'

const LENS_ICONS: Record<Lens, string> = {
  made: 'M4 3h12M6 8h8M4 13h12M7 17h6',
  journey: 'M3 17L8 9l4 4 5-9',
  took: 'M4 17V9M10 17V4M16 17v-5',
}

export interface Notice {
  key: MessageKey
  action?: { key: MessageKey; run: () => void }
}

/** A saved path, trimmed to the levels this bundle still has. */
function startPath(bundle: Bundle, path?: string[]): string[] {
  if (!path?.length || path[0] !== bundle.root) return [bundle.root]
  const out: string[] = []
  for (const node of path) {
    if (!bundle.nodes[node]) break
    out.push(node)
  }
  return out
}

export function TraceScreen(props: {
  bundle: Bundle
  locale: Locale
  onExit: () => void
  onSave: (path: string[], lens: Lens) => Promise<SyncState>
  saved: boolean
  initialPath?: string[]
  initialLens?: Lens
  /** Opened from the copy frozen on the device. */
  savedCopy?: boolean
  offline?: boolean
  notice?: Notice
  /** Opens another record of the same product, when this build can. */
  openOther?: (item: string) => (() => void) | undefined
  /** Opens How to read, remembering where this trace was. */
  onGuide?: (path: string[], lens: Lens) => void
  /** Someone with saves has used the app before: no first-run tips. */
  hasSaves?: boolean
}) {
  const { bundle, locale, onExit, onSave, saved, savedCopy, offline, notice, openOther, onGuide } = props
  const [path, setPath] = useState<string[]>(() => startPath(bundle, props.initialPath))
  const [lens, setLens] = useState<Lens>(props.initialLens ?? 'made')
  const [sel, setSel] = useState<Selection | null>(null)
  const [group, setGroup] = useState(0)
  const firstRoute = Object.keys(bundle.routes)[0]
  const principalRoute =
    bundle.steps[bundle.nodes[bundle.root].step ?? '']?.inputs.find((i) => i.principal)?.node ?? firstRoute
  const [route, setRoute] = useState<string>(principalRoute)
  const [toast, setToast] = useState<string | null>(null)
  const [producer, setProducer] = useState(false)
  // The first-run tips: on the first trace opened, at its top level, in Made of.
  const [tipsOn, setTipsOn] = useState(() => !props.savedCopy && shouldShowTips(Boolean(props.hasSaves)))
  const endTips = () => {
    setTipsSeen(true)
    setTipsOn(false)
  }

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), TOAST_MS)
    return () => clearTimeout(id)
  }, [toast])

  const node = path.at(-1)!
  const level = levelFor(bundle, node, locale)
  const depth = depthFor(bundle, path, locale)
  const peek = sel ? peekFor(bundle, level, sel, route, locale) : null

  // Going deeper opens the next level on Made of, as in the prototype.
  const open = (target: string) => {
    setPath((p) => [...p, target])
    setLens('made')
    setSel(null)
    setGroup(0)
  }
  const goTo = (i: number) => {
    setPath((p) => p.slice(0, i + 1))
    setSel(null)
    setGroup(0)
  }
  const back = () => (path.length > 1 ? goTo(path.length - 2) : onExit())
  const pickLens = (l: Lens) => {
    setLens(l)
    setSel(null)
  }

  const info =
    lens === 'journey'
      ? route === ALL_PARTS
        ? { line: allSummary(bundle, locale), hint: t(locale, 'journey.allHint') }
        : { line: routeSummary(bundle, route, locale), hint: t(locale, 'hint.journey') }
      : lens === 'took'
        ? { line: tookSummary(bundle, level.rows, locale), hint: t(locale, 'hint.took') }
        : { line: level.summary || level.title, hint: level.parts.length ? t(locale, 'hint.made') : '' }

  const visitedTo = depth.findIndex((d) => d.state === 'current')

  const save = async () => {
    const state = await onSave(path, lens)
    setToast(
      t(locale, state === 'failed' ? 'trace.saveFailed' : state === 'local' ? 'trace.savedLocal' : 'trace.saved'),
    )
  }

  return (
    <div className="screen trace">
      {offline && (
        <p className="offline-bar" role="status">
          {t(locale, savedCopy ? 'offline.saved' : 'offline.bar')}
        </p>
      )}
      <header className="topbar">
        <button type="button" className="icon-btn" aria-label={t(locale, 'trace.back')} onClick={back}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M13 3L6 10l7 7" fill="none" stroke="currentColor" strokeWidth="1.8" />
          </svg>
        </button>
        <h1>{level.title}</h1>
        {bundle.sample && (
          <span className="stamp-sm" title={t(locale, 'sample.stamp')}>
            {t(locale, 'sample.short')}
          </span>
        )}
        <button
          type="button"
          className="icon-btn tap"
          aria-label={t(locale, 'trace.howToRead')}
          onClick={() => onGuide?.(path, lens)}
        >
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
            <circle cx="11" cy="11" r="9" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M8.6 8.6a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <circle cx="11" cy="15.6" r="1" fill="currentColor" />
          </svg>
        </button>
        <button
          type="button"
          className="icon-btn tap"
          aria-label={t(locale, saved ? 'trace.isSaved' : 'trace.save')}
          aria-pressed={saved}
          onClick={save}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M5 2h10v16l-5-4-5 4z" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </button>
      </header>

      <nav className="depth" aria-label={t(locale, 'trace.depth')}>
        <span className="depth-rule" style={{ width: `${(depth.length - 1) * 44}px` }} />
        {depth.map((d, i) => (
          <button
            key={d.node}
            type="button"
            className={`depth-dot ${d.state}${d.last ? ' last' : ''}`}
            aria-current={d.state === 'current' ? 'step' : undefined}
            aria-label={
              d.state === 'visited'
                ? tf(locale, 'trace.goUp', { name: d.label })
                : d.state === 'current'
                  ? tf(locale, 'trace.current', { name: d.label })
                  : d.label
            }
            disabled={d.state === 'ahead'}
            onClick={() => i < visitedTo && goTo(i)}
          >
            <span />
          </button>
        ))}
      </nav>

      {bundle.others && path.length === 1 && (
        <div className="notice others">
          <span>
            {tf(locale, 'others.line', { n: bundle.others.length + 1, variant: pick(bundle.variant, locale) })}
          </span>
          {bundle.others.map((o) => {
            const run = openOther?.(o.item)
            const label = tf(locale, 'others.open', { variant: pick(o.variant, locale) })
            // A saved copy opened without the catalogue still names the other record.
            return run ? (
              <button key={o.item} type="button" className="tap-outline small" onClick={run}>
                {label}
              </button>
            ) : null
          })}
        </div>
      )}

      {notice && (
        <div className="notice" role="status">
          <span>{t(locale, notice.key)}</span>
          {notice.action && (
            <button type="button" className="tap-outline small" onClick={notice.action.run}>
              {t(locale, notice.action.key)}
            </button>
          )}
        </div>
      )}

      <main className="stage">
        <div className="stage-box lens-fade" key={lens}>
          {level.isEnd ? (
            <TrailEnd
              level={level}
              locale={locale}
              from={path.length > 1 ? levelFor(bundle, path.at(-2)!, locale).title : ''}
            />
          ) : lens === 'made' ? (
            <MadeOf
              key={node}
              bundle={bundle}
              level={level}
              locale={locale}
              selected={sel?.kind === 'part' ? sel.n : undefined}
              onPick={(n) => setSel(sel?.kind === 'part' && sel.n === n ? null : { kind: 'part', n })}
            />
          ) : lens === 'journey' ? (
            <Journey
              bundle={bundle}
              locale={locale}
              route={route}
              onRoute={(r) => {
                setRoute(r)
                setSel(null)
              }}
              selected={sel?.kind === 'stop' ? sel.i : undefined}
              onPick={(i) => setSel(sel?.kind === 'stop' && sel.i === i ? null : { kind: 'stop', i })}
            />
          ) : (
            <Took
              bundle={bundle}
              locale={locale}
              rows={level.rows}
              group={group}
              onGroup={(g) => {
                setGroup(g)
                setSel(null)
              }}
              selected={sel?.kind === 'row' ? sel.id : undefined}
              onPick={(id) => setSel(sel?.kind === 'row' && sel.id === id ? null : { kind: 'row', id })}
            />
          )}
        </div>
      </main>

      <section className="info" aria-live="polite">
        {level.isEnd ? (
          <div className="end-actions">
            <button type="button" className="btn-secondary" onClick={() => setProducer(true)}>
              {t(locale, 'end.addRecord')}
            </button>
            <button type="button" className="btn-primary" onClick={save}>
              {t(locale, saved ? 'trace.saved' : 'trace.save')}
            </button>
          </div>
        ) : peek ? (
          <div className="peek" key={`${sel?.kind}:${sel && 'n' in sel ? sel.n : sel && 'i' in sel ? sel.i : sel && 'id' in sel ? sel.id : ''}`}>
            <div className="peek-head">
              <span className="peek-title">{peek.title}</span>
              <span className="word">{gradeWord(locale, peek.grade)}</span>
            </div>
            <div className="peek-body">
              {peek.value && <span className="peek-value">{peek.value}</span>}
              {peek.lines.map((line, i) => (
                <p key={i} className="peek-line">
                  {line}
                </p>
              ))}
            </div>
            <div className="peek-actions">
              <button type="button" className="btn-ghost" onClick={() => setSel(null)}>
                {t(locale, 'peek.close')}
              </button>
              {peek.opens && (
                <button type="button" className="btn-primary" onClick={() => open(peek.opens!)}>
                  {peek.action ?? t(locale, 'peek.lookInside')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="summary">
            <span className="info-line">{info.line}</span>
            {info.hint && <span className="hint">{info.hint}</span>}
          </div>
        )}
      </section>

      {!level.isEnd && (
        <nav className="lensbar" role="tablist" aria-label={t(locale, 'trace.lenses')}>
          {(['made', 'journey', 'took'] as const).map((l) => (
            <button key={l} type="button" role="tab" aria-selected={lens === l} onClick={() => pickLens(l)}>
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                <path d={LENS_ICONS[l]} fill="none" stroke="currentColor" strokeWidth="1.6" />
              </svg>
              {t(locale, `lens.${l}`)}
            </button>
          ))}
        </nav>
      )}

      {toast && <Toast text={toast} />}
      {producer && (
        <Sheet
          kicker={t(locale, 'producer.kicker')}
          title={t(locale, 'producer.title')}
          body={t(locale, 'producer.body')}
          closeLabel={t(locale, 'sheet.close')}
          onClose={() => setProducer(false)}
          actions={[{ label: t(locale, 'producer.notNow'), primary: true, run: () => setProducer(false) }]}
        />
      )}
      {tipsOn && path.length === 1 && lens === 'made' && !sel && !level.isEnd && <Tips locale={locale} onDone={endTips} />}
    </div>
  )
}
