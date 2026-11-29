// What the privacy policy promises, checked in a browser: the page is there in
// both languages and linked from the site and the app; the site sets no
// cookies; and the app stores nothing on the device until something is saved.
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'

/** Paths in the IndexedDB store Capacitor's file system uses in a browser. */
async function storedFiles(page: Page): Promise<string[]> {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const req = indexedDB.open('Disc')
        req.onerror = () => resolve([])
        req.onsuccess = () => {
          const db = req.result
          if (!db.objectStoreNames.contains('FileStorage')) return resolve([])
          const keys = db.transaction('FileStorage', 'readonly').objectStore('FileStorage').getAllKeys()
          keys.onsuccess = () => resolve(keys.result.map(String))
          keys.onerror = () => resolve([])
        }
      }),
  )
}

test('the privacy policy reads in English and Spanish, with a contact', async ({ page }) => {
  await page.goto('/privacy')
  await expect(page).toHaveTitle('Privacy policy · Sumaclara')
  await expect(page.locator('h1')).toHaveText('What Sumaclara knows about you: very little.')
  await expect(page.locator('#policy a[href="mailto:ian@larkwin.co"]').first()).toBeVisible()
  await expect(page.locator('#cookies')).toHaveText('Cookies and storage on your device')

  await page.getByRole('button', { name: 'Español' }).click()
  await expect(page.locator('h1')).toHaveText('Lo que Sumaclara sabe de usted: muy poco.')
  await expect(page).toHaveTitle('Política de privacidad · Sumaclara')
})

test('the policy reads before its script runs, and fits a small phone', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 568 } })
  const page = await context.newPage()
  await page.goto('/privacy')
  await expect(page.locator('h1')).toHaveText('What Sumaclara knows about you: very little.')
  const [scroll, width] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
  expect(scroll).toBeLessThanOrEqual(width)
  await context.close()
})

test('the site links to the policy and sets no cookies', async ({ page, context }) => {
  await page.goto('/about')
  await expect(page.locator('#route-figures')).toContainText('Distance travelled')
  await page.getByRole('button', { name: 'Español' }).click()
  expect(await context.cookies()).toEqual([])
  await page.locator('.foot').getByRole('link', { name: 'Privacidad' }).click()
  await expect(page).toHaveURL(/\/privacy$/)
  // The language chosen on the home page carries over, from the one key the policy names.
  await expect(page.locator('h1')).toHaveText('Lo que Sumaclara sabe de usted: muy poco.')
  expect(await context.cookies()).toEqual([])
})

test('the app links to the policy in its language', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', 'https://sumaclara.org/privacy')
  await page.getByRole('button', { name: 'Español' }).click()
  await expect(page.getByRole('link', { name: 'Privacidad' })).toHaveAttribute('href', 'https://sumaclara.org/privacy?lang=es')
})

test('the app stores nothing on the device until something is saved', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: /BRAND1/ })).toBeVisible()
  await page.waitForTimeout(300)
  expect(await storedFiles(page)).toEqual([])
  expect(await context.cookies()).toEqual([])

  await page.getByRole('button', { name: /BRAND1/ }).click()
  await expect(page.locator('.stage-made')).toBeVisible()
  await page.getByRole('button', { name: /^(Save|Saved\. Save again here)$/ }).click()
  await expect(page.getByRole('button', { name: 'Saved. Save again here' })).toBeVisible()
  await expect.poll(() => storedFiles(page)).toContainEqual(expect.stringContaining('trace/device.json'))
  expect(await context.cookies()).toEqual([])
})
