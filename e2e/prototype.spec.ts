// The prototype's UX, kept: Ask's hero and switch, the suggested match, the
// cue on deeper parts, Journey's All parts and named stop actions, the
// producer sheet, and the Saved card with Earlier below it.
import { expect, test } from '@playwright/test'

test('Ask: the hero, the Photo / Type switch, and a suggested match as you type', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: "What's behind this?" })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Photo' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('Tap to take a photo')).toBeVisible()
  await page.getByRole('tab', { name: 'Type' }).click()
  await page.getByRole('searchbox').fill('cerv')
  await page.locator('.ask-suggestion', { hasText: 'Suggested' }).click()
  await expect(page.getByRole('heading', { name: 'Is this what you mean?' })).toBeVisible()
  await expect(page.locator('.echo-box')).toHaveText('cerv')
})

test('Trace: deeper parts show ›; All parts adds up the journey; a stop names where it leads', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /BRAND1/ }).click()
  await expect(page.locator('.part-label', { hasText: 'Cathode metals' }).locator('.part-more')).toHaveText('›')
  await expect(page.locator('.part-label', { hasText: 'Anode' }).locator('.part-more')).toHaveCount(0)

  await page.getByRole('tab', { name: 'Journey' }).click()
  await page.getByRole('button', { name: 'All parts' }).click()
  await expect(page.locator('.info')).toContainText('in all, adding up 4 parts')
  await page.locator('.all-parts .stop', { hasText: 'Cathode metals' }).click()
  await expect(page.locator('.chip', { hasText: 'Cathode metals' })).toHaveAttribute('aria-pressed', 'true')

  await page.locator('.stop', { hasText: 'Refinery, Ulsan' }).click()
  await page.getByRole('button', { name: 'Open: Refinery, South Korea' }).click()
  await expect(page.locator('h1')).toHaveText('Refinery, South Korea')
  // Going deeper opens on Made of.
  await expect(page.getByRole('tab', { name: 'Made of' })).toHaveAttribute('aria-selected', 'true')
})

test('Where the record stops: Add your record opens the producer sheet', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /BRAND1/ }).click()
  for (const part of ['Cathode metals', 'Nickel and cobalt', 'Black mass', 'Mined and recycled material']) {
    await page.locator('.part-label', { hasText: part }).click()
    await page.getByRole('button', { name: 'Look inside', exact: true }).click()
  }
  await page.getByRole('button', { name: 'Add your record' }).click()
  const sheet = page.getByRole('dialog', { name: 'Add your record' })
  await expect(sheet).toContainText('Free, always.')
  await sheet.getByRole('button', { name: 'Not now' }).click()
  await expect(sheet).toHaveCount(0)
})

test('Saved: the latest as a card with its drawing, depth and where it stops; earlier ones as rows', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /BRAND2/ }).click()
  await page.getByRole('button', { name: /^(Save|Saved\. Save again here)$/ }).click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: /BRAND1/ }).click()
  await page.getByRole('button', { name: /^(Save|Saved\. Save again here)$/ }).click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Saved', exact: true }).click()
  const card = page.locator('.saved-card')
  await expect(card).toContainText('A BRAND1 battery')
  await expect(card).toContainText('4 parts · 5 levels')
  await expect(card).toContainText('Stops at')
  await expect(card.locator('.saved-thumb')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Earlier' })).toBeVisible()
  await expect(page.locator('.saved-earlier')).toContainText('A BRAND2 pineapple')
})
