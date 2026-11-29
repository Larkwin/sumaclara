import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { siteStrings } from './tools/site-html.ts'

// https://vite.dev/config/
// Four pages: the app (index.html), the site's home page (site/index.html,
// served at /about), its long version (site/details.html, at /details) and its
// privacy page (site/privacy.html, at /privacy). They share chunks, such as the
// trace model, the maps and the fonts.
export default defineConfig({
  plugins: [react(), siteStrings()],
  build: {
    rolldownOptions: {
      input: {
        app: resolve(import.meta.dirname, 'index.html'),
        site: resolve(import.meta.dirname, 'site/index.html'),
        details: resolve(import.meta.dirname, 'site/details.html'),
        privacy: resolve(import.meta.dirname, 'site/privacy.html'),
        pitch: resolve(import.meta.dirname, 'site/pitch.html'),
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'tools/**/*.test.ts', 'site/**/*.test.ts'],
  },
})
