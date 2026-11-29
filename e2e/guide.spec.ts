// How to read, and the three first-run tips over the first trace.
import { test as plain } from '@playwright/test'
import { expect, test } from './fixtures.ts'

plain.describe('first run', () => {
  plain('three tips ring the drawing, a label and the lenses, once; How to read brings them back', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /BRAND1/ }).click()
    const tip = page.getByRole('dialog', { name: 'Tip' })
    await expect(tip).toContainText('Tip 1 of 3')
    await expect(tip).toContainText('This drawing shows what’s inside.'.replace('’', "'"))
    await tip.getByRole('button', { name: 'Next' }).click()
    await expect(tip).toContainText('Tip 2 of 3')
    await expect(tip).toContainText('Tap a label to look inside.')
    await tip.getByRole('button', { name: 'Next' }).click()
    await expect(tip).toContainText('Tip 3 of 3')
    await tip.getByRole('button', { name: 'Got it' }).click()
    await expect(tip).toHaveCount(0)
    // Remembered for this session only: the privacy policy promises nothing on the device before a save.
    expect(await page.evaluate(() => Object.keys(localStorage).length)).toBe(0)

    // Seen: not again on the next trace.
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await page.getByRole('button', { name: /BRAND2/ }).click()
    await expect(page.locator('.stage-made')).toBeVisible()
    await expect(page.getByRole('dialog', { name: 'Tip' })).toHaveCount(0)

    // "?" opens How to read; Show the tips again brings them back on the next trace.
    await page.getByRole('button', { name: 'How to read this' }).click()
    await expect(page.getByRole('heading', { name: 'How to read a trace' })).toBeVisible()
    await page.getByRole('button', { name: 'Show the tips again' }).click()
    await page.getByRole('button', { name: 'Back to the trace' }).click()
    await expect(page.getByRole('dialog', { name: 'Tip' })).toContainText('Tip 1 of 3')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: 'Tip' })).toHaveCount(0)
  })
})

test('How to read: line styles, the five words, gaps, samples and maps; ? returns to the same place', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'How to read', exact: true }).click()
  const main = page.locator('main.guide')
  for (const text of ['Proven', 'Not proven for this item', 'Company says', 'Typical', 'Estimate', 'Unknown', 'Not recorded yet', 'From a category', 'Map outlines: Natural Earth', 'No scores, no ratings']) {
    await expect(main).toContainText(text)
  }
  await expect(page.getByRole('button', { name: 'Back to the trace' })).toHaveCount(0)

  // From a trace, at a level and lens: back returns there.
  await page.getByRole('button', { name: 'Trace', exact: true }).click()
  await page.getByRole('button', { name: /BRAND1/ }).click()
  await page.locator('.part-label', { hasText: 'Cathode metals' }).click()
  await page.getByRole('button', { name: 'Look inside', exact: true }).click()
  await page.getByRole('tab', { name: 'What it took' }).click()
  await page.getByRole('button', { name: 'How to read this' }).click()
  await page.getByRole('button', { name: 'Back to the trace' }).click()
  await expect(page.locator('h1')).toHaveText('Cathode')
  await expect(page.getByRole('tab', { name: 'What it took' })).toHaveAttribute('aria-selected', 'true')
})
