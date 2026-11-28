// Ask, as in the prototype: "What's behind this?", then a photo or typed
// words (a switch between the two), then the traces to open directly. Search
// runs on the phone, so Type works offline; a photo needs the API.
import { useState } from 'react'
import { BottomNav, type Tab } from './BottomNav.tsx'
import type { CatalogueEntry } from './bundle/types.ts'
import { search, terms } from './ask/search.ts'
import { t, type Locale } from './i18n/index.ts'
import { pick } from './trace/format.ts'

type Mode = 'photo' | 'type'

/** The privacy policy, on the site. The stores need it reachable from inside the app. */
function privacyUrl(locale: Locale): string {
  return `https://sumaclara.org/privacy${locale === 'en' ? '' : '?lang=es'}`
}

/** One trace in the list: its title, what tells it apart, a word for what kind it is. */
function TraceRow({ entry, locale, onOpen }: { entry: CatalogueEntry; locale: Locale; onOpen: (e: CatalogueEntry) => void }) {
  const kind = entry.sample ? null : entry.kind === 'category' ? 'home.category' : entry.status === 'draft' ? 'home.draft' : 'home.sourced'
  return (
    <button type="button" className="trace-row" onClick={() => onOpen(entry)}>
      <span className="trace-row-text">
        <span className="trace-row-title">{pick(entry.title, locale)}</span>
        {entry.variant && <span className="trace-row-sub">{pick(entry.variant, locale)}</span>}
      </span>
      {entry.sample ? <span className="stamp-sm">{t(locale, 'sample.short')}</span> : <span className="trace-row-word">{t(locale, kind!)}</span>}
      <span className="chev" aria-hidden="true">
        ›
      </span>
    </button>
  )
}

export function Home(props: {
  locale: Locale
  catalogue: CatalogueEntry[] | null
  error: boolean
  offline: boolean
  onRetry: () => void
  onOpen: (entry: CatalogueEntry) => void
  onGo: (tab: Tab) => void
  onLanguage: (locale: Locale) => void
  query: string
  onQuery: (query: string) => void
  onSearch: (query: string) => void
  /** Absent when this build has no API to send photos to. */
  onPhoto?: (file: File) => void
  photoBusy?: boolean
}) {
  const { locale, catalogue, error, offline, onRetry, onOpen, onGo, onLanguage, query, onQuery, onSearch, onPhoto, photoBusy } = props
  const [mode, setMode] = useState<Mode>(onPhoto && !query ? 'photo' : 'type')
  const shown: Mode = onPhoto ? mode : 'type'
  // The best match for the words so far, offered under the field as in the prototype.
  const best = catalogue && terms(query).length ? search(catalogue, query) : null
  const suggestion = best?.products[0]?.entries[0] ?? best?.categories[0]
  const ordered = catalogue ? [...catalogue.filter((e) => e.kind !== 'category'), ...catalogue.filter((e) => e.kind === 'category')] : []

  return (
    <div className="screen with-nav">
      {offline && (
        <p className="offline-bar" role="status">
          {t(locale, 'offline.bar')}
        </p>
      )}
      <main className="home ask">
        <header className="home-top">
          <span className="brand">{t(locale, 'app.name')}</span>
          <div className="lang-switch" role="group" aria-label={t(locale, 'app.language')}>
            <button type="button" aria-pressed={locale === 'es-CR'} aria-label="Español" lang="es" onClick={() => onLanguage('es-CR')}>
              ES
            </button>
            <button type="button" aria-pressed={locale === 'en'} aria-label="English" lang="en" onClick={() => onLanguage('en')}>
              EN
            </button>
          </div>
        </header>

        <div className="ask-hero">
          <h1>{t(locale, 'ask.heading')}</h1>
          <p className="tagline">{t(locale, 'ask.sub')}</p>
        </div>

        {shown === 'photo' ? (
          offline ? (
            <p className="ask-viewfinder ask-offline">{t(locale, 'ask.photoOffline')}</p>
          ) : (
            <label className="ask-viewfinder" aria-label={t(locale, 'ask.photo')}>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) onPhoto?.(file)
                }}
              />
              <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
                <path className="ask-corners" d="M4 18V4h14M46 4h14v14M60 46v14H46M18 60H4V46" />
                <circle cx="32" cy="32" r="20" fill="none" stroke="currentColor" strokeWidth="2" />
                <circle className="ask-shutter" cx="32" cy="32" r="14" />
              </svg>
              <span className="kicker">{t(locale, 'ask.tapPhoto')}</span>
            </label>
          )
        ) : (
          <form
            className="ask"
            role="search"
            onSubmit={(e) => {
              e.preventDefault()
              if (terms(query).length) onSearch(query)
            }}
          >
            <label htmlFor="ask-q">{t(locale, 'ask.label')}</label>
            <div className="ask-row">
              <input
                id="ask-q"
                type="search"
                value={query}
                placeholder={t(locale, 'ask.placeholder')}
                autoComplete="off"
                enterKeyHint="search"
                onChange={(e) => onQuery(e.target.value)}
              />
              <button type="submit" className="tap-outline">
                {t(locale, 'ask.search')}
              </button>
            </div>
            {suggestion && (
              <button type="button" className="ask-suggestion" onClick={() => onSearch(query)}>
                <span className="trace-row-title">{pick(suggestion.title, locale)}</span>
                <span className="trace-row-word">{t(locale, 'ask.suggested')}</span>
                <span className="chev" aria-hidden="true">
                  ›
                </span>
              </button>
            )}
          </form>
        )}

        {/* Said where the photo is taken: what happens to it (the privacy policy rests on it). */}
        {shown === 'photo' && !offline && <p className="ask-note">{t(locale, 'ask.photoNote')}</p>}

        {onPhoto && (
          <div className="ask-modes" role="tablist" aria-label={t(locale, 'ask.how')}>
            {(['photo', 'type'] as const).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={shown === m} onClick={() => setMode(m)}>
                {t(locale, m === 'photo' ? 'ask.modePhoto' : 'ask.modeType')}
              </button>
            ))}
          </div>
        )}

        <section aria-labelledby="traces" className="trace-rows">
          <h2 id="traces">{t(locale, 'home.heading')}</h2>
          {error ? (
            <div className="home-error" role="alert">
              <p>{t(locale, 'home.error')}</p>
              <button type="button" className="tap-outline" onClick={onRetry}>
                {t(locale, 'home.retry')}
              </button>
            </div>
          ) : !catalogue ? (
            <p className="muted">{t(locale, 'home.loading')}</p>
          ) : (
            <ul>
              {ordered.map((entry) => (
                <li key={entry.item}>
                  <TraceRow entry={entry} locale={locale} onOpen={onOpen} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="home-legal">
          <a href={privacyUrl(locale)} target="_blank" rel="noopener">
            {t(locale, 'home.privacy')}
          </a>
        </p>
      </main>
      <BottomNav locale={locale} current="home" onGo={onGo} />

      {photoBusy && (
        <div className="scan-overlay" role="status">
          <div className="scan-card">
            <span className="kicker">{t(locale, 'photo.reading')}</span>
            <span>{t(locale, 'photo.looking')}</span>
          </div>
        </div>
      )}
    </div>
  )
}
