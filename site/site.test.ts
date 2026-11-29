// The site's pages and words: both languages complete, every key a page asks
// for present, nothing left unused, the grade words the same as the app's, and
// the structure the home page and the details page promise each other.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GRADES } from '../src/bundle/grades.ts'
import { gradeWord } from '../src/i18n/index.ts'
import { fillStrings, keysIn } from '../tools/site-html.ts'
import en from './i18n/en.json'
import es from './i18n/es-CR.json'
import { STORE_KEY } from './lang.ts'

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8')
const pages = { home: read('./index.html'), details: read('./details.html'), privacy: read('./privacy.html') }
const html = Object.values(pages).join('\n')
const scripts = readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
const script = scripts.map((f) => read(`./${f}`)).join('\n')
const css = read('./site.css')
const tables: Record<string, Record<string, string>> = { 'es-CR': es, en }

/** The outside pages a piece of HTML links to. */
const outsideLinks = (part: string) => [...part.matchAll(/<a\b[^>]*\shref="(https:\/\/[^"]+)"/g)].map((m) => m[1])
/** One <section> of a page, by its id. */
const section = (page: string, id: string) => {
  const start = page.indexOf(`id="${id}"`)
  expect(start, id).toBeGreaterThan(-1)
  return page.slice(start, page.indexOf('</section>', start))
}

describe('site text', () => {
  it('has the same keys in both languages', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort())
  })

  it('has no empty strings', () => {
    for (const [locale, table] of Object.entries(tables)) {
      for (const [key, value] of Object.entries(table)) expect(value.trim(), `${locale} ${key}`).not.toBe('')
    }
  })

  it('has every key the pages ask for', () => {
    for (const key of keysIn(html)) {
      expect(es, key).toHaveProperty([key])
      expect(en, key).toHaveProperty([key])
    }
  })

  it('has no strings the pages and their scripts never use', () => {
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
    for (const page of Object.values(pages)) expect(fillStrings(page, en)).not.toMatch(/\sdata-t="[^"]+"[^>]*>\s*<\//)
    const home = fillStrings(pages.home, en)
    expect(home).toContain('<title data-t="meta.title">Sumaclara: see what’s behind the thing in your hand</title>')
    expect(home).toMatch(/<meta name="description" data-t-content="meta.description" content="Sumaclara shows /)
    expect(fillStrings(pages.details, en)).toContain('<h1 id="det-title" data-t="det.title">Sumaclara in detail</h1>')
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

describe('site structure', () => {
  it('keeps the home page to its scenes, in order', () => {
    const ids = [...pages.home.matchAll(/<section\b[^>]*\sid="([^"]+)"/g)].map((m) => m[1])
    expect(ids).toEqual(['down', 'route', 'sure', 'why'])
    expect(pages.home).toContain('class="band sheet goal-band"')
    expect(pages.home).toContain('id="end-title"')
  })

  // The one outside link that isn't a source: the app's own listing on Google Play.
  const STORE = 'https://play.google.com/store/apps/details?id=org.sumaclara.app'
  const sourceLinks = (html: string) => outsideLinks(html).filter((href) => href !== STORE)

  it('links each figure on the home page to its source, and lists every source on the details page', () => {
    const figures = section(pages.home, 'why').split('<li').slice(1)
    expect(figures).toHaveLength(3)
    for (const figure of figures) expect(outsideLinks(figure)).toHaveLength(1)
    const listed = new Set(outsideLinks(section(pages.details, 'sources')))
    for (const href of sourceLinks(pages.home)) expect(listed, href).toContain(href)
    expect(listed.size).toBeGreaterThanOrEqual(18)
  })

  it('keeps every outside link the details page makes in its sources list', () => {
    const listed = new Set(outsideLinks(section(pages.details, 'sources')))
    for (const href of sourceLinks(pages.details)) expect(listed, href).toContain(href)
  })

  it('reaches every section of the details page from the nav menu on each page', () => {
    const ids = [...pages.details.matchAll(/<section class="band[^"]*" id="([^"]+)"/g)].map((m) => m[1])
    expect(ids).toEqual(['idea', 'figures', 'how', 'journey', 'grades', 'goal', 'principles', 'records', 'free', 'sources'])
    const menu = (page: string) => page.slice(page.indexOf('<details class="menu">'), page.indexOf('</details>'))
    for (const id of ids) {
      expect(menu(pages.home), id).toContain(`href="/details#${id}"`)
      expect(menu(pages.privacy), id).toContain(`href="/details#${id}"`)
      expect(menu(pages.details), id).toContain(`href="#${id}"`)
    }
  })

  it('links the details page and the privacy policy from the home page’s footer', () => {
    const foot = pages.home.slice(pages.home.indexOf('<footer'))
    expect(foot).toContain('href="/details"')
    expect(foot).toContain('href="/privacy"')
  })

  it('links the Android app on Google Play from the hero and the footers', () => {
    const apk = `href="${STORE}"`
    expect(pages.home.slice(pages.home.indexOf('class="hero-copy"'), pages.home.indexOf('class="demo"'))).toContain(apk)
    expect(pages.home.slice(pages.home.indexOf('<footer'))).toContain(apk)
    expect(pages.details.slice(pages.details.indexOf('<footer'))).toContain(apk)
  })

  it('writes every figure that counts up into the page, so it reads without a script', () => {
    for (const m of pages.home.matchAll(/<[^>]*\sdata-count\b[^>]*>/g)) expect(m[0]).toMatch(/data-t="[^"]+"/)
  })

  it('hides things for animation only under html.motion', () => {
    const outsideKeyframes = css.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
    for (const rule of outsideKeyframes.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const [selectors, body] = [rule[1].replace(/\/\*[\s\S]*?\*\//g, '').trim(), rule[2]]
      if (!/opacity:\s*0;|stroke-dashoffset:\s*1;|background-size:\s*0%/.test(body)) continue
      for (const selector of selectors.split(',').map((s) => s.trim())) {
        if (selector.includes('::after')) continue // a decoration, not content
        expect(selector).toMatch(/^\.motion /)
      }
    }
  })

  it('sets the motion class in each animated page’s head, only without reduced motion', () => {
    for (const page of [pages.home, pages.details]) {
      const head = page.slice(0, page.indexOf('</head>'))
      expect(head).toContain("matchMedia('(prefers-reduced-motion: no-preference)')")
      expect(head).toContain("classList.add('motion')")
    }
  })
})
