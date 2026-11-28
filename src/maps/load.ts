// Base maps ship inside the app, one chunk per drawing, and load on first use.
// Old versions stay, so a trace saved against one still draws.
import type { BaseMap } from './types.ts'

const files = import.meta.glob<BaseMap>('./*.json', { import: 'default' })
const cache = new Map<string, Promise<BaseMap>>()

/** Whether this build has a drawing of the map. */
export function hasBaseMap(id: string, version: number): boolean {
  return `./${id}@${version}.json` in files
}

/** The base map a bundle was projected onto, or undefined if this build doesn't have it. */
export function loadBaseMap(id: string, version: number): Promise<BaseMap> | undefined {
  const key = `./${id}@${version}.json`
  const load = files[key]
  if (!load) return undefined
  if (!cache.has(key)) {
    const loading = load()
    // A failed load (offline, before the chunk arrived) is tried again next time.
    loading.catch(() => cache.delete(key))
    cache.set(key, loading)
  }
  return cache.get(key)
}

/** Load every base map now, so an open web session can still draw them offline. */
export function preloadBaseMaps(): void {
  for (const key of Object.keys(files)) {
    const [, id, version] = key.match(/^\.\/(.+)@(\d+)\.json$/) ?? []
    if (id) loadBaseMap(id, Number(version))?.catch(() => {})
  }
}
