// The pitch remote (temporary, until the hackathon is over): the presenter's
// phone moves the big screen and shows the notes from its own link; the
// audience's view never talks to the server. The stand-in's key is "dev".
import { expect, test, type Page } from '@playwright/test'
import { encodeNotes } from '../infra/lambda/pitch-core.ts'

const SYNC = 'http://127.0.0.1:4175'
const notes = Array.from({ length: 12 }, (_, i) => [`Say slide ${i + 1}, with **feeling**`])
const onSlide = (page: Page, i: number) => expect(page.locator('#stage .slide.cur')).toHaveAttribute('data-i', String(i))

test.beforeEach(async ({ request }) => {
  await request.post(`${SYNC}/__pitch/reset`)
})

test('the presenter’s phone moves the big screen and shows its notes', async ({ context }) => {
  const screen = await context.newPage()
  await screen.goto('/pitch#present')
  await onSlide(screen, 0)

  const phone = await context.newPage()
  await phone.goto(`/pitch#remote=dev&n=${await encodeNotes(notes)}`)
  await expect(phone.locator('#nbody li')).toHaveText('Say slide 1, with feeling')
  await expect(phone.locator('#nbody li b')).toHaveText('feeling')
  await expect(phone.locator('#rstat')).toHaveText('Sent')
  await expect(phone.locator('#rnextt')).toHaveText('Next: The problem')

  await phone.getByRole('button', { name: 'Next' }).click()
  await phone.getByRole('button', { name: 'Next' }).click()
  await expect(phone.locator('#nbody li')).toHaveText('Say slide 3, with feeling')
  await onSlide(screen, 2)
  await phone.getByRole('button', { name: 'Back' }).click()
  await onSlide(screen, 1)

  // A big screen reloaded mid-talk comes back to the slide in progress.
  await screen.reload()
  await onSlide(screen, 1)
  // So does the phone.
  await phone.reload()
  await expect(phone.locator('#nbody li')).toHaveText('Say slide 2, with feeling')
})

test('after a rehearsal, two taps on Start over bring both back to the first slide', async ({ context }) => {
  const screen = await context.newPage()
  await screen.goto('/pitch?screen#present')
  const phone = await context.newPage()
  await phone.goto(`/pitch?remote#remote=dev&n=${await encodeNotes(notes)}`)
  await expect(phone.locator('#clock')).toHaveText('0:00')
  await phone.waitForTimeout(1200)
  await expect(phone.locator('#clock')).toHaveText('0:00')
  for (let i = 0; i < 3; i++) await phone.getByRole('button', { name: 'Next' }).click()
  await onSlide(screen, 3)

  const over = phone.getByRole('button', { name: 'Start over' })
  await over.click()
  await expect(phone.getByRole('button', { name: 'Tap again' })).toBeVisible()
  await onSlide(screen, 3)
  await phone.getByRole('button', { name: 'Tap again' }).click()
  await onSlide(screen, 0)
  await expect(phone.locator('#nbody li')).toHaveText('Say slide 1, with feeling')
  await expect(phone.locator('#clock')).toHaveText('0:00')
  await expect(over).toBeVisible()
})

test('a wrong key moves nothing, and says so', async ({ context }) => {
  const screen = await context.newPage()
  await screen.goto('/pitch#present')
  const phone = await context.newPage()
  await phone.goto(`/pitch#remote=guess&n=${await encodeNotes(notes)}`)
  await phone.getByRole('button', { name: 'Next' }).click()
  await expect(phone.locator('#rstat')).toHaveText('Key refused')
  await screen.waitForTimeout(1000)
  await onSlide(screen, 0)
})

test('the audience’s view never asks the server for the slide', async ({ page }) => {
  const calls: string[] = []
  page.on('request', (r) => {
    if (r.url().startsWith(`${SYNC}/pitch`)) calls.push(r.url())
  })
  await page.goto('/pitch')
  await expect(page.locator('#follow .fcard')).toHaveCount(12)
  await page.waitForTimeout(1500)
  expect(calls).toEqual([])
})
