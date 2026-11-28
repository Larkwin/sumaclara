// A plain list of the traces in the catalogue. Stands in for Ask (photo and
// search) and Confirm, which come later.
import { BottomNav, type Tab } from './BottomNav.tsx'
import type { CatalogueEntry } from './bundle/types.ts'
import { t, type Locale } from './i18n/index.ts'
import { pick } from './trace/format.ts'

export function Home(props: {
  locale: Locale
  catalogue: CatalogueEntry[] | null
  error: boolean
  offline: boolean
  onRetry: () => void
  onOpen: (entry: CatalogueEntry) => void
  onGo: (tab: Tab) => void
  onSwitchLanguage: () => void
}) {
  const { locale, catalogue, error, offline, onRetry, onOpen, onGo, onSwitchLanguage } = props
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
                  <button type="button" className="trace-card" onClick={() => onOpen(entry)}>
                    <span className="trace-card-title">{pick(entry.title, locale)}</span>
                    <span className="trace-card-tags">
                      {entry.variant && <span className="trace-card-variant">{pick(entry.variant, locale)}</span>}
                      {entry.sample && <span className="stamp-sm">{t(locale, 'sample.stamp')}</span>}
                      {entry.kind === 'category' && <span className="tag">{t(locale, 'home.category')}</span>}
                      {entry.status === 'draft' && <span className="tag">{t(locale, 'home.draft')}</span>}
                    </span>
                    <span className="chev" aria-hidden="true">
                      ›
                    </span>
                  </button>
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
