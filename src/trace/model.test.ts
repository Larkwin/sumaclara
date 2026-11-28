// The trace screen's view model, run on the real coffee and battery bundles.
// The same functions serve both: nothing is special-cased per item.
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { check } from '../../tools/lib/check.ts'
import { compileItem } from '../../tools/lib/compile.ts'
import { loadDir } from '../../tools/lib/load.ts'
import type { Bundle, Claim } from '../bundle/types.ts'
import { formatValue, sourceLine } from './format.ts'
import { depthFor, groupsFor, levelFor, stopsFor } from './model.ts'
import { peekFor } from './peek.ts'

const ds = loadDir(fileURLToPath(new URL('../../data', import.meta.url)))
const report = check(ds)
const coffee: Bundle = compileItem(ds, report.items['cafe-tarrazu-taza'])
const battery: Bundle = compileItem(ds, report.items['bateria-marca-aa'])

describe('one view model for every item', () => {
  it('opens the coffee on its four parts, with line styles from the origin grades', () => {
    const level = levelFor(coffee, coffee.root, 'en')
    expect(level.parts.map((p) => [p.n, p.line])).toEqual([
      [1, 'dashed'],
      [2, 'dashed'],
      [3, 'solid'],
      [4, 'dashed'],
    ])
    expect(level.parts.find((p) => p.n === 3)?.opens).toBe('cafe-molido')
    expect(level.isEnd).toBe(false)
  })

  it('opens the battery the same way, with a cut where the origin is unknown', () => {
    const level = levelFor(battery, battery.root, 'en')
    expect(level.parts.map((p) => p.line)).toEqual(['dashed', 'cut', 'dashed', 'solid'])
  })

  it('shows five levels deep for both, the last one where the record stops', () => {
    for (const b of [coffee, battery]) {
      const dots = depthFor(b, [b.root], 'es-CR')
      expect(dots).toHaveLength(5)
      expect(dots[0].state).toBe('current')
      expect(dots.at(-1)?.last).toBe(true)
      expect(levelFor(b, dots.at(-1)!.node, 'es-CR').isEnd).toBe(true)
    }
  })

  it('writes the reason where the record stops', () => {
    const end = levelFor(coffee, 'cerezas', 'es-CR')
    expect(end.reason).toContain('registros privados')
    expect(end.endPlace).toBe('Zona de Los Santos')
  })

  it('groups the item measures as journey, environment and labour', () => {
    const groups = groupsFor(battery, battery.took, 'en')
    expect(groups.map((g) => g.group)).toEqual(['journey', 'environment', 'labour'])
  })

  it('lists the battery stops in order, names countries from their code', () => {
    const stops = stopsFor(battery, 'metales-catodo', 'en')
    expect(stops[0].mark).toBe('unknown')
    expect(stops[0].name).toBe('Place unknown')
    expect(stops[1].name).toBe('Ontario')
    // The segment out of an unknown place is cut.
    expect(stops[1].arrive).toBe('cut')
    expect(stops.at(-1)?.name).toBe('Shop in San José')
  })
})

describe('values in words', () => {
  const claim = (c: Partial<Claim>): Claim => ({ p: 'measure', grade: 'typical', ...c })

  it('writes Unknown where a value would be', () => {
    expect(formatValue(claim({ grade: 'unknown', value: null }), 'en')).toBe('Unknown')
    expect(formatValue(claim({ grade: 'unknown', value: null }), 'es-CR')).toBe('Desconocido')
  })

  it('says a gap in our record is not recorded yet', () => {
    expect(formatValue(claim({ value: { placeholder: '[##]' } }), 'en')).toBe('Not recorded yet')
  })

  it('keeps "at least" on calculated minimums', () => {
    const c = claim({ value: { n: 3 }, calc: { basis: 'count', atLeast: true } })
    expect(formatValue(c, 'en')).toBe('at least 3')
    expect(formatValue(c, 'es-CR')).toBe('al menos 3')
  })

  it('writes shares as "n of m" and adds units', () => {
    expect(formatValue(claim({ value: { n: 3, of: 4 } }), 'en')).toBe('3 of 4')
    expect(formatValue(claim({ value: { n: 26733 }, unit: 'km' }), 'en')).toBe('26,733 km')
    expect(formatValue(claim({ value: { n: 92 }, unit: '%' }), 'en')).toBe('92%')
    expect(formatValue(claim({ value: { n: 310 }, unit: 'g CO2e' }), 'en')).toBe('310 g CO₂e')
  })
})

describe('the peek card', () => {
  it('gives a part its origin grade and source, and a way in', () => {
    const level = levelFor(battery, battery.root, 'en')
    const peek = peekFor(battery, level, { kind: 'part', n: 1 }, 'metales-catodo', 'en')
    expect(peek?.grade).toBe('disclosed')
    expect(peek?.opens).toBe('metales-catodo')
    expect(peek?.lines.some((l) => l.startsWith('Origin: Company says · BRAND1 report (sample)'))).toBe(true)
  })

  it('explains how a calculated figure was worked out', () => {
    const level = levelFor(battery, battery.root, 'en')
    const peek = peekFor(battery, level, { kind: 'row', id: 'route/metales-catodo:distance' }, 'metales-catodo', 'en')
    expect(peek?.lines.join(' ')).toContain('shortest distance between stops')
  })
})

describe('source names', () => {
  const claim = { grade: 'disclosed', src: 's-muestra-informe-marca' } as Claim

  it('are shown in the screen language', () => {
    expect(sourceLine(battery, claim, 'en')).toBe('BRAND1 report (sample)')
    expect(sourceLine(battery, claim, 'es-CR')).toBe('Informe de BRAND1 (muestra)')
  })

  it('still read from a trace saved before they were translated', () => {
    const old = { ...battery, sources: { 's-muestra-informe-marca': { ...battery.sources['s-muestra-informe-marca'], name: 'Informe de BRAND1 (muestra)' } } } as unknown as Bundle
    expect(sourceLine(old, claim, 'en')).toBe('Informe de BRAND1 (muestra)')
  })
})
