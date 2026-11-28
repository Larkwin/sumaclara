import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { siteStrings } from './tools/site-html.ts'

// https://vite.dev/config/
// Three pages: the app (index.html), the one-page site (site/index.html, served
// at /about) and its privacy page (site/privacy.html, at /privacy). They share
// chunks, such as the trace model, the maps and the fonts.
export default defineConfig({
  plugins: [react(), siteStrings()],
  build: {
    rolldownOptions: {
      input: {
        app: resolve(import.meta.dirname, 'index.html'),
        site: resolve(import.meta.dirname, 'site/index.html'),
        privacy: resolve(import.meta.dirname, 'site/privacy.html'),
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'tools/**/*.test.ts', 'site/**/*.test.ts'],
  },
})
