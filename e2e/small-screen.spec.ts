// A small phone (iPhone SE size). The peek card must show whole: its title,
// grade and the way down, even when its lines need more room than the band has.
import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 375, height: 667 } })

test('small screen: the peek card keeps its title and "Look inside" in view', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /BRAND1/ }).click()
  await page.locator('.part-label', { hasText: 'Cathode metals' }).click()

  await expect(page.locator('.peek-title')).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Look inside', exact: true })).toBeInViewport({ ratio: 1 })

  await page.getByRole('button', { name: 'Look inside', exact: true }).click()
  await expect(page.locator('h1')).toHaveText('Cathode')
})

test('small screen: map labels stay on screen and inside the map', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /BRAND1/ }).click()
  await page.getByRole('tab', { name: 'Journey' }).click()
  const map = page.locator('.route-map')
  await expect(map.locator('.map-stop').first()).toBeVisible()
  const box = (await map.boundingBox())!
  for (const label of await map.locator('.map-stop').all()) {
    await expect(label).toBeInViewport({ ratio: 1 })
    const b = (await label.boundingBox())!
    expect(b.x).toBeGreaterThanOrEqual(box.x)
    expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 0.5)
  }
})
