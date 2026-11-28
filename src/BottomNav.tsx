import { t, type Locale } from './i18n/index.ts'

export type Tab = 'home' | 'saved' | 'guide'

const TABS: { tab: Tab; label: 'nav.trace' | 'nav.saved' | 'nav.guide'; icon: string }[] = [
  { tab: 'home', label: 'nav.trace', icon: 'M9 2.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M14 14l4.5 4.5' },
  { tab: 'saved', label: 'nav.saved', icon: 'M5 2h10v16l-5-4-5 4z' },
  // Line styles: solid, dashed, and the cut where the record stops.
  { tab: 'guide', label: 'nav.guide', icon: 'M2 5h16M2 10h4M9 10h4M16 10h2M2 15h7l2-3 2 6 2-3h3' },
]

export function BottomNav({ locale, current, onGo }: { locale: Locale; current: Tab; onGo: (tab: Tab) => void }) {
  return (
    <nav className="bottom-nav" aria-label={t(locale, 'nav.label')}>
      {TABS.map(({ tab, label, icon }) => (
        <button key={tab} type="button" aria-current={current === tab ? 'page' : undefined} onClick={() => onGo(tab)}>
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <path d={icon} fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
          {t(locale, label)}
        </button>
      ))}
    </nav>
  )
}
