import { useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { GRADES, gradeWord, t, type Locale } from './i18n'
import './App.css'

// Placeholder shell: proves the theme, bundled fonts, Spanish-first strings
// and the native bridge work on every platform. The real screens replace it.
export default function App() {
  const [locale, setLocale] = useState<Locale>('es-CR')
  const other: Locale = locale === 'es-CR' ? 'en' : 'es-CR'

  return (
    <main className="shell" lang={locale === 'es-CR' ? 'es' : 'en'}>
      <header className="shell-top">
        <h1>{t(locale, 'app.name')}</h1>
        <button type="button" className="tap" onClick={() => setLocale(other)}>
          {t(locale, 'app.switchLanguage')}
        </button>
      </header>

      <p className="tagline">{t(locale, 'app.tagline')}</p>

      <p className="stamp">{t(locale, 'sample.stamp')}</p>

      <section aria-labelledby="grades">
        <h2 id="grades">{t(locale, 'grade.heading')}</h2>
        <ul className="grades">
          {GRADES.map((g) => (
            <li key={g}>{gradeWord(locale, g)}</li>
          ))}
        </ul>
      </section>

      <footer className="shell-foot">
        <p>{t(locale, 'app.skeleton')}</p>
        <p>
          {t(locale, 'app.platform')}: {Capacitor.getPlatform()}
        </p>
      </footer>
    </main>
  )
}
