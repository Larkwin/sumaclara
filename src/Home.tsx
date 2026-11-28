// Ask: search the catalogue by name, or open a trace from the list. Search runs
// on the phone, so it works offline. Photo matching comes next.
import { BottomNav, type Tab } from './BottomNav.tsx'
import type { CatalogueEntry } from './bundle/types.ts'
import { terms } from './ask/search.ts'
import { TraceCard } from './ask/TraceCard.tsx'
import { t, type Locale } from './i18n/index.ts'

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
}) {
  const { locale, catalogue, error, offline, onRetry, onOpen, onGo, onSwitchLanguage, query, onQuery, onSearch } = props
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
      </main>
      <BottomNav locale={locale} current="home" onGo={onGo} />
    </div>
  )
}
