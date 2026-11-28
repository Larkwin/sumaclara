// One trace in a list, on Ask and on Confirm: its title, what tells it apart,
// and its stamps. A category trace is outlined dashed and marked Typical.
import type { CatalogueEntry } from '../bundle/types.ts'
import { t, tf, type Locale } from '../i18n/index.ts'
import { pick } from '../trace/format.ts'

export function TraceCard(props: { entry: CatalogueEntry; locale: Locale; onOpen: (entry: CatalogueEntry) => void }) {
  const { entry, locale, onOpen } = props
  const category = entry.kind === 'category'
  return (
    <button type="button" className={`trace-card${category ? ' category' : ''}`} onClick={() => onOpen(entry)}>
      <span className="trace-card-title">{pick(entry.title, locale)}</span>
      <span className="trace-card-tags">
        {entry.variant && <span className="trace-card-variant">{pick(entry.variant, locale)}</span>}
        {!category && entry.levels && <span className="trace-card-meta">{tf(locale, new Intl.PluralRules(locale).select(entry.levels) === 'one' ? 'confirm.exact.one' : 'confirm.exact.other', { n: entry.levels })}</span>}
        {category && <span className="trace-card-variant">{t(locale, 'confirm.category')}</span>}
        {entry.sample && <span className="stamp-sm">{t(locale, 'sample.stamp')}</span>}
        {category && <span className="tag">{t(locale, 'confirm.categoryTag')}</span>}
        {entry.status === 'draft' && <span className="tag">{t(locale, 'home.draft')}</span>}
      </span>
      <span className="chev" aria-hidden="true">
        ›
      </span>
    </button>
  )
}
