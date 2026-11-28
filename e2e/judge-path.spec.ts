// The judge's path, in English (the default): open a sample, complete the task,
// save, and get the saved result back. Plus the missing-data, failure and
// offline cases, and the switch to Spanish.
import { expect, test, type Page } from '@playwright/test'

const SYNC = 'http://127.0.0.1:4175'

async function serverDown(page: Page, down: boolean) {
  await page.request.post(`${SYNC}/__down`, { data: { down } })
}

async function openTrace(page: Page, title: RegExp) {
  await page.goto('/')
  await page.getByRole('button', { name: title }).click()
  await expect(page.locator('.stage-made')).toBeVisible()
}

async function lookInside(page: Page, part: string) {
  await page.locator('.part-label', { hasText: part }).click()
  await page.getByRole('button', { name: 'Look inside', exact: true }).click()
}

// The save button reads "Save", or "Saved. Save again here" once saved. The
// Saved tab is also named "Saved", so match the button's whole name.
const save = (page: Page) => page.getByRole('button', { name: /^(Save|Saved\. Save again here)$/ })
const savedTab = (page: Page) => page.getByRole('button', { name: 'Saved', exact: true })
const back = (page: Page) => page.getByRole('button', { name: 'Back', exact: true })

test.afterEach(async ({ page }) => {
  await serverDown(page, false)
})

test('normal: open the battery sample, go a level down, save it and reopen it from Saved', async ({ page }) => {
  await openTrace(page, /BRAND1/)
  await expect(page.locator('h1')).toHaveText('A BRAND1 battery')
  await expect(page.locator('.topbar .stamp-sm')).toHaveText('Sample')

  await lookInside(page, 'Cathode metals')
  await expect(page.locator('h1')).toHaveText('Cathode')
  await page.getByRole('tab', { name: 'Journey' }).click()

  await save(page).click()
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
  await expect(save(page)).toHaveAttribute('aria-pressed', 'true')

  await back(page).click()
  await back(page).click()
  await savedTab(page).click()

  const card = page.locator('.saved-card', { hasText: 'BRAND1' })
  await expect(card).toContainText('also online')
  await expect(card).toContainText('Sample · fictional data')
  await card.getByRole('button', { name: /^Open/ }).click()

  // Back where it was saved: the cathode level, on the journey lens.
  await expect(page.locator('h1')).toHaveText('Cathode')
  await expect(page.getByRole('tab', { name: 'Journey' })).toHaveAttribute('aria-selected', 'true')
})

test('normal: a share link opens the same trace at the same place', async ({ page, browser }) => {
  await openTrace(page, /BRAND1/)
  await lookInside(page, 'Cathode metals')
  await save(page).click()
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()

  const received = (await (await page.request.get(`${SYNC}/__saves`)).json()) as { id: string; item: string }[]
  const shared = received.findLast((s) => s.item === 'bateria-marca-aa')!

  const other = await browser.newPage()
  await other.goto(`/t/${shared.id}`)
  await expect(other.locator('h1')).toHaveText('Cathode')
  await other.close()
})

test('journey: the route draws on the map, and a stop label opens its details', async ({ page }) => {
  await openTrace(page, /BRAND1/)
  await page.getByRole('tab', { name: 'Journey' }).click()
  const map = page.locator('.route-map')
  await expect(map.getByRole('img', { name: /Map of the route of Cathode metals/ })).toBeVisible()
  await expect(map.locator('.map-route').first()).toBeVisible()

  await map.getByRole('button', { name: 'Ontario', exact: true }).click()
  await expect(map.getByRole('button', { name: 'Ontario', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.peek')).toContainText('Ontario')
  await expect(page.locator('.peek')).toContainText('Company says')
  // The same stop is chosen in the list under the map.
  await expect(page.locator('.stop[aria-pressed="true"]')).toContainText('Ontario')
})

test('missing data: a draft shows gaps as "not recorded yet" and unknowns as findings', async ({ page }) => {
  await openTrace(page, /Tarrazú/)
  await page.getByRole('tab', { name: 'What it took' }).click()
  await expect(page.locator('.tile', { hasText: 'Distance travelled' })).toContainText('Not recorded yet')

  await page.getByRole('button', { name: 'Environment' }).click()
  await expect(page.locator('.tile', { hasText: 'Deforestation' })).toContainText('Unknown')

  await page.locator('.tile', { hasText: 'Deforestation' }).click()
  await expect(page.locator('.peek')).toContainText('To know this would take: Where the farm is.')
})

test('failure: a save that cannot reach the server stays on the phone and Try again sends it', async ({ page }) => {
  await serverDown(page, true)
  await openTrace(page, /BRAND1/)
  await save(page).click()
  await expect(page.getByRole('status').filter({ hasText: 'Could not save online' })).toBeVisible()

  await back(page).click()
  await savedTab(page).click()
  const card = page.locator('.saved-card', { hasText: 'BRAND1' })
  await expect(card).toContainText('On this phone. Could not save online.')

  await serverDown(page, false)
  await card.getByRole('button', { name: 'Try again' }).click()
  await expect(card).toContainText('also online')
})

test('offline: a saved trace opens from the phone, and the save is sent once back online', async ({ page, context }) => {
  await openTrace(page, /BRAND1/)
  await context.setOffline(true)
  await save(page).click()
  await expect(page.locator('.offline-bar')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Could not save online' })).toBeVisible()

  await back(page).click()
  await savedTab(page).click()
  await page.locator('.saved-card', { hasText: 'BRAND1' }).getByRole('button', { name: /^Open/ }).click()
  await expect(page.locator('.offline-bar')).toHaveText('Offline · showing the saved copy')
  await expect(page.locator('.part-label', { hasText: 'Anode' })).toBeVisible()
  // The map ships with the app, so the journey still draws offline.
  await page.getByRole('tab', { name: 'Journey' }).click()
  await expect(page.locator('.route-map .map-route').first()).toBeVisible()
  await page.getByRole('tab', { name: 'Made of' }).click()

  await context.setOffline(false)
  await back(page).click()
  await expect(page.locator('.saved-card', { hasText: 'BRAND1' })).toContainText('also online')
})

test('language: Español switches the screens and the data text to Spanish', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.getByRole('button', { name: 'Español' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page.getByRole('heading', { name: 'Rastreos', exact: true })).toBeVisible()

  await page.getByRole('button', { name: /BRAND1/ }).click()
  await expect(page.locator('h1')).toHaveText('Una batería BRAND1')
  await expect(page.locator('.part-label', { hasText: 'Metales del cátodo' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Recorrido' })).toBeVisible()
})

test.describe('with motion', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('journey tour: a wide route plays step by step, Skip and choosing a stop end it, the coffee has none', async ({ page }) => {
    await openTrace(page, /BRAND1/)
    await page.getByRole('tab', { name: 'Journey' }).click()
    const map = page.locator('.route-map')
    await map.getByRole('button', { name: 'Skip', exact: true }).click()
    await expect(map.getByRole('button', { name: 'Replay the journey' })).toBeVisible()
    await expect(map.getByRole('button', { name: 'Ontario', exact: true })).toBeVisible()
    await expect(map.locator('.map-route')).toHaveCount(7)

    // Choosing a stop in the list ends a replay at the whole route, with that stop chosen.
    await map.getByRole('button', { name: 'Replay the journey' }).click()
    await expect(map.getByRole('button', { name: 'Skip', exact: true })).toBeVisible()
    await page.locator('.stop', { hasText: 'Port of Vancouver' }).click()
    await expect(map.getByRole('button', { name: 'Replay the journey' })).toBeVisible()
    await expect(page.locator('.peek')).toContainText('Port of Vancouver')

    // One regional leg is already in view: no tour.
    await back(page).click()
    await openTrace(page, /Tarrazú/)
    await page.getByRole('tab', { name: 'Journey' }).click()
    await expect(page.locator('.route-map .map-svg')).toBeVisible()
    await expect(page.locator('.map-tour')).toHaveCount(0)
  })
})
