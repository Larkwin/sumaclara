// End-to-end tests of the judge's path, against a production build that talks
// to the local sync server. Run: npm run e2e
import { defineConfig } from '@playwright/test'

// Some machines keep their own Chromium build; point to it with PW_CHROMIUM.
const executablePath = process.env.PW_CHROMIUM || undefined

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4174',
    viewport: { width: 390, height: 844 },
    locale: 'en-US',
    // Steady screens for the tests; the map tour has its own test with motion on.
    reducedMotion: 'reduce',
    // The first-run tips count as seen; e2e/guide.spec.ts starts without this.
    storageState: 'e2e/tips-seen.json',
    trace: 'off',
    launchOptions: { executablePath },
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: [
    {
      command: 'node tools/sync-dev-server.ts --port 4175',
      port: 4175,
      reuseExistingServer: false,
    },
    {
      command: 'npm run build:e2e && npx vite preview --outDir dist-e2e --port 4174 --strictPort --host 127.0.0.1',
      port: 4174,
      timeout: 180_000,
      reuseExistingServer: false,
    },
  ],
})
