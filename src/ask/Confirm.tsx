// Confirm: what a search found, before the trace opens. Several records of one
// product are listed together as possibly the same; the category traces that
// fit come last, marked Typical. A search that finds nothing says so; the
// category offer for an unlisted object comes with photo matching, which names it.
import type { CatalogueEntry } from '../bundle/types.ts'
import { t, tf, type Locale } from '../i18n/index.ts'
import type { PhotoMatch } from './photo.ts'
import type { Results } from './search.ts'
import { TraceCard } from './TraceCard.tsx'

export function Confirm(props: {
  locale: Locale
  results: Results
  /** Set when the results came from a photo: Confirm then speaks of the photo. */
  photo?: { url: string; match: PhotoMatch }
  onOpen: (entry: CatalogueEntry) => void
  onBack: () => void
}) {
  const { locale, results, photo, onOpen, onBack } = props
  const none = results.products.length === 0 && results.categories.length === 0
  const q = results.query.trim()

  let heading = none ? tf(locale, 'confirm.none', { q }) : t(locale, 'confirm.heading')
  let tagline = none ? t(locale, 'confirm.noneHint') : tf(locale, 'confirm.asked', { q })
  if (photo) {
    const label = photo.match.labelText
    const read = label ? tf(locale, 'photo.read', { text: label }) : ''
    if (results.products.length) {
      heading = t(locale, 'photo.heading')
      tagline = read
    } else if (results.categories.length) {
      heading = t(locale, label ? 'photo.noBrand' : 'photo.noExact')
      tagline = [read, t(locale, 'photo.typical')].filter(Boolean).join(' ')
    } else {
      heading = t(locale, 'photo.none')
      tagline = [read, t(locale, 'photo.tryName')].filter(Boolean).join(' ')
    }
  }

  return (
    <div className="screen scrolls">
      <main className="home confirm">
        <header className="confirm-top">
          <button type="button" className="icon-btn" aria-label={t(locale, 'confirm.back')} onClick={onBack}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M13 3L6 10l7 7" fill="none" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          </button>
        </header>
        {/* What was asked, echoed back as in the prototype. */}
        <div className="confirm-echo">
          <span className="kicker">{t(locale, photo ? 'confirm.youPhotographed' : 'confirm.youAsked')}</span>
          {photo ? <img className="confirm-photo" src={photo.url} alt={t(locale, 'photo.alt')} /> : <span className="echo-box">{q}</span>}
        </div>
        <h1>{heading}</h1>
        {tagline && (photo || none) && <p className="tagline">{tagline}</p>}

        <ul className="trace-list" aria-label={t(locale, 'confirm.heading')}>
          {results.products.map((group) =>
            group.entries.length > 1 ? (
              <li key={group.product} className="confirm-group">
                <p className="confirm-records">{tf(locale, 'confirm.records', { n: group.entries.length })}</p>
                <ul className="trace-list">
                  {group.entries.map((e) => (
                    <li key={e.item}>
                      <TraceCard entry={e} locale={locale} onOpen={onOpen} />
                    </li>
                  ))}
                </ul>
              </li>
            ) : (
              <li key={group.product}>
                <TraceCard entry={group.entries[0]} locale={locale} onOpen={onOpen} />
              </li>
            ),
          )}
          {results.categories.map((e) => (
            <li key={e.item}>
              <TraceCard entry={e} locale={locale} onOpen={onOpen} />
            </li>
          ))}
        </ul>
        {none ? (
          <button type="button" className="tap-outline" onClick={onBack}>
            {t(locale, 'confirm.back')}
          </button>
        ) : (
          <p className="muted">{t(locale, 'confirm.notHere')}</p>
        )}
      </main>
    </div>
  )
}
