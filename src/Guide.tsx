// How to read a trace: the three line styles, the five grade words, the gaps
// we still have, sample traces, and maps. From the bottom bar, or from "?" on a
// trace, which brings you back to where you were.
import type { ReactNode } from 'react'
import { BottomNav, type Tab } from './BottomNav.tsx'
import { GRADES } from './bundle/grades.ts'
import { gradeWord, t, type Locale } from './i18n/index.ts'

function Line({ kind }: { kind: 'solid' | 'dashed' | 'cut' }) {
  return (
    <svg className="guide-line" width="56" height="14" viewBox="0 0 56 14" aria-hidden="true">
      {kind === 'cut' ? (
        <path d="M0 7 H22 L27 1 L35 13 L40 7" fill="none" stroke="currentColor" strokeWidth="2.5" />
      ) : (
        <line x1="0" y1="7" x2="56" y2="7" stroke="currentColor" strokeWidth="2.5" strokeDasharray={kind === 'dashed' ? '7 5' : undefined} />
      )}
    </svg>
  )
}

function Row({ term, text, lead }: { term: string; text: string; lead?: ReactNode }) {
  return (
    <div className="guide-row">
      {lead}
      <span className="guide-def">
        <span className="guide-term">{term}</span>
        <span className="guide-text">{text}</span>
      </span>
    </div>
  )
}

export function Guide(props: { locale: Locale; onGo: (tab: Tab) => void; onBack?: () => void; onTipsAgain: () => void }) {
  const { locale, onGo, onBack, onTipsAgain } = props
  return (
    <div className="screen with-nav">
      <main className="home guide">
        {onBack && (
          <header className="confirm-top">
            <button type="button" className="icon-btn" aria-label={t(locale, 'guide.back')} onClick={onBack}>
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                <path d="M13 3L6 10l7 7" fill="none" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </button>
          </header>
        )}
        <h1>{t(locale, 'guide.title')}</h1>

        <section aria-labelledby="guide-lines">
          <h2 id="guide-lines">{t(locale, 'guide.lines')}</h2>
          <Row lead={<Line kind="solid" />} term={gradeWord(locale, 'documented')} text={t(locale, 'guide.solid')} />
          <Row lead={<Line kind="dashed" />} term={t(locale, 'guide.dashedLabel')} text={t(locale, 'guide.dashed')} />
          <Row lead={<Line kind="cut" />} term={gradeWord(locale, 'unknown')} text={t(locale, 'guide.cut')} />
        </section>

        <section aria-labelledby="guide-words">
          <h2 id="guide-words">{t(locale, 'guide.words')}</h2>
          {GRADES.map((g) => (
            <Row key={g} term={gradeWord(locale, g)} text={t(locale, `guide.word.${g}`)} />
          ))}
          <Row term={t(locale, 'value.notRecorded')} text={t(locale, 'guide.notRecorded')} />
          <Row term={t(locale, 'guide.fromLabel')} text={t(locale, 'guide.from')} />
        </section>

        <section aria-labelledby="guide-samples">
          <h2 id="guide-samples">{t(locale, 'guide.samples')}</h2>
          <Row lead={<span className="stamp-sm">{t(locale, 'sample.short')}</span>} term="" text={t(locale, 'guide.sample')} />
        </section>

        <section aria-labelledby="guide-maps">
          <h2 id="guide-maps">{t(locale, 'guide.maps')}</h2>
          <p className="guide-text">{t(locale, 'guide.distance')}</p>
          <p className="guide-text">{t(locale, 'map.credit')}</p>
        </section>

        <p className="guide-closing">{t(locale, 'guide.closing')}</p>
        <button type="button" className="tap-outline" onClick={onTipsAgain}>
          {t(locale, 'guide.tipsAgain')}
        </button>
      </main>
      <BottomNav locale={locale} current="guide" onGo={onGo} />
    </div>
  )
}
