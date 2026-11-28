import { describe, expect, it } from 'vitest'
import { GRADES, gradeWord, messages, t } from './index'

describe('screen text', () => {
  it('has the same keys in every language', () => {
    const source = Object.keys(messages['es-CR']).sort()
    for (const [locale, table] of Object.entries(messages)) {
      expect(Object.keys(table).sort(), locale).toEqual(source)
    }
  })

  it('has no empty strings', () => {
    for (const [locale, table] of Object.entries(messages)) {
      for (const [key, value] of Object.entries(table)) {
        expect(value.trim(), `${locale} ${key}`).not.toBe('')
      }
    }
  })

  it('names all five grades in words', () => {
    expect(GRADES.map((g) => gradeWord('es-CR', g))).toEqual([
      'Probado',
      'La empresa dice',
      'Típico',
      'Estimación',
      'Desconocido',
    ])
    expect(GRADES.map((g) => gradeWord('en', g))).toEqual([
      'Proven',
      'Company says',
      'Typical',
      'Estimate',
      'Unknown',
    ])
  })

  it('looks up a key in the requested language', () => {
    expect(t('en', 'sample.stamp')).toBe('Sample · fictional data')
  })
})
