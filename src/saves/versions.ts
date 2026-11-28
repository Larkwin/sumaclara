import type { CatalogueEntry } from '../bundle/types.ts'
import type { SavePayload } from './sync.ts'

/** The catalogue's current version of a saved item, if it differs from the one saved. */
export function newerVersion(save: SavePayload, catalogue: CatalogueEntry[] | null): CatalogueEntry | undefined {
  const current = catalogue?.find((e) => e.item === save.item)
  return current && current.hash !== save.hash ? current : undefined
}
