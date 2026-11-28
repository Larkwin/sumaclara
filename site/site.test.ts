// The one-page site's words: both languages complete, every key the page asks
// for present, nothing left unused, and the grade words the same as the app's.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GRADES } from '../src/bundle/grades.ts'
import { gradeWord } from '../src/i18n/index.ts'
import { fillStrings, keysIn } from '../tools/site-html.ts'
import en from './i18n/en.json'
import es from './i18n/es-CR.json'

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8')
const script = readFileSync(new URL('./main.ts', import.meta.url), 'utf8')
const tables: Record<string, Record<string, string>> = { 'es-CR': es, en }

describe('site text', () => {
  it('has the same keys in both languages', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort())
  })

  it('has no empty strings', () => {
    for (const [locale, table] of Object.entries(tables)) {
      for (const [key, value] of Object.entries(table)) expect(value.trim(), `${locale} ${key}`).not.toBe('')
    }
  })

  it('has every key the page asks for', () => {
    for (const key of keysIn(html)) {
      expect(es, key).toHaveProperty([key])
      expect(en, key).toHaveProperty([key])
    }
  })

  it('has no strings the page and its script never use', () => {
    const used = new Set(keysIn(html))
    const unused = Object.keys(es).filter((key) => !used.has(key) && !script.includes(`'${key}'`))
    expect(unused).toEqual([])
  })

  it('names the grades exactly as the app does', () => {
    for (const g of GRADES) {
      expect(es[`grade.${g}` as keyof typeof es]).toBe(gradeWord('es-CR', g))
      expect(en[`grade.${g}` as keyof typeof en]).toBe(gradeWord('en', g))
    }
  })

  it('fills every element and attribute at build time, leaving none empty', () => {
    const filled = fillStrings(html, en)
    expect(filled).not.toMatch(/\sdata-t="[^"]+"[^>]*>\s*<\//)
    expect(filled).toContain('<title data-t="meta.title">Sumaclara: see what’s behind the thing in your hand</title>')
    expect(filled).toMatch(/<meta name="description" data-t-content="meta.description" content="Sumaclara shows /)
  })

  it('refuses to build with a key that has no text', () => {
    expect(() => fillStrings('<p data-t="nope"></p>', en)).toThrow(/nope/)
  })
})
