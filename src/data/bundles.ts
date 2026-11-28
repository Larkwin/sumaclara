// Bundles ship inside the app (public/bundles, compiled from data/), so the
// catalogue and every trace load without a network.
import type { Bundle, CatalogueEntry } from '../bundle/types.ts'

const base = `${import.meta.env.BASE_URL}bundles/`

async function getJson<T>(file: string): Promise<T> {
  const res = await fetch(base + file)
  if (!res.ok) throw new Error(`${file}: ${res.status}`)
  return (await res.json()) as T
}

export function loadCatalogue(): Promise<CatalogueEntry[]> {
  return getJson<CatalogueEntry[]>('index.json')
}

export function loadBundle(entry: CatalogueEntry): Promise<Bundle> {
  return getJson<Bundle>(entry.file)
}

/** A specific version of an item, if this build still ships it. */
export function loadVersion(item: string, hash: string): Promise<Bundle> {
  return getJson<Bundle>(`${item}.${hash}.json`)
}
