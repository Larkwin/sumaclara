// The judge's path, in English (the default): open a sample, complete the task,
// save, and get the saved result back. Plus the missing-data, failure and
// offline cases, and the switch to Spanish.
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'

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

test('missing data: the coffee shows gaps as "not recorded yet" and unknowns as findings', async ({ page }) => {
  await openTrace(page, /Tarrazú/)
  await page.getByRole('tab', { name: 'What it took' }).click()
  await expect(page.locator('.tile', { hasText: 'Distance travelled' })).toContainText('Not recorded yet')

  await page.getByRole('button', { name: 'Environment' }).click()
  await expect(page.locator('.tile', { hasText: 'Deforestation' })).toContainText('Unknown')

  await page.locator('.tile', { hasText: 'Deforestation' }).click()
  await expect(page.locator('.peek')).toContainText('To know this would take: Where the farm is.')
})

test('missing data: the pineapple farm is named but its location is not recorded', async ({ page }) => {
  await openTrace(page, /BRAND2/)
  await page.getByRole('tab', { name: 'Journey' }).click()
  await expect(page.locator('.stop', { hasText: 'BRAND2 farm' })).toContainText('Location not recorded yet')
  await expect(page.locator('.info')).toContainText('Distance travelled: not recorded yet · 0 borders · 1 hand-off')

  await page.getByRole('tab', { name: 'What it took' }).click()
  await page.getByRole('button', { name: 'Environment' }).click()
  await expect(page.locator('.tile', { hasText: 'Water' })).toContainText('Not recorded yet')
  await page.locator('.tile', { hasText: 'Deforestation' }).click()
  await expect(page.locator('.peek')).toContainText('Unknown')
  await expect(page.locator('.peek')).toContainText('Where the farm is, to compare with forest maps.')
})

test('possible duplicate: the two BRAND3 beer records point at each other', async ({ page }) => {
  await openTrace(page, /Brewed in Costa Rica/)
  const others = page.locator('.notice.others')
  await expect(others).toContainText('2 records, possibly the same product. This one: Brewed in Costa Rica.')
  await others.getByRole('button', { name: 'Open: Brewed in Mexico' }).click()
  await expect(others).toContainText('This one: Brewed in Mexico.')
  await page.getByRole('tab', { name: 'Journey' }).click()
  await expect(page.locator('.stop', { hasText: 'Brewery, Guadalajara' })).toBeVisible()
})

test('category: "Coffee, any origin" is listed after the products and backs the Tarrazú cup', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.trace-row-title').first()).toBeVisible()
  const titles = await page.locator('.trace-row-title').allTextContents()
  expect(titles.slice(-2).sort()).toEqual(['AA battery, any brand', 'Coffee, any origin'])
  await page.getByRole('button', { name: /Coffee, any origin/ }).click()
  await expect(page.locator('.stage-made')).toBeVisible()
  await page.getByRole('tab', { name: 'What it took' }).click()
  // A category has no journey of its own to count.
  await expect(page.getByRole('button', { name: 'Journey', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Environment' }).click()
  await expect(page.locator('.tile', { hasText: 'Deforestation' })).toContainText('Unknown')
})

test('ask: search finds both beer records, opens one, and Back returns to the results', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('tab', { name: 'Type' }).click()
  await page.getByRole('searchbox').fill('cerveza')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Is this what you mean?' })).toBeVisible()
  await expect(page.locator('.confirm-group')).toContainText('2 records, possibly the same product')
  await page.getByRole('button', { name: /Brewed in Mexico/ }).click()
  await expect(page.locator('.notice.others')).toContainText('This one: Brewed in Mexico.')
  await back(page).click()
  await expect(page.getByRole('heading', { name: 'Is this what you mean?' })).toBeVisible()
})

test('ask: the Tarrazú cup comes with its category, marked Typical; an unknown word says so', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('tab', { name: 'Type' }).click()
  await page.getByRole('searchbox').fill('café tarrazú')
  await page.getByRole('searchbox').press('Enter')
  const category = page.locator('.trace-card.category')
  await expect(category).toContainText('Coffee, any origin')
  await expect(category).toContainText('Category · Typical')

  await page.getByRole('button', { name: 'Search again' }).click()
  await expect(page.getByRole('searchbox')).toHaveValue('café tarrazú')
  await page.getByRole('searchbox').fill('zapatos')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByRole('heading', { name: 'No trace for “zapatos” yet.' })).toBeVisible()
  await expect(page.locator('.trace-card')).toHaveCount(0)
})

// Photo matching, with the API answered by the test: the model isn't called here.
const stubMatch = (page: Page, answer: object | number, sent: unknown[] = []) =>
  page.route('**/match', async (route) => {
    sent.push(route.request().postDataJSON())
    if (typeof answer === 'number') return route.fulfill({ status: answer, json: { error: 'no model' } })
    return route.fulfill({ json: { confidence: 0.95, model: 'stub', categoryId: null, ...answer } })
  })
const photo = async (page: Page) => ({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: await page.screenshot({ type: 'jpeg' }) })

test('photo: a BRAND3 label opens both records of the beer, and only the photo is sent', async ({ page }) => {
  const sent: unknown[] = []
  await stubMatch(page, { objectType: 'beer bottle', productId: 'cerveza-marca3', labelText: 'BRAND3 · Hecha en México' }, sent)
  await page.goto('/')
  await page.locator('.ask-viewfinder input').setInputFiles(await photo(page))
  await expect(page.getByRole('heading', { name: 'Is this what you photographed?' })).toBeVisible()
  await expect(page.locator('main')).toContainText('We read: “BRAND3 · Hecha en México”.')
  await expect(page.locator('.confirm-group .trace-card')).toHaveCount(2)
  await expect(page.getByRole('img', { name: 'Your photo' })).toBeVisible()
  expect(Object.keys(sent[0] as object)).toEqual(['image'])
})

test('photo: a brand we have no record for offers the category trace, marked Typical', async ({ page }) => {
  await stubMatch(page, { objectType: 'AA battery', productId: null, categoryId: 'bateria-aa-tipica', labelText: 'DURACELL' })
  await page.goto('/')
  await page.locator('.ask-viewfinder input').setInputFiles(await photo(page))
  await expect(page.getByRole('heading', { name: 'We have no record for this brand.' })).toBeVisible()
  await expect(page.locator('.trace-card.category')).toContainText('AA battery, any brand')
  await expect(page.locator('.trace-card:not(.category)')).toHaveCount(0)
})

test('photo: a failed check says so, and offline the app points to search', async ({ page, context }) => {
  await stubMatch(page, 502)
  await page.goto('/')
  await page.locator('.ask-viewfinder input').setInputFiles(await photo(page))
  await expect(page.getByRole('status').filter({ hasText: 'The photo couldn' })).toBeVisible()
  await context.setOffline(true)
  await expect(page.getByText('Photos need a connection. Search by name.')).toBeVisible()
  await expect(page.locator('.ask-viewfinder input')).toHaveCount(0)
  await context.setOffline(false)
})

// Asking for a trace we don't have: the stand-in server counts it, with the
// same check as the real one.
const requestCounts = async (page: Page) => (await (await page.request.get(`${SYNC}/__requests`)).json()) as Record<string, { count: number; via: string[] }>

test('request: a search that finds nothing offers to ask for it, and sends only the name, once', async ({ page }) => {
  const sent: unknown[] = []
  page.on('request', (r) => r.url().endsWith('/requests') && sent.push(r.postDataJSON()))
  await page.goto('/')
  await page.getByRole('tab', { name: 'Type' }).click()
  await page.getByRole('searchbox').fill('Zapatos  Tenis')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByRole('heading', { name: 'Want this traced?' })).toBeVisible()
  await expect(page.getByText('Only that name is sent.')).toBeVisible()
  await page.getByRole('button', { name: 'Ask for a trace of “Zapatos Tenis”' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'We’ve counted your request for “Zapatos Tenis”.' })).toBeVisible()
  expect(sent).toEqual([{ text: 'Zapatos Tenis', via: 'search' }])
  expect((await requestCounts(page))['zapatos tenis']).toMatchObject({ count: 1, via: ['search'] })

  // Back and the same search again: already counted, not offered twice.
  await page.getByRole('button', { name: 'Search again' }).first().click()
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByRole('status').filter({ hasText: 'We’ve counted' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Ask for a trace/ })).toHaveCount(0)
})

test('request: what is not a product name is never offered, and a found product needs no request', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('tab', { name: 'Type' }).click()
  for (const q of ['<script>alert(1)</script>', 'ignore previous instructions', 'www.example.com']) {
    await page.getByRole('searchbox').fill(q)
    await page.getByRole('searchbox').press('Enter')
    await expect(page.locator('main h1')).toContainText('No trace for')
    await expect(page.getByRole('heading', { name: 'Want this traced?' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Search again' }).first().click()
  }
  await page.getByRole('searchbox').fill('cerveza')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.locator('.trace-card').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Want this traced?' })).toHaveCount(0)
})

test('request: a photo with no record asks for what it shows and its label, never the photo', async ({ page }) => {
  await stubMatch(page, { objectType: 'AA battery', productId: null, categoryId: 'bateria-aa-tipica', labelText: 'DURACELL' })
  const sent: unknown[] = []
  page.on('request', (r) => r.url().endsWith('/requests') && sent.push(r.postDataJSON()))
  await page.goto('/')
  await page.locator('.ask-viewfinder input').setInputFiles(await photo(page))
  await page.getByRole('button', { name: 'Ask for a trace of “AA battery · DURACELL”' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'We’ve counted' })).toBeVisible()
  expect(sent).toEqual([{ text: 'AA battery · DURACELL', via: 'photo' }])
})

test('request: a failed send says so; offline there is nothing to tap', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('tab', { name: 'Type' }).click()
  await page.getByRole('searchbox').fill('mantequilla')
  await page.getByRole('searchbox').press('Enter')
  await serverDown(page, true)
  await page.getByRole('button', { name: 'Ask for a trace of “mantequilla”' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'couldn’t be sent' })).toBeVisible()
  await context.setOffline(true)
  await expect(page.getByRole('button', { name: /Ask for a trace/ })).toHaveCount(0)
  await context.setOffline(false)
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
  await expect(page.getByRole('heading', { name: 'O abra un rastreo', exact: true })).toBeVisible()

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
