// The store pictures, in English and Spanish:
//   dist-store/google-play/<lang>/   phone screenshots, 1080 × 1920 (9:16)
//   dist-store/app-store/<lang>/     iPhone 6.9-inch screenshots, 1320 × 2868
//   brand/store/play-feature-graphic-<lang>.png   1024 × 500, for the Play listing
// Each screen is the real app; the order tells its story: ask, confirm, what
// it's made of, where it went, what it took, how to read it, saved.
import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { expect, test } from '../e2e/fixtures.ts'

type Lang = 'en' | 'es'
const strings = (lang: Lang): Record<string, string> =>
  JSON.parse(readFileSync(new URL(`../src/i18n/${lang === 'en' ? 'en' : 'es-CR'}.json`, import.meta.url), 'utf8'))
const siteStrings = (lang: Lang): Record<string, string> =>
  JSON.parse(readFileSync(new URL(`../site/i18n/${lang === 'en' ? 'en' : 'es-CR'}.json`, import.meta.url), 'utf8'))

const SIZES = [
  { store: 'google-play', width: 360, height: 640, scale: 3 },
  { store: 'app-store', width: 440, height: 956, scale: 3 },
] as const

const SEARCH = { en: 'tarrazú coffee', es: 'café tarrazú' }

async function walk(page: Page, lang: Lang, dir: string) {
  const s = strings(lang)
  const shot = async (name: string) => {
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${dir}/${name}.png` })
  }
  await page.goto('/')
  // The app opens in English; Español is the switch.
  if (lang === 'es') await page.getByRole('button', { name: strings('en')['app.switchLanguage'] }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', lang)
  await shot('1-ask')

  await page.getByRole('tab', { name: s['ask.modeType'] }).click()
  await page.getByRole('searchbox').fill(SEARCH[lang])
  await page.getByRole('searchbox').press('Enter')
  await expect(page.locator('.trace-card.category')).toBeVisible()
  await shot('2-confirm')

  await page.getByRole('button', { name: s['confirm.back'] }).first().click()
  await page.getByRole('tab', { name: s['ask.modePhoto'] }).click()
  await page.getByRole('button', { name: /BRAND1/ }).click()
  await expect(page.locator('.stage-made')).toBeVisible()
  await shot('3-made-of')

  await page.getByRole('tab', { name: s['lens.journey'] }).click()
  await expect(page.locator('.route-map .map-route').first()).toBeVisible()
  await shot('4-journey')

  await page.getByRole('tab', { name: s['lens.took'] }).click()
  await shot('5-what-it-took')

  await page.getByRole('button', { name: s['trace.save'], exact: true }).click()
  await page.getByRole('button', { name: s['trace.back'], exact: true }).click()
  await page.getByRole('button', { name: s['nav.guide'], exact: true }).click()
  await shot('6-how-to-read')

  await page.getByRole('button', { name: s['nav.saved'], exact: true }).click()
  await expect(page.locator('.saved-card')).toBeVisible()
  await shot('7-saved')
}

for (const size of SIZES)
  for (const lang of ['en', 'es'] as const)
    test(`${size.store} screenshots, ${lang}`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.scale, locale: lang === 'en' ? 'en-US' : 'es-CR' })
      const page = await context.newPage()
      await page.addInitScript(() => void ((window as { __sumaclaraTipsSeen?: boolean }).__sumaclaraTipsSeen = true))
      await walk(page, lang, `dist-store/${size.store}/${lang}`)
      await context.close()
    })

// The feature graphic: the mark and the site's headline, on navy, in the site's fonts.
for (const lang of ['en', 'es'] as const)
  test(`Play feature graphic, ${lang}`, async ({ browser }) => {
    const t = siteStrings(lang)
    const context = await browser.newContext({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 })
    const page = await context.newPage()
    await page.goto('/about')
    await page.evaluate(
      ({ eyebrow, title }) => {
        document.head.querySelectorAll('script').forEach((el) => el.remove())
        document.body.innerHTML = `
        <div class="fg">
          <svg viewBox="2 2 28 28" aria-hidden="true">
            <line x1="12" y1="3" x2="12" y2="29" stroke="#6F8DAD" stroke-width="1" stroke-dasharray="5 2 1 2"/>
            <g fill="#12345A" stroke="#F2F5F8" stroke-width="1.5">
              <ellipse cx="12" cy="9" rx="7" ry="2"/><path d="M5 17 L7 25 Q12 27 17 25 L19 17"/><ellipse cx="12" cy="17" rx="7" ry="2"/>
            </g>
            <path d="M19 9 H27" stroke="#FFC94D" stroke-width="1.5"/>
          </svg>
          <div class="words">
            <p class="eyebrow">${eyebrow}</p>
            <h1>${title}</h1>
            <p class="name">Sumaclara</p>
          </div>
        </div>`
        const style = document.createElement('style')
        style.textContent = `
          html, body { margin: 0; width: 1024px; height: 500px; overflow: hidden; background: #0e2a47; }
          .fg { box-sizing: border-box; width: 1024px; height: 500px; display: flex; align-items: center; gap: 56px; padding: 0 72px 0 64px; color: #f2f5f8; }
          .fg svg { flex: none; width: 260px; height: 260px; }
          .eyebrow { margin: 0 0 18px; font: 600 15px/1.2 var(--font-text); letter-spacing: 0.08em; text-transform: uppercase; color: #9fb4ca; }
          h1 { margin: 0; font: 400 50px/1.12 var(--font-display); letter-spacing: -0.01em; }
          .name { margin: 30px 0 0; font: 400 30px/1 var(--font-display); }`
        document.head.append(style)
      },
      { eyebrow: t['hero.eyebrow'], title: t['hero.title'] },
    )
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `brand/store/play-feature-graphic-${lang}.png`, type: 'png' })
    await context.close()
  })
