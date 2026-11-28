import { t, type Locale } from './i18n/index.ts'

export type Tab = 'home' | 'saved'

const ICONS: Record<Tab, string> = {
  home: 'M9 2.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M14 14l4.5 4.5',
  saved: 'M5 2h10v16l-5-4-5 4z',
}

export function BottomNav({ locale, current, onGo }: { locale: Locale; current: Tab; onGo: (tab: Tab) => void }) {
  return (
    <nav className="bottom-nav" aria-label={t(locale, 'nav.label')}>
      {(['home', 'saved'] as const).map((tab) => (
        <button
          key={tab}
          type="button"
          aria-current={current === tab ? 'page' : undefined}
          onClick={() => current !== tab && onGo(tab)}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <path d={ICONS[tab]} fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
          {t(locale, tab === 'home' ? 'nav.trace' : 'nav.saved')}
        </button>
      ))}
    </nav>
  )
}
