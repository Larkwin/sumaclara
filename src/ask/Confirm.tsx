// Confirm: what a search found, before the trace opens. Several records of one
// product are listed together as possibly the same; the category traces that
// fit come last, marked Typical. A search that finds nothing says so; the
// category offer for an unlisted object comes with photo matching, which names it.
// When no product's own trace was found, the person can ask for one (request.ts).
import { useState } from 'react'
import type { CatalogueEntry } from '../bundle/types.ts'
import { t, tf, type Locale } from '../i18n/index.ts'
import type { PhotoMatch } from './photo.ts'
import { alreadyAsked, markAsked, requestText, type Via } from './request.ts'
import type { Results } from './search.ts'
import { TraceCard } from './TraceCard.tsx'

export function Confirm(props: {
  locale: Locale
  results: Results
  /** Set when the results came from a photo: Confirm then speaks of the photo. */
  photo?: { url: string; match: PhotoMatch }
  onOpen: (entry: CatalogueEntry) => void
  onBack: () => void
  /** Ask for a trace of this name. Unset without the server, or offline. */
  onRequest?: (text: string, via: Via) => Promise<void>
}) {
  const { locale, results, photo, onOpen, onBack, onRequest } = props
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
        {results.products.length === 0 && onRequest && (
          <AskForTrace locale={locale} text={requestText(q, photo?.match)} via={photo ? 'photo' : 'search'} onRequest={onRequest} />
        )}
      </main>
    </div>
  )
}

/** Ask for a trace we don't have: the name only, shown before it is sent. */
function AskForTrace(props: { locale: Locale; text: string | null; via: Via; onRequest: (text: string, via: Via) => Promise<void> }) {
  const { locale, text, via, onRequest } = props
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>(() => (text && alreadyAsked(text) ? 'sent' : 'idle'))
  if (!text) return null
  const send = async () => {
    setState('sending')
    try {
      await onRequest(text, via)
      markAsked(text)
      setState('sent')
    } catch {
      setState('failed')
    }
  }
  return (
    <section className="ask-request" aria-labelledby="ask-request-h">
      <h2 id="ask-request-h">{t(locale, 'request.heading')}</h2>
      {state === 'sent' ? (
        <p role="status">{tf(locale, 'request.sent', { text })}</p>
      ) : (
        <>
          <p className="muted">{t(locale, 'request.lead')}</p>
          <button type="button" className="tap-outline" disabled={state === 'sending'} onClick={() => void send()}>
            {state === 'sending' ? t(locale, 'request.sending') : tf(locale, 'request.button', { text })}
          </button>
          {state === 'failed' && <p role="alert">{t(locale, 'request.failed')}</p>}
          <p className="ask-note">{t(locale, 'request.keeps')}</p>
        </>
      )}
    </section>
  )
}
