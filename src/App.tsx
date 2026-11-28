import { useCallback, useEffect, useState } from 'react'
import type { Bundle, CatalogueEntry } from './bundle/types.ts'
import { loadBundle, loadCatalogue } from './data/bundles.ts'
import { Home } from './Home.tsx'
import type { Locale } from './i18n/index.ts'
import { TraceScreen } from './trace/TraceScreen.tsx'
import './App.css'

export default function App() {
  const [locale, setLocale] = useState<Locale>('es-CR')
  const [catalogue, setCatalogue] = useState<CatalogueEntry[] | null>(null)
  const [error, setError] = useState(false)
  const [open, setOpen] = useState<Bundle | null>(null)

  const load = useCallback(() => {
    loadCatalogue()
      .then(setCatalogue)
      .catch(() => setError(true))
  }, [])

  useEffect(load, [load])
  const retry = () => {
    setError(false)
    load()
  }
  useEffect(() => {
    document.documentElement.lang = locale === 'en' ? 'en' : 'es'
  }, [locale])

  if (open) return <TraceScreen key={open.hash} bundle={open} locale={locale} onExit={() => setOpen(null)} />

  return (
    <Home
      locale={locale}
      catalogue={catalogue}
      error={error}
      onRetry={retry}
      onOpen={(entry) =>
        loadBundle(entry)
          .then(setOpen)
          .catch(() => setError(true))
      }
      onSwitchLanguage={() => setLocale(locale === 'es-CR' ? 'en' : 'es-CR')}
    />
  )
}
