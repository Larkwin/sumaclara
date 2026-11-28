// Saved traces as cards. Each opens from the copy frozen on the device, so the
// list and every trace work offline. The card says plainly whether the save is
// also online, and offers Retry when sending it failed.
import { useEffect, useState } from 'react'
import { BottomNav, type Tab } from './BottomNav.tsx'
import type { Bundle } from './bundle/types.ts'
import { gradeWord, t, tf, type Locale } from './i18n/index.ts'
import { useSaves } from './saves/hooks.ts'
import type { Save, Saves } from './saves/saves.ts'
import { shareSave } from './saves/share.ts'
import { formatValue, pick } from './trace/format.ts'
import { depthFor, levelFor } from './trace/model.ts'

function card(bundle: Bundle, locale: Locale) {
  const dots = depthFor(bundle, [bundle.root], locale)
  const end = levelFor(bundle, dots.at(-1)!.node, locale).title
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
  return { levels: tf(locale, 'saved.levels', { n: dots.length, end }), headline }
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
}) {
  const { saves, locale, onOpen, onGo, onToast } = props
  useSaves(saves)
  const list = saves.all()
  const [bundles, setBundles] = useState<Record<string, Bundle>>({})
  const hashes = list.map((s) => s.hash).join(',')

  useEffect(() => {
    for (const s of saves.all()) {
      saves.snapshot(s).then((b) => b && setBundles((prev) => (prev[b.hash] ? prev : { ...prev, [b.hash]: b })))
    }
  }, [saves, hashes])

  const share = async (s: Save) => {
    if (s.sync !== 'synced') return onToast(t(locale, 'saved.shareNeedsSync'))
    const result = await shareSave(s.id, pick(s.title, locale))
    if (result === 'copied') onToast(t(locale, 'saved.linkCopied'))
    if (result === 'unavailable') onToast(t(locale, 'saved.shareNeedsSync'))
  }

  return (
    <div className="screen with-nav">
      <main className="home saved">
        <h1>{t(locale, 'saved.heading')}</h1>
        {list.length === 0 ? (
          <div className="saved-empty">
            <p>{t(locale, 'saved.empty')}</p>
            <p className="muted">{t(locale, 'saved.emptyHint')}</p>
          </div>
        ) : (
          <ul className="trace-list">
            {list.map((s) => {
              const b = bundles[s.hash]
              const info = b ? card(b, locale) : null
              const title = pick(s.title, locale)
              return (
                <li key={s.id}>
                  <article className="saved-card" aria-label={title}>
                    <button type="button" className="saved-open" aria-label={tf(locale, 'saved.open', { title })} onClick={() => onOpen(s)}>
                      <span className="trace-card-title">{title}</span>
                      {info && <span className="muted">{info.levels}</span>}
                      {s.sample && <span className="stamp-sm">{t(locale, 'sample.stamp')}</span>}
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
                      <span>{status(s, locale)}</span>
                      {s.sync === 'failed' && (
                        <button type="button" className="tap-outline small" onClick={() => saves.retry(s.id)}>
                          {t(locale, 'saved.retry')}
                        </button>
                      )}
                      {s.sync === 'pending' && <span className="muted">{t(locale, 'saved.retrying')}</span>}
                      {s.sync === 'synced' && (
                        <button type="button" className="tap-outline small" onClick={() => share(s)}>
                          {t(locale, 'saved.share')}
                        </button>
                      )}
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
        )}
      </main>
      <BottomNav locale={locale} current="saved" onGo={onGo} />
    </div>
  )
}
