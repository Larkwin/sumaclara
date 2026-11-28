// The judge's path: open a sample, complete the task, save, and get the saved
// result back. Plus the missing-data, failure and offline cases.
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
  await page.getByRole('button', { name: 'Ver dentro', exact: true }).click()
}

const save = (page: Page) => page.getByRole('button', { name: /^Guardar|^Guardado/ }).first()
const savedTab = (page: Page) => page.getByRole('button', { name: 'Guardados' })

test.afterEach(async ({ page }) => {
  await serverDown(page, false)
})

test('normal: open the battery sample, go a level down, save it and reopen it from Saved', async ({ page }) => {
  await openTrace(page, /BRAND1/)
  await expect(page.locator('.topbar .stamp-sm')).toHaveText('Muestra')

  await lookInside(page, 'Metales del cátodo')
  await expect(page.locator('h1')).toHaveText('Cátodo')
  await page.getByRole('tab', { name: 'Recorrido' }).click()

  await save(page).click()
  await expect(page.getByRole('status').filter({ hasText: /^Guardado$/ })).toBeVisible()
  await expect(save(page)).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Atrás' }).click()
  await page.getByRole('button', { name: 'Atrás' }).click()
  await savedTab(page).click()

  const card = page.locator('.saved-card', { hasText: 'BRAND1' })
  await expect(card).toContainText('también en línea')
  await expect(card).toContainText('Muestra · datos ficticios')
  await card.getByRole('button', { name: /^Abrir/ }).click()

  // Back where it was saved: the cathode level, on the journey lens.
  await expect(page.locator('h1')).toHaveText('Cátodo')
  await expect(page.getByRole('tab', { name: 'Recorrido' })).toHaveAttribute('aria-selected', 'true')
})

test('normal: a share link opens the same trace at the same place', async ({ page, browser }) => {
  await openTrace(page, /BRAND1/)
  await lookInside(page, 'Metales del cátodo')
  await save(page).click()
  await expect(page.getByRole('status').filter({ hasText: /^Guardado$/ })).toBeVisible()

  const received = (await (await page.request.get(`${SYNC}/__saves`)).json()) as { id: string; item: string }[]
  const shared = received.findLast((s) => s.item === 'bateria-marca-aa')!

  const other = await browser.newPage()
  await other.goto(`/t/${shared.id}`)
  await expect(other.locator('h1')).toHaveText('Cátodo')
  await other.close()
})

test('missing data: a draft shows gaps as "not recorded yet" and unknowns as findings', async ({ page }) => {
  await openTrace(page, /Taza de café/)
  await page.getByRole('tab', { name: 'Lo que costó' }).click()
  await expect(page.locator('.tile', { hasText: 'Distancia recorrida' })).toContainText('Sin registrar todavía')

  await page.getByRole('button', { name: 'Ambiente' }).click()
  await expect(page.locator('.tile', { hasText: 'Deforestación' })).toContainText('Desconocido')

  await page.locator('.tile', { hasText: 'Deforestación' }).click()
  await expect(page.locator('.peek')).toContainText('Para saberlo haría falta: La ubicación de la finca.')
})

test('failure: a save that cannot reach the server stays on the phone and Retry sends it', async ({ page }) => {
  await serverDown(page, true)
  await openTrace(page, /BRAND1/)
  await save(page).click()
  await expect(page.getByRole('status').filter({ hasText: 'No se pudo guardar en línea' })).toBeVisible()

  await page.getByRole('button', { name: 'Atrás' }).click()
  await savedTab(page).click()
  const card = page.locator('.saved-card', { hasText: 'BRAND1' })
  await expect(card).toContainText('En este teléfono. No se pudo guardar en línea.')

  await serverDown(page, false)
  await card.getByRole('button', { name: 'Reintentar' }).click()
  await expect(card).toContainText('también en línea')
})

test('offline: a saved trace opens from the phone, and the save is sent once back online', async ({ page, context }) => {
  await openTrace(page, /BRAND1/)
  await context.setOffline(true)
  await save(page).click()
  await expect(page.locator('.offline-bar')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'No se pudo guardar en línea' })).toBeVisible()

  await page.getByRole('button', { name: 'Atrás' }).click()
  await savedTab(page).click()
  await page.locator('.saved-card', { hasText: 'BRAND1' }).getByRole('button', { name: /^Abrir/ }).click()
  await expect(page.locator('.offline-bar')).toHaveText('Sin conexión · mostrando la copia guardada')
  await expect(page.locator('.part-label', { hasText: 'Ánodo' })).toBeVisible()

  await context.setOffline(false)
  await page.getByRole('button', { name: 'Atrás' }).click()
  await expect(page.locator('.saved-card', { hasText: 'BRAND1' })).toContainText('también en línea')
})
