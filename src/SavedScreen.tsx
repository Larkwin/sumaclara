// Saved traces as cards. Each opens from the copy frozen on the device, so the
// list and every trace work offline. The card says plainly whether the save is
// also online, and offers Retry when sending it failed.
import { useEffect, useState } from 'react'
import { BottomNav, type Tab } from './BottomNav.tsx'
import type { Bundle } from './bundle/types.ts'
import { gradeWord, t, tf, type Locale } from './i18n/index.ts'
import { useSaves } from './saves/hooks.ts'
import type { Save, Saves } from './saves/saves.ts'
import { copyLink, whatsappUrl } from './saves/share.ts'
import { Sheet } from './Sheet.tsx'
import { Glyph } from './trace/glyphs.tsx'
import { formatValue, pick } from './trace/format.ts'
import { depthFor, levelFor } from './trace/model.ts'

function plural(locale: Locale, key: 'saved.parts' | 'saved.levelsCount', n: number): string {
  return tf(locale, new Intl.PluralRules(locale).select(n) === 'one' ? `${key}.one` : `${key}.other`, { n })
}

function card(bundle: Bundle, locale: Locale) {
  const dots = depthFor(bundle, [bundle.root], locale)
  const end = levelFor(bundle, dots.at(-1)!.node, locale).title
  const rootStep = bundle.nodes[bundle.root].step
  const parts = rootStep ? bundle.steps[rootStep].inputs.length : 0
  const headline = bundle.took
    .map((id) => bundle.claims[id])
    .filter((c) => c.m && bundle.measures[c.m]?.headline)
    .sort((a, b) => bundle.measures[a.m!].headline! - bundle.measures[b.m!].headline!)
    .slice(0, 4)
    .map((c) => ({
      label: pick(bundle.measures[c.m!].label, locale),
      value: formatValue(c, locale),
      grade: gradeWord(locale, c.grade),
    }))
  return {
    counts: `${plural(locale, 'saved.parts', parts)} · ${plural(locale, 'saved.levelsCount', dots.length)}`,
    stops: tf(locale, 'saved.stops', { end }),
    headline,
  }
}

/** Sample, Sourced or Draft: what kind of record this is. */
function kind(s: Save, bundle: Bundle | undefined, locale: Locale): string {
  return t(locale, s.sample ? 'saved.kind.sample' : bundle?.status === 'draft' ? 'saved.kind.draft' : 'saved.kind.sourced')
}

function status(s: Save, locale: Locale): string {
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(s.savedAt))
  if (s.sync === 'synced') return tf(locale, 'saved.synced', { date })
  if (s.sync === 'local') return tf(locale, 'saved.local', { date })
  if (s.sync === 'pending') return t(locale, 'saved.pending')
  return t(locale, 'saved.failed')
}

export function SavedScreen(props: {
  saves: Saves
  locale: Locale
  onOpen: (save: Save) => void
  onGo: (tab: Tab) => void
  onToast: (text: string) => void
  /** Opens a sample trace, from the empty state. */
  onOpenSample?: () => void
}) {
  const { saves, locale, onOpen, onGo, onToast, onOpenSample } = props
  const [sharing, setSharing] = useState<Save | null>(null)
  useSaves(saves)
  const list = saves.all()
  const [bundles, setBundles] = useState<Record<string, Bundle>>({})
  const hashes = list.map((s) => s.hash).join(',')

  useEffect(() => {
    for (const s of saves.all()) {
      saves.snapshot(s).then((b) => b && setBundles((prev) => (prev[b.hash] ? prev : { ...prev, [b.hash]: b })))
    }
  }, [saves, hashes])

  const copy = async (s: Save) => {
    setSharing(null)
    onToast(t(locale, (await copyLink(s.id)) === 'copied' ? 'saved.linkCopied' : 'saved.shareNeedsSync'))
  }
  const whatsapp = (s: Save) => {
    setSharing(null)
    const url = whatsappUrl(s.id, pick(s.title, locale))
    if (url) open(url, '_blank', 'noopener')
    else onToast(t(locale, 'saved.shareNeedsSync'))
  }
  const [first, ...earlier] = list

  return (
    <div className="screen with-nav">
      <main className="home saved">
        <h1>{t(locale, 'saved.heading')}</h1>
        {!first ? (
          <div className="saved-empty">
            <p>{t(locale, 'saved.empty')}</p>
            <p className="muted">{t(locale, 'saved.emptyHint')}</p>
            {onOpenSample && (
              <button type="button" className="tap-outline" onClick={onOpenSample}>
                {t(locale, 'saved.openSample')}
              </button>
            )}
          </div>
        ) : (
          <>
            {/* The latest save as a full card, as in the prototype; earlier ones as rows below. */}
            {(() => {
              const s = first
              const b = bundles[s.hash]
              const info = b ? card(b, locale) : null
              const title = pick(s.title, locale)
              return (
                <article className="saved-card" aria-label={title}>
                  <button type="button" className="saved-open" aria-label={tf(locale, 'saved.open', { title })} onClick={() => onOpen(s)}>
                    {b && (
                      <svg className="drw saved-thumb" viewBox="0 0 96 96" aria-hidden="true">
                        <Glyph form={b.nodes[b.root].form} x={48} y={52} scale={0.55} />
                      </svg>
                    )}
                    <span className="saved-open-text">
                      <span className="trace-card-title">{title}</span>
                      {info && <span className="muted">{info.counts}</span>}
                      {info && <span className="muted">{info.stops}</span>}
                      {s.sample && <span className="stamp-sm">{t(locale, 'sample.stamp')}</span>}
                    </span>
                  </button>
                  {info && info.headline.length > 0 && (
                    <dl className="saved-stats">
                      {info.headline.map((h) => (
                        <div key={h.label}>
                          <dt>{h.label}</dt>
                          <dd>{h.value}</dd>
                          <dd className="word">{h.grade}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <div className={`saved-status ${s.sync}`}>
                    <span>{s.sync === 'failed' ? status(s, locale) : `${kind(s, b, locale)} · ${status(s, locale)}`}</span>
                    {s.sync === 'failed' && (
                      <button type="button" className="tap-outline small" onClick={() => saves.retry(s.id)}>
                        {t(locale, 'saved.retry')}
                      </button>
                    )}
                    {s.sync === 'pending' && <span className="muted">{t(locale, 'saved.retrying')}</span>}
                    {s.sync === 'synced' && (
                      <button type="button" className="tap-outline small" onClick={() => setSharing(s)}>
                        {t(locale, 'saved.share')}
                      </button>
                    )}
                  </div>
                </article>
              )
            })()}
            {earlier.length > 0 && (
              <section className="saved-earlier trace-rows" aria-labelledby="saved-earlier">
                <h2 id="saved-earlier">{t(locale, 'saved.earlier')}</h2>
                <ul>
                  {earlier.map((s) => {
                    const title = pick(s.title, locale)
                    return (
                      <li key={s.id} className="saved-row">
                        <button type="button" className="trace-row" aria-label={tf(locale, 'saved.open', { title })} onClick={() => onOpen(s)}>
                          <span className="trace-row-text">
                            <span className="trace-row-title">{title}</span>
                            <span className="trace-row-sub">{status(s, locale)}</span>
                          </span>
                          {s.sample ? <span className="stamp-sm">{t(locale, 'sample.short')}</span> : <span className="trace-row-word">{kind(s, bundles[s.hash], locale)}</span>}
                          <span className="chev" aria-hidden="true">
                            ›
                          </span>
                        </button>
                        {s.sync === 'failed' && (
                          <button type="button" className="tap-outline small" onClick={() => saves.retry(s.id)}>
                            {t(locale, 'saved.retry')}
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
      <BottomNav locale={locale} current="saved" onGo={onGo} />
      {sharing && (
        <Sheet
          kicker={t(locale, 'share.kicker')}
          title={t(locale, 'share.title')}
          body={t(locale, 'share.body')}
          closeLabel={t(locale, 'sheet.close')}
          onClose={() => setSharing(null)}
          actions={[
            { label: t(locale, 'share.copy'), primary: true, run: () => void copy(sharing) },
            { label: t(locale, 'share.whatsapp'), run: () => whatsapp(sharing) },
          ]}
        />
      )}
    </div>
  )
}
