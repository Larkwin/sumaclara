import { useCallback, useEffect, useState } from 'react'
import { Confirm } from './ask/Confirm.tsx'
import { matchPhoto, photoResults, shrink, type PhotoMatch } from './ask/photo.ts'
import { sendRequest } from './ask/request.ts'
import { search } from './ask/search.ts'
import type { Tab } from './BottomNav.tsx'
import type { Bundle, CatalogueEntry } from './bundle/types.ts'
import { loadBundle, loadCatalogue, loadVersion } from './data/bundles.ts'
import { preloadBaseMaps } from './maps/load.ts'
import { Home } from './Home.tsx'
import { DEFAULT_LOCALE, t, type Locale } from './i18n/index.ts'
import { Guide } from './Guide.tsx'
import { SavedScreen } from './SavedScreen.tsx'
import { useOnline, useSaves } from './saves/hooks.ts'
import { saves } from './saves/instance.ts'
import type { Save } from './saves/saves.ts'
import { linkedSaveId } from './saves/share.ts'
import { newerVersion } from './saves/versions.ts'
import type { Lens } from './trace/model.ts'
import { TraceScreen, type Notice } from './trace/TraceScreen.tsx'
import { setTipsSeen } from './trace/tips.ts'
import { Toast, TOAST_MS } from './Toast.tsx'
import './App.css'

/** Where Back from a trace goes. */
type Back = Tab | 'confirm'

type TraceView = Extract<View, { kind: 'trace' }>

type View =
  | { kind: 'home' }
  | { kind: 'saved' }
  /** How to read; `from` is the trace it was opened from, to go back to. */
  | { kind: 'guide'; from?: TraceView }
  | { kind: 'confirm'; query: string; photo?: { url: string; match: PhotoMatch } }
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

/** The API the app talks to: saves, share links and photo matching. Unset, it works on its own. */
const API_BASE = import.meta.env.VITE_SYNC_URL as string | undefined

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
  // The last Confirm, so Back from a trace opened there returns to it.
  const [lastConfirm, setLastConfirm] = useState<Extract<View, { kind: 'confirm' }> | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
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
    const id = setTimeout(() => setToast(null), TOAST_MS)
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
    setView(to === 'confirm' && lastConfirm ? lastConfirm : { kind: to === 'confirm' ? 'home' : to })
  }
  const confirm = (next: Extract<View, { kind: 'confirm' }>) => {
    setLastConfirm(next)
    setView(next)
  }

  const askPhoto = async (file: File) => {
    if (!API_BASE) return
    setPhotoBusy(true)
    try {
      const { base64, url } = await shrink(file)
      const match = await matchPhoto(API_BASE, base64)
      confirm({ kind: 'confirm', query: match.labelText ?? match.objectType, photo: { url, match } })
    } catch {
      setToast(t(locale, 'photo.failed'))
    } finally {
      setPhotoBusy(false)
    }
  }

  // Screens slide in from the right going deeper, from the left coming back.
  const viewKey =
    view.kind === 'trace'
      ? `trace:${view.bundle.hash}:${view.savedCopy}`
      : view.kind === 'confirm'
        ? `confirm:${view.photo ? view.photo.url.length : view.query}`
        : view.kind === 'guide'
          ? `guide:${view.from ? 'trace' : 'tab'}`
          : view.kind
  const depth = view.kind === 'trace' ? 2 : view.kind === 'confirm' ? 1 : view.kind === 'guide' && view.from ? 3 : 0
  const [shown, setShown] = useState({ key: viewKey, depth, dir: 'f' as 'f' | 'b' })
  if (shown.key !== viewKey) setShown({ key: viewKey, depth, dir: depth >= shown.depth ? 'f' : 'b' })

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
        onGuide={(path, lens) => setView({ kind: 'guide', from: { ...view, path, lens } })}
        hasSaves={saves.all().length > 0}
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
        results={view.photo ? photoResults(all, view.photo.match) : search(all, view.query)}
        photo={view.photo}
        onOpen={(entry) => void openEntry(entry, 'confirm')}
        onBack={() => go('home')}
        onRequest={API_BASE && online ? (text, via) => sendRequest(API_BASE, text, via) : undefined}
      />
    )
  } else if (view.kind === 'guide') {
    const from = view.from
    screen = (
      <Guide
        locale={locale}
        onGo={go}
        onBack={from ? () => setView(from) : undefined}
        onTipsAgain={() => {
          setTipsSeen(false)
          setToast(t(locale, 'guide.tipsReset'))
        }}
      />
    )
  } else if (view.kind === 'saved') {
    const sample = catalogue?.find((e) => e.sample && e.status === 'published' && e.kind !== 'category')
    screen = (
      <SavedScreen
        saves={saves}
        locale={locale}
        onOpen={openSaved}
        onGo={go}
        onToast={setToast}
        onOpenSample={sample ? () => void openEntry(sample, 'saved') : undefined}
      />
    )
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
        onLanguage={setLocale}
        query={query}
        onQuery={setQuery}
        onSearch={(q) => confirm({ kind: 'confirm', query: q })}
        onPhoto={API_BASE ? (file) => void askPhoto(file) : undefined}
        photoBusy={photoBusy}
      />
    )
  }

  return (
    <>
      <div key={shown.key} className={`scr scr-${shown.dir}`}>
        {screen}
      </div>
      {toast && <Toast text={toast} />}
    </>
  )
}
