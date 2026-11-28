// Ask: search the catalogue by name, take a photo, or open a trace from the
// list. Search runs on the phone, so it works offline; a photo needs the API.
import { BottomNav, type Tab } from './BottomNav.tsx'
import type { CatalogueEntry } from './bundle/types.ts'
import { terms } from './ask/search.ts'
import { TraceCard } from './ask/TraceCard.tsx'
import { t, type Locale } from './i18n/index.ts'

/** The privacy policy, on the site. The stores need it reachable from inside the app. */
function privacyUrl(locale: Locale): string {
  return `https://sumaclara.org/privacy${locale === 'en' ? '' : '?lang=es'}`
}

export function Home(props: {
  locale: Locale
  catalogue: CatalogueEntry[] | null
  error: boolean
  offline: boolean
  onRetry: () => void
  onOpen: (entry: CatalogueEntry) => void
  onGo: (tab: Tab) => void
  onSwitchLanguage: () => void
  query: string
  onQuery: (query: string) => void
  onSearch: (query: string) => void
  /** Absent when this build has no API to send photos to. */
  onPhoto?: (file: File) => void
  photoBusy?: boolean
}) {
  const { locale, catalogue, error, offline, onRetry, onOpen, onGo, onSwitchLanguage, query, onQuery, onSearch, onPhoto, photoBusy } = props
  return (
    <div className="screen with-nav">
      {offline && (
        <p className="offline-bar" role="status">
          {t(locale, 'offline.bar')}
        </p>
      )}
      <main className="home">
        <header className="home-top">
          <h1>{t(locale, 'app.name')}</h1>
          <button type="button" className="tap-outline" onClick={onSwitchLanguage}>
            {t(locale, 'app.switchLanguage')}
          </button>
        </header>
        <p className="tagline">{t(locale, 'app.tagline')}</p>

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
        </form>

        {onPhoto &&
          (photoBusy ? (
            <p className="ask-photo-status" role="status">
              {t(locale, 'photo.working')}
            </p>
          ) : offline ? (
            <p className="muted">{t(locale, 'ask.photoOffline')}</p>
          ) : (
            <label className="tap-outline ask-photo">
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) onPhoto(file)
                }}
              />
              {t(locale, 'ask.photo')}
            </label>
          ))}
        {onPhoto && !photoBusy && !offline && <p className="ask-note">{t(locale, 'ask.photoNote')}</p>}

        <section aria-labelledby="traces">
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
            <ul className="trace-list">
              {[...catalogue.filter((e) => e.kind !== 'category'), ...catalogue.filter((e) => e.kind === 'category')].map((entry) => (
                <li key={entry.item}>
                  <TraceCard entry={entry} locale={locale} onOpen={onOpen} />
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
    </div>
  )
}
