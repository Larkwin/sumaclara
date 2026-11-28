import { useCallback, useEffect, useState } from 'react'
import { Confirm } from './ask/Confirm.tsx'
import { search } from './ask/search.ts'
import type { Tab } from './BottomNav.tsx'
import type { Bundle, CatalogueEntry } from './bundle/types.ts'
import { loadBundle, loadCatalogue, loadVersion } from './data/bundles.ts'
import { preloadBaseMaps } from './maps/load.ts'
import { Home } from './Home.tsx'
import { DEFAULT_LOCALE, t, type Locale } from './i18n/index.ts'
import { SavedScreen } from './SavedScreen.tsx'
import { useOnline, useSaves } from './saves/hooks.ts'
import { saves } from './saves/instance.ts'
import type { Save } from './saves/saves.ts'
import { linkedSaveId } from './saves/share.ts'
import { newerVersion } from './saves/versions.ts'
import type { Lens } from './trace/model.ts'
import { TraceScreen, type Notice } from './trace/TraceScreen.tsx'
import './App.css'

/** Where Back from a trace goes. */
type Back = Tab | 'confirm'

type View =
  | { kind: Tab }
  | { kind: 'confirm'; query: string }
  | { kind: 'link'; failed: boolean }
  | {
      kind: 'trace'
      bundle: Bundle
      path?: string[]
      lens?: Lens
      savedCopy: boolean
      notice?: Notice
      back: Back
    }

export default function App() {
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE)
  const [catalogue, setCatalogue] = useState<CatalogueEntry[] | null>(null)
  const [error, setError] = useState(false)
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<View>(() =>
    linkedSaveId(location.pathname) ? { kind: 'link', failed: false } : { kind: 'home' },
  )
  const [toast, setToast] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const online = useOnline()
  useSaves(saves)

  const load = useCallback(() => {
    loadCatalogue()
      .then(setCatalogue)
      .catch(() => setError(true))
  }, [])

  useEffect(load, [load])
  // Base maps ship with the app; loading them now lets an open web page draw them offline.
  useEffect(preloadBaseMaps, [])
  useEffect(() => {
    saves.init().then(() => setReady(true))
  }, [])
  useEffect(() => {
    document.documentElement.lang = locale === 'en' ? 'en' : 'es'
  }, [locale])
  // Back online: send any save that couldn't be sent.
  useEffect(() => {
    if (online && ready) void saves.sendWaiting()
  }, [online, ready])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 2600)
    return () => clearTimeout(id)
  }, [toast])

  const openEntry = useCallback(
    (entry: CatalogueEntry, back: Back = 'home') =>
      loadBundle(entry)
        .then((bundle) => setView({ kind: 'trace', bundle, savedCopy: false, back }))
        .catch(() => setError(true)),
    [],
  )

  const openSaved = async (save: Save) => {
    const frozen = await saves.snapshot(save)
    if (!frozen) {
      const current = catalogue?.find((e) => e.item === save.item)
      if (current) void openEntry(current, 'saved')
      return
    }
    const newer = newerVersion(save, catalogue)
    const notice: Notice | undefined = newer
      ? { key: 'newer.notice', action: { key: 'newer.open', run: () => void openEntry(newer, 'saved') } }
      : undefined
    setView({ kind: 'trace', bundle: frozen, path: save.path, lens: save.lens, savedCopy: true, notice, back: 'saved' })
  }

  // Opened from a share link: fetch the save, then the exact version if this build still has it.
  useEffect(() => {
    const id = linkedSaveId(location.pathname)
    if (!id || !catalogue) return
    let alive = true
    saves
      .fetchShared(id)
      .then(async (shared) => {
        const current = catalogue.find((e) => e.item === shared.item)
        if (!current) throw new Error(`unknown item ${shared.item}`)
        let bundle: Bundle
        let notice: Notice | undefined
        try {
          bundle = await loadVersion(shared.item, shared.hash)
        } catch {
          bundle = await loadBundle(current)
          notice = { key: 'link.older' }
        }
        if (alive) setView({ kind: 'trace', bundle, path: shared.path, lens: shared.lens, savedCopy: false, notice, back: 'home' })
      })
      .catch(() => alive && setView({ kind: 'link', failed: true }))
    return () => {
      alive = false
    }
  }, [catalogue])

  const go = (to: Back) => {
    if (location.pathname !== '/') history.replaceState(null, '', '/')
    setView(to === 'confirm' ? { kind: 'confirm', query } : { kind: to })
  }

  let screen
  if (view.kind === 'trace') {
    const bundle = view.bundle
    const existing = saves.forItem(bundle.item)
    screen = (
      <TraceScreen
        key={`${bundle.hash}:${view.savedCopy}`}
        bundle={bundle}
        locale={locale}
        onExit={() => go(view.back)}
        onSave={async (path, lens) => (await saves.save(bundle, path, lens)).sync}
        saved={existing?.hash === bundle.hash}
        initialPath={view.path}
        initialLens={view.lens}
        savedCopy={view.savedCopy}
        offline={!online}
        notice={view.notice}
        openOther={(item) => {
          const entry = catalogue?.find((e) => e.item === item)
          return entry ? () => void openEntry(entry, view.back) : undefined
        }}
      />
    )
  } else if (view.kind === 'link') {
    screen = (
      <main className="home">
        <p role={view.failed ? 'alert' : 'status'}>{t(locale, view.failed ? 'link.error' : 'link.loading')}</p>
        {view.failed && (
          <button type="button" className="tap-outline" onClick={() => go('home')}>
            {t(locale, 'link.home')}
          </button>
        )}
      </main>
    )
  } else if (view.kind === 'confirm') {
    const all = catalogue ?? []
    screen = (
      <Confirm
        locale={locale}
        results={search(all, view.query)}
        onOpen={(entry) => void openEntry(entry, 'confirm')}
        onBack={() => go('home')}
        onGo={go}
      />
    )
  } else if (view.kind === 'saved') {
    screen = <SavedScreen saves={saves} locale={locale} onOpen={openSaved} onGo={go} onToast={setToast} />
  } else {
    screen = (
      <Home
        locale={locale}
        catalogue={catalogue}
        error={error}
        offline={!online}
        onRetry={() => {
          setError(false)
          load()
        }}
        onOpen={(entry) => void openEntry(entry)}
        onGo={go}
        onSwitchLanguage={() => setLocale(locale === 'es-CR' ? 'en' : 'es-CR')}
        query={query}
        onQuery={setQuery}
        onSearch={(q) => setView({ kind: 'confirm', query: q })}
      />
    )
  }

  return (
    <>
      {screen}
      {toast && (
        <div className="toast app-toast" role="status">
          {toast}
        </div>
      )}
    </>
  )
}
