// The one-page site at /about: it reads in English before any script runs,
// draws the battery sample's route from its bundle, switches to Spanish, fits a
// small phone, and its buttons open the app.
import { expect, test } from '@playwright/test'

test('the site reads in full in English, with the sample route drawn from its data', async ({ page }) => {
  await page.goto('/about')
  await expect(page).toHaveTitle(/^Sumaclara: see what’s behind the thing in your hand/)
  await expect(page.locator('h1')).toHaveText('See what’s behind the thing in your hand.')

  // The journey comes from the bundle, with the app's words and grades.
  const figures = page.locator('#route-figures')
  await expect(figures).toContainText('Distance travelled')
  await expect(figures).toContainText(/at least [\d,]+ km/)
  await expect(figures).toContainText('Estimate')
  await expect(page.locator('#route-map svg[role="img"]')).toHaveAttribute('aria-label', /Cathode metals/)
  await expect(page.locator('#route-stops li').first()).toContainText('Place unknown')
  await expect(page.locator('.journey-map .stamp')).toHaveText('Sample · fictional data')

  // Grade counts: the grades as words, one row each.
  await expect(page.locator('#count-text')).toHaveText(/^\d+ facts across \d+ records/)
  await expect(page.locator('#count-bars li')).toHaveCount(5)
  await expect(page.locator('#count-bars li').last()).toContainText('Unknown')
})

test('the words are in the page before its script runs', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('/about')
  await expect(page.locator('h1')).toHaveText('See what’s behind the thing in your hand.')
  await expect(page.locator('#grades .grade-list dt')).toHaveText(['Proven', 'Company says', 'Typical', 'Estimate', 'Unknown'])
  await context.close()
})

test('the site switches to Spanish and back, and remembers it', async ({ page }) => {
  await page.goto('/about')
  await expect(page.locator('#route-figures')).toContainText('Distance travelled')

  await page.getByRole('button', { name: 'Español' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page.locator('h1')).toHaveText('Vea lo que hay detrás de lo que tiene en la mano.')
  await expect(page.locator('#route-figures')).toContainText('Distancia recorrida')
  await expect(page.locator('#route-figures')).toContainText('Estimación')
  await expect(page.locator('#count-text')).toHaveText(/datos en \d+ registros/)

  // A source with a Spanish edition links to it in Spanish.
  await expect(page.locator('#goal .small-note a')).toHaveAttribute('href', /mma\.gob\.cl/)

  await page.reload()
  await expect(page.locator('h1')).toHaveText('Vea lo que hay detrás de lo que tiene en la mano.')

  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('h1')).toHaveText('See what’s behind the thing in your hand.')
})

test('the site fits an iPhone SE-sized screen without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/about?lang=es')
  await expect(page.locator('#route-figures')).toContainText('Distancia recorrida')
  const [scroll, width] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
  expect(scroll).toBeLessThanOrEqual(width)
})

test('Open Sumaclara goes to the app', async ({ page }) => {
  await page.goto('/about')
  await page.locator('.hero').getByRole('link', { name: 'Open Sumaclara' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('button', { name: /BRAND1/ })).toBeVisible()
})

test('every outside figure links to a source, listed again under Sources', async ({ page }) => {
  await page.goto('/about')
  const sources = page.locator('#sources ol li a')
  expect(await sources.count()).toBeGreaterThanOrEqual(18)
  for (const href of await sources.evaluateAll((links) => links.map((a) => a.getAttribute('href')))) {
    expect(href).toMatch(/^https:\/\//)
  }
  for (const stat of await page.locator('#why .stat').all()) {
    await expect(stat.locator('.stat-source a').first()).toHaveAttribute('href', /^https:\/\//)
  }
  await expect(page.locator('#goal .small-note a')).toHaveAttribute('href', /wedocs\.unep\.org/)
})
