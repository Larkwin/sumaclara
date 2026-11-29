// Store screenshots and the Google Play feature graphic, made from the real app
// (the e2e build and its stand-in sync server) so they never drift from it.
// Run: npm run store:assets. Screenshots land in dist-store/; the feature
// graphics in brand/store/.
import { defineConfig } from '@playwright/test'
import base from './playwright.config.ts'

export default defineConfig({
  ...base,
  testDir: 'store',
  timeout: 120_000,
})
