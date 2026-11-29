// The site's pages (site/*.html) keep their words in site/i18n, Spanish
// first, like the app. Its HTML is written with empty elements carrying
// data-t="key"; this fills them with English when Vite serves or builds the
// page, so the page reads in full before any script runs. The site's script
// switches languages from the same files.
//
// Attributes work the same way: data-t-aria-label="key" writes aria-label,
// data-t-content="key" writes content (for <meta>), data-t-href="key" writes a
// link that differs by language (a source's Spanish edition).
//
// It also answers /about, /details, /privacy and /pitch in dev and preview, as
// CloudFront does in production (infra/lib/routing.ts).
import { readFileSync } from 'node:fs'
import type { Connect, Plugin } from 'vite'

export type Strings = Record<string, string>

const EMPTY_ELEMENT = /<([a-z][a-z0-9]*)\b([^>]*?)\sdata-t="([^"]+)"([^>]*)>\s*<\/\1>/g
const ATTRIBUTE = /\sdata-t-([a-z-]+)="([^"]+)"/g

function escapeAttribute(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

function lookup(strings: Strings, key: string): string {
  const text = strings[key]
  if (text === undefined) throw new Error(`site: no text for "${key}" in site/i18n`)
  return text
}

/** Fill every data-t element and data-t-* attribute from one language's strings. */
export function fillStrings(html: string, strings: Strings): string {
  return html
    .replace(EMPTY_ELEMENT, (_all, tag: string, before: string, key: string, after: string) => {
      return `<${tag}${before} data-t="${key}"${after}>${lookup(strings, key)}</${tag}>`
    })
    .replace(ATTRIBUTE, (_all, attr: string, key: string) => {
      return ` data-t-${attr}="${key}" ${attr}="${escapeAttribute(lookup(strings, key))}"`
    })
}

/** Every key the page asks for, in elements and attributes. */
export function keysIn(html: string): string[] {
  const keys = new Set<string>()
  for (const m of html.matchAll(/\sdata-t(?:-[a-z-]+)?="([^"]+)"/g)) keys.add(m[1])
  return [...keys]
}

const SITE_PAGE = /[\\/]site[\\/](index|details|privacy)\.html$/
const ABOUT = /^\/about\/?(\?.*)?$/
const DETAILS = /^\/details\/?(\?.*)?$/
const PRIVACY = /^\/privacy\/?(\?.*)?$/
const PITCH = /^\/pitch\/?(\?.*)?$/
const APP = /^\/app\/?(\?.*)?$/

// /about serves the site, /details its long version, /privacy its privacy
// page, /pitch the pitch deck; /app, where the site's buttons point, goes to
// the app.
// In production the app has its own host (app.<domain>); locally it is /.
const rewriteAbout: Connect.NextHandleFunction = (req, res, next) => {
  const about = req.url?.match(ABOUT)
  if (about) req.url = `/site/index.html${about[1] ?? ''}`
  const details = req.url?.match(DETAILS)
  if (details) req.url = `/site/details.html${details[1] ?? ''}`
  const privacy = req.url?.match(PRIVACY)
  if (privacy) req.url = `/site/privacy.html${privacy[1] ?? ''}`
  const pitch = req.url?.match(PITCH)
  if (pitch) req.url = `/site/pitch.html${pitch[1] ?? ''}`
  if (APP.test(req.url ?? '')) {
    res.statusCode = 302
    res.setHeader('Location', '/')
    res.end()
    return
  }
  next()
}

export function siteStrings(): Plugin {
  const english = new URL('../site/i18n/en.json', import.meta.url)
  return {
    name: 'trace-site-strings',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        if (!SITE_PAGE.test(ctx.filename)) return html
        return fillStrings(html, JSON.parse(readFileSync(english, 'utf8')) as Strings)
      },
    },
    configureServer(server) {
      server.middlewares.use(rewriteAbout)
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewriteAbout)
    },
  }
}
