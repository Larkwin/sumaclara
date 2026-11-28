// Words for values, grades and sources. Unknown is written out where a value
// would be; a gap in our own record says "Not recorded yet" instead.
import type { Bundle, Claim, Text } from '../bundle/types.ts'
import { dataLocale, gradeWord, t, tf, type Locale } from '../i18n/index.ts'

export function pick(text: Text | undefined, locale: Locale): string {
  if (!text) return ''
  return (dataLocale(locale) === 'en' ? text.en : undefined) ?? text.es
}

function number(n: number, locale: Locale): string {
  return new Intl.NumberFormat(locale).format(n)
}

/** Units as people read them: CO₂e with a subscript two. */
export function unitText(unit: string): string {
  return unit.replace('CO2', 'CO₂')
}

function withUnit(value: string, unit: string | undefined, locale: Locale): string {
  if (!unit) return value
  unit = unitText(unit)
  if (unit === '%' && locale === 'en') return `${value}%`
  return `${value} ${unit}`
}

/** The value of a claim as words, the way a tile or a peek card shows it. */
export function formatValue(claim: Claim, locale: Locale): string {
  const v = claim.value
  if (v === null || (v === undefined && claim.grade === 'unknown')) return t(locale, 'value.unknown')
  if (v === undefined) return ''
  if (v.placeholder !== undefined) return t(locale, 'value.notRecorded')
  let out: string
  if (v.n !== undefined && v.of !== undefined) out = tf(locale, 'value.of', { n: v.n, of: v.of })
  else if (v.n !== undefined) out = withUnit(number(v.n, locale), claim.unit, locale)
  else if (v.lo !== undefined && v.hi !== undefined) {
    out = withUnit(`${number(v.lo, locale)}–${number(v.hi, locale)}`, claim.unit, locale)
  } else if (v.text) out = pick(v.text, locale)
  else if (v.list) out = v.list.map((x) => pick(x, locale)).join(', ')
  else if (v.yes !== undefined) out = t(locale, v.yes ? 'value.yes' : 'value.no')
  else out = ''
  return claim.calc?.atLeast ? tf(locale, 'value.atLeast', { value: out }) : out
}

export function gradeOf(claim: Claim, locale: Locale): string {
  return gradeWord(locale, claim.grade)
}

/** Where a claim comes from, in one line: source and date, or how it was calculated. */
export function sourceLine(bundle: Bundle, claim: Claim, locale: Locale): string {
  if (claim.calc) return t(locale, claim.calc.basis === 'great-circle' ? 'calc.greatCircle' : 'calc.count')
  if (!claim.src) return claim.grade === 'unknown' ? '' : t(locale, 'value.notRecorded')
  const s = bundle.sources[claim.src]
  if (!s) return ''
  const name = typeof s.name === 'string' ? s.name : pick(s.name, locale)
  return s.published ? `${name} · ${s.published}` : name
}

export function placeName(bundle: Bundle, placeId: string | undefined, locale: Locale): string {
  if (!placeId) return ''
  const place = bundle.places[placeId]
  if (!place) return ''
  if (place.name) return pick(place.name, locale)
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(place.iso2) ?? place.iso2
  } catch {
    return place.iso2
  }
}
