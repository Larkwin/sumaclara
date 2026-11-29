// Which page each address serves, on each host: the CloudFront function's rules.
import { describe, expect, it } from 'vitest'
import { routingCode } from '../lib/routing.ts'

type Request = { uri: string; headers?: Record<string, { value: string }>; querystring?: Record<string, { value: string }> }
type Result = Request & { statusCode?: number; headers?: Record<string, { value: string }> }

function route(domain: string | undefined, host: string, uri: string, querystring: Request['querystring'] = {}): Result {
  const handler = new Function(`${routingCode(domain)}; return handler`)() as (e: { request: Request }) => Result
  return handler({ request: { uri, headers: { host: { value: host } }, querystring } })
}
const served = (r: Result) => (r.statusCode ? `${r.statusCode} ${r.headers!.location.value}` : r.uri)

describe('routing on the CloudFront address, with or without a domain', () => {
  for (const domain of [undefined, 'sumaclara.org']) {
    const cdn = 'd1ygma80xyigxw.cloudfront.net'
    it(`serves the app, the site at /about, and files as they are (domain: ${domain ?? 'none'})`, () => {
      expect(served(route(domain, cdn, '/'))).toBe('/index.html')
      expect(served(route(domain, cdn, '/t/5d2c1b0a-9f8e-4d7c-b6a5-443322110099'))).toBe('/index.html')
      expect(served(route(domain, cdn, '/about'))).toBe('/site/index.html')
      expect(served(route(domain, cdn, '/about/'))).toBe('/site/index.html')
      expect(served(route(domain, cdn, '/aboutx'))).toBe('/index.html')
      expect(served(route(domain, cdn, '/privacy'))).toBe('/site/privacy.html')
      expect(served(route(domain, cdn, '/details'))).toBe('/site/details.html')
      expect(served(route(domain, cdn, '/details/'))).toBe('/site/details.html')
      expect(served(route(domain, cdn, '/bundles/index.json'))).toBe('/bundles/index.json')
      expect(served(route(domain, cdn, '/app'))).toBe('302 /')
    })
  }
})

describe('routing on sumaclara.org', () => {
  const D = 'sumaclara.org'

  it('serves the site at the root, and the app at app.sumaclara.org', () => {
    expect(served(route(D, 'sumaclara.org', '/'))).toBe('/site/index.html')
    expect(served(route(D, 'sumaclara.org', '/about'))).toBe('/site/index.html')
    expect(served(route(D, 'app.sumaclara.org', '/'))).toBe('/index.html')
    expect(served(route(D, 'app.sumaclara.org', '/t/abc'))).toBe('/index.html')
    expect(served(route(D, 'app.sumaclara.org', '/about'))).toBe('/site/index.html')
  })

  it('serves the details page at /details on every host', () => {
    for (const host of ['sumaclara.org', 'app.sumaclara.org']) {
      expect(served(route(D, host, '/details'))).toBe('/site/details.html')
      expect(served(route(D, host, '/details/', { lang: { value: 'es' } }))).toBe('/site/details.html')
    }
    expect(served(route(D, 'www.sumaclara.org', '/details'))).toBe('301 https://sumaclara.org/details')
  })

  it('serves the privacy policy at /privacy on every host', () => {
    for (const host of ['sumaclara.org', 'app.sumaclara.org']) {
      expect(served(route(D, host, '/privacy'))).toBe('/site/privacy.html')
      expect(served(route(D, host, '/privacy/'))).toBe('/site/privacy.html')
    }
    expect(served(route(D, 'www.sumaclara.org', '/privacy'))).toBe('301 https://sumaclara.org/privacy')
  })

  it('serves the pitch deck at /pitch on every host', () => {
    for (const host of ['sumaclara.org', 'app.sumaclara.org', 'd1ygma80xyigxw.cloudfront.net']) {
      expect(served(route(D, host, '/pitch'))).toBe('/site/pitch.html')
      expect(served(route(D, host, '/pitch/'))).toBe('/site/pitch.html')
    }
    expect(served(route(D, 'www.sumaclara.org', '/pitch'))).toBe('301 https://sumaclara.org/pitch')
  })

  it("sends the site's Open buttons to the app's host", () => {
    expect(served(route(D, 'sumaclara.org', '/app'))).toBe('302 https://app.sumaclara.org/')
    expect(served(route(D, 'app.sumaclara.org', '/app'))).toBe('302 /')
  })

  it('moves share links on the root to the app host, keeping the path and query', () => {
    expect(served(route(D, 'sumaclara.org', '/t/abc', { lang: { value: 'es' } }))).toBe('301 https://app.sumaclara.org/t/abc?lang=es')
  })

  it('redirects www to the root, keeping the path and query', () => {
    expect(served(route(D, 'www.sumaclara.org', '/', { lang: { value: 'es' } }))).toBe('301 https://sumaclara.org/?lang=es')
    expect(served(route(D, 'WWW.SUMACLARA.ORG', '/about'))).toBe('301 https://sumaclara.org/about')
  })

  it('serves files as they are on every host', () => {
    for (const host of ['sumaclara.org', 'app.sumaclara.org']) {
      expect(served(route(D, host, '/assets/site-abc.js'))).toBe('/assets/site-abc.js')
      expect(served(route(D, host, '/bundles/index.json'))).toBe('/bundles/index.json')
      expect(served(route(D, host, '/favicon.svg'))).toBe('/favicon.svg')
    }
  })
})
