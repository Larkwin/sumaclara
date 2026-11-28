// The one-page site's words: both languages complete, every key the page asks
// for present, nothing left unused, and the grade words the same as the app's.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GRADES } from '../src/bundle/grades.ts'
import { gradeWord } from '../src/i18n/index.ts'
import { fillStrings, keysIn } from '../tools/site-html.ts'
import en from './i18n/en.json'
import es from './i18n/es-CR.json'
import { STORE_KEY } from './lang.ts'

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8')
const pages = { home: read('./index.html'), privacy: read('./privacy.html') }
const html = Object.values(pages).join('\n')
const script = ['./main.ts', './lang.ts', './privacy.ts'].map(read).join('\n')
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
    expect(fillStrings(pages.privacy, en)).not.toMatch(/\sdata-t="[^"]+"[^>]*>\s*<\//)
    const filled = fillStrings(pages.home, en)
    expect(filled).not.toMatch(/\sdata-t="[^"]+"[^>]*>\s*<\//)
    expect(filled).toContain('<title data-t="meta.title">Sumaclara: see what’s behind the thing in your hand</title>')
    expect(filled).toMatch(/<meta name="description" data-t-content="meta.description" content="Sumaclara shows /)
  })

  it('names, in the privacy policy, the one key the site stores in a browser', () => {
    for (const table of Object.values(tables)) {
      expect(table['pv.lang.text']).toContain(STORE_KEY)
      expect(table['pv.cookies.1.what']).toContain(STORE_KEY)
    }
  })

  it('refuses to build with a key that has no text', () => {
    expect(() => fillStrings('<p data-t="nope"></p>', en)).toThrow(/nope/)
  })
})
