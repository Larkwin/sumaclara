// What the peek card says about whatever was tapped: a part, a measure or a
// stop. Every line carries its grade in words and, where there is one, its source.
import type { Bundle, Claim, Grade } from '../bundle/types.ts'
import { gradeWord, t, tf, type Locale } from '../i18n/index.ts'
import { formatValue, pick, sourceLine } from './format.ts'
import { levelFor, stopsFor, type Level } from './model.ts'

export type Selection = { kind: 'part'; n: number } | { kind: 'row'; id: string } | { kind: 'stop'; i: number }

export interface Peek {
  title: string
  grade: Grade
  value?: string
  lines: string[]
  /** The node "Look inside" opens. */
  opens?: string
  /** The words on that button when they say more than "Look inside": where a stop leads. */
  action?: string
}

function claimLine(bundle: Bundle, label: string, claim: Claim, locale: Locale): string {
  const parts = [gradeWord(locale, claim.grade)]
  if (claim.p === 'amount') parts.unshift(formatValue(claim, locale))
  const source = sourceLine(bundle, claim, locale)
  if (source) parts.push(source)
  const reason = pick(claim.reason, locale)
  if (reason) parts.push(reason)
  return `${label}: ${parts.join(' · ')}`
}

function wouldNeed(claim: Claim, locale: Locale): string[] {
  const text = pick(claim.wouldNeed, locale)
  return text ? [tf(locale, 'peek.wouldNeed', { text })] : []
}

export function peekFor(bundle: Bundle, level: Level, sel: Selection, route: string, locale: Locale): Peek | null {
  if (sel.kind === 'part') {
    const part = level.parts.find((p) => p.n === sel.n)
    if (!part) return null
    const origin = bundle.claims[part.origin]
    const lines = [
      ...(part.note ? [part.note] : []),
      claimLine(bundle, t(locale, 'peek.origin'), origin, locale),
      claimLine(bundle, t(locale, 'peek.contains'), bundle.claims[part.contains], locale),
      ...(part.amount ? [claimLine(bundle, t(locale, 'peek.amount'), bundle.claims[part.amount], locale)] : []),
      ...wouldNeed(origin, locale),
    ]
    return { title: part.name, grade: part.grade, lines, opens: part.opens }
  }

  if (sel.kind === 'row') {
    const claim = bundle.claims[sel.id]
    if (!claim?.m) return null
    const per = pick(claim.per, locale)
    const lines = [
      ...(per ? [tf(locale, 'peek.per', { per })] : []),
      ...(sourceLine(bundle, claim, locale) ? [`${t(locale, 'peek.source')}: ${sourceLine(bundle, claim, locale)}`] : []),
      ...(pick(claim.note, locale) ? [pick(claim.note, locale)] : []),
      ...(pick(claim.reason, locale) ? [pick(claim.reason, locale)] : []),
      ...wouldNeed(claim, locale),
      ...(claim.from && bundle.kindOf ? [tf(locale, 'peek.fromCategory', { name: pick(bundle.kindOf.title, locale) })] : []),
    ]
    return {
      title: pick(bundle.measures[claim.m]?.label, locale),
      grade: claim.grade,
      value: formatValue(claim, locale),
      lines,
    }
  }

  const stop = stopsFor(bundle, route, locale)[sel.i]
  if (!stop) return null
  const opens = stop.stop.refs
    .filter((r) => r.startsWith('step:'))
    .map((r) => Object.keys(bundle.nodes).find((n) => bundle.nodes[n].step === r.slice(5)))
    .find((n): n is string => n !== undefined && n !== level.node)
  // Name where it leads, as the prototype did ("Open the wet mill", "See where it stops").
  const target = opens ? levelFor(bundle, opens, locale) : undefined
  const action = target ? (target.isEnd ? t(locale, 'peek.seeStops') : tf(locale, 'peek.openPlace', { name: target.title })) : undefined
  return { title: stop.name, grade: stop.grade, lines: stop.detail ? [stop.detail] : [], opens, action }
}
