import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { siteStrings } from './tools/site-html.ts'

// https://vite.dev/config/
// Two pages: the app (index.html) and the one-page site (site/index.html,
// served at /about). They share chunks, such as the trace model and the maps.
export default defineConfig({
  plugins: [react(), siteStrings()],
  build: {
    rolldownOptions: {
      input: {
        app: resolve(import.meta.dirname, 'index.html'),
        site: resolve(import.meta.dirname, 'site/index.html'),
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'tools/**/*.test.ts', 'site/**/*.test.ts'],
  },
})
