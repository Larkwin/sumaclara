// "What it took": measures grouped as Journey, Environment, Labour, shown as
// tiles. Every tile says its grade in words; tapping it shows the source.
import type { Bundle } from '../bundle/types.ts'
import { gradeWord, t, tf, type Locale } from '../i18n/index.ts'
import { pick } from './format.ts'
import { groupsFor } from './model.ts'

export function Took(props: {
  bundle: Bundle
  locale: Locale
  rows: string[]
  group: number
  onGroup: (i: number) => void
  selected?: string
  onPick: (id: string) => void
}) {
  const { bundle, locale, rows, group, onGroup, selected, onPick } = props
  const groups = groupsFor(bundle, rows, locale)
  if (groups.length === 0) return <p className="stage-empty">{t(locale, 'took.none')}</p>
  const current = groups[Math.min(group, groups.length - 1)]

  return (
    <div className="stage-took">
      <div className="segmented" role="group" aria-label={t(locale, 'lens.took')}>
        {groups.map((g, i) => (
          <button key={g.group} type="button" aria-pressed={g === current} onClick={() => onGroup(i)}>
            {g.label}
          </button>
        ))}
      </div>
      <div className="tiles">
        {current.rows.map((r) => (
          <button
            key={r.id}
            type="button"
            className="tile"
            aria-pressed={selected === r.id}
            onClick={() => onPick(r.id)}
          >
            <span className="tile-label">{r.label}</span>
            <span className="tile-value">{r.value}</span>
            {r.claim.per && <span className="tile-per">{tf(locale, 'took.per', { per: pick(r.claim.per, locale) })}</span>}
            <span className="word">{gradeWord(locale, r.claim.grade)}</span>
            {r.claim.from && bundle.kindOf && (
              <span className="tile-from">{tf(locale, 'took.from', { name: pick(bundle.kindOf.title, locale) })}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
