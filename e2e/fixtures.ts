// Tests start with the first-run tips already seen, so they don't cover the
// screen. The flag lives on the page only: nothing is stored on the device.
// e2e/guide.spec.ts tests the tips themselves with the plain `test`.
import { test as base } from '@playwright/test'

export const test = base.extend({
  page: async ({ page }, provide) => {
    await page.addInitScript(() => {
      ;(window as { __sumaclaraTipsSeen?: boolean }).__sumaclaraTipsSeen = true
    })
    await provide(page)
  },
})

export { expect } from '@playwright/test'
