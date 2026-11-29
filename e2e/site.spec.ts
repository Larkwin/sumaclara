// The site: the home page at /about reads in English before any script runs,
// draws the battery sample's route and figures from its bundle, opens what is
// known about each part of the coffee, switches to Spanish, fits a small phone,
// and its buttons open the app. /details holds everything else, every source.
import { expect, test } from '@playwright/test'

test('the home page reads in English, with the sample route drawn from its data', async ({ page }) => {
  await page.goto('/about')
  await expect(page).toHaveTitle(/^Sumaclara: see what’s behind the thing in your hand/)
  await expect(page.locator('h1')).toHaveText('See what’s behind the thing in your hand.')

  // The route comes from the bundle, with the app's words and grades.
  await expect(page.locator('#route-map svg[role="img"]')).toHaveAttribute('aria-label', /Cathode metals/)
  await expect(page.locator('#map-card .stamp')).toHaveText('Sample · fictional data')
  const distance = page.locator('#tally-distance')
  await expect(distance.locator('.tally-n')).toHaveText(/^[\d,]+$/)
  await expect(distance.locator('.tally-label')).toHaveText('km, at least')
  await expect(distance.locator('.tally-grade')).toHaveText('Estimate')
  await expect(page.locator('#tally-borders .tally-grade')).toHaveText('Company says')
  await expect(page.locator('#route .map-label').first()).toBeVisible()

  // The signed Android app, from the site itself.
  await expect(page.locator('.hero').getByRole('link', { name: 'Get the Android app' })).toHaveAttribute('href', 'https://play.google.com/store/apps/details?id=org.sumaclara.app')
  await expect(page.locator('.foot').getByRole('link', { name: 'Android app' })).toHaveAttribute('href', 'https://play.google.com/store/apps/details?id=org.sumaclara.app')
})

test('the words and figures are in the page before its script runs', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('/about')
  await expect(page.locator('h1')).toHaveText('See what’s behind the thing in your hand.')
  await expect(page.locator('#sure .chip')).toHaveText(['Proven', 'Company says', 'Typical', 'Estimate', 'Unknown'])
  await expect(page.locator('#why .mk')).toHaveText(['115.1', '53.3%', '97.5%'])
  await expect(page.locator('#down .trail-tall, #down .trail-wide').first()).toHaveAttribute('aria-label', /the farm is unknown/)
  await context.close()
})

test('each part of the coffee opens what is known about it', async ({ page }) => {
  await page.goto('/about')
  const peek = page.locator('#peek')
  await expect(peek).toContainText('Tap a part to see what’s known about it.')

  const coffee = page.getByRole('button', { name: /Ground coffee/ })
  await coffee.click()
  await expect(coffee).toHaveAttribute('aria-pressed', 'true')
  await expect(peek).toContainText('Proven')
  await expect(peek).toContainText('traced level by level to the mill')
  await peek.getByRole('link', { name: /Follow it down/ }).click()
  await expect(page).toHaveURL(/#down$/)

  await page.getByRole('button', { name: 'Cup' }).click()
  await expect(coffee).toHaveAttribute('aria-pressed', 'false')
  await expect(peek).toContainText('Estimate')
  await page.getByRole('button', { name: 'Cup' }).click()
  await expect(peek).toContainText('Tap a part to see what’s known about it.')
})

test('the site switches to Spanish and back, and remembers it', async ({ page }) => {
  await page.goto('/about')
  await expect(page.locator('#tally-distance')).toContainText('km, at least')

  await page.getByRole('button', { name: 'Español' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page.locator('h1')).toHaveText('Vea lo que hay detrás de lo que tiene en la mano.')
  await expect(page.locator('#tally-distance')).toContainText('km, al menos')
  await expect(page.locator('#tally-distance')).toContainText('Estimación')
  await expect(page.locator('#why .mk')).toHaveText(['115,1', '53,3 %', '97,5 %'])

  // A source with a Spanish edition links to it in Spanish.
  await expect(page.locator('.goal-cite a')).toHaveAttribute('href', /_Spa\.pdf$/)

  await page.reload()
  await expect(page.locator('h1')).toHaveText('Vea lo que hay detrás de lo que tiene en la mano.')
  await page.goto('/details')
  await expect(page.locator('h1')).toHaveText('Sumaclara en detalle')
  await expect(page.locator('#route-figures')).toContainText('Distancia recorrida')
  await expect(page.locator('#count-text')).toHaveText(/datos en \d+ registros/)
  await expect(page.locator('#goal .small-note a')).toHaveAttribute('href', /mma\.gob\.cl/)

  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('h1')).toHaveText('Sumaclara in detail')
})

for (const width of [320, 360]) {
  test(`the site fits a ${width} px screen without sideways scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 })
    for (const path of ['/about?lang=es', '/details?lang=es', '/about']) {
      await page.goto(path)
      await expect(page.locator('h1')).toBeVisible()
      if (path.startsWith('/about')) await expect(page.locator('#route-map svg')).toBeVisible()
      const [scroll, inner] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
      expect(scroll, path).toBeLessThanOrEqual(inner)
    }
    // The phone's nav: the menu, the language and Open, each a 44 px target.
    await page.goto('/about?lang=es')
    for (const target of [page.locator('.menu summary'), page.locator('#lang'), page.locator('.nav .btn').last()]) {
      const box = (await target.boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
    }
  })
}

test('the nav menu lists the details page’s sections and goes to them', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/about')
  const menu = page.locator('.menu')
  await menu.locator('summary').click()
  await expect(menu.getByRole('link', { name: 'Sources' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu.getByRole('link', { name: 'Sources' })).toBeHidden()

  await menu.locator('summary').click()
  await menu.getByRole('link', { name: 'Evidence' }).click()
  await expect(page).toHaveURL(/\/details#grades$/)
  await expect(page.locator('#grades .grade-list dt')).toHaveText(['Proven', 'Company says', 'Typical', 'Estimate', 'Unknown'])
})

test('on a phone the menu also holds the home page’s own scenes', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/about')
  await page.locator('.menu summary').click()
  await page.locator('.menu').getByRole('link', { name: 'How sure' }).click()
  await expect(page).toHaveURL(/#sure$/)
})

test('Open Sumaclara goes to the app', async ({ page }) => {
  await page.goto('/about')
  await page.locator('.hero').getByRole('link', { name: 'Open Sumaclara' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('button', { name: /BRAND1/ })).toBeVisible()
})

test('every outside figure links to a source, all listed on the details page', async ({ page }) => {
  await page.goto('/about')
  for (const figure of await page.locator('#why li').all()) {
    await expect(figure.getByRole('link')).toHaveAttribute('href', /^https:\/\//)
  }
  await page.locator('.foot').getByRole('link', { name: 'In detail' }).click()
  await expect(page).toHaveURL(/\/details$/)

  const sources = page.locator('#sources ol li a')
  expect(await sources.count()).toBeGreaterThanOrEqual(18)
  for (const href of await sources.evaluateAll((links) => links.map((a) => a.getAttribute('href')))) {
    expect(href).toMatch(/^https:\/\//)
  }
  for (const stat of await page.locator('#figures .stat').all()) {
    await expect(stat.locator('.stat-source a').first()).toHaveAttribute('href', /^https:\/\//)
  }
  await expect(page.locator('#goal .small-note a')).toHaveAttribute('href', /wedocs\.unep\.org/)

  // The battery's figures and stops, and the grade counts, from the data.
  await expect(page.locator('#route-figures')).toContainText('Distance travelled')
  await expect(page.locator('#route-figures')).toContainText(/at least [\d,]+ km/)
  await expect(page.locator('#route-stops li').first()).toContainText('Place unknown')
  await expect(page.locator('#count-text')).toHaveText(/^\d+ facts across \d+ records/)
  await expect(page.locator('#count-bars li')).toHaveCount(5)
  await expect(page.locator('#count-bars li').last()).toContainText('Unknown')
})

test('the details page reads without its script', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('/details')
  await expect(page.locator('h1')).toHaveText('Sumaclara in detail')
  await expect(page.locator('#principles h3').first()).toHaveText('No scores, no verdicts.')
  await expect(page.locator('#free .plans li')).toHaveCount(4)
  await context.close()
})
