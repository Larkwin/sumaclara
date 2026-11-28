import { describe, expect, it } from 'vitest'
import type { CatalogueEntry } from '../bundle/types.ts'
import { newerVersion } from './versions.ts'

const entry = (hash: string): CatalogueEntry => ({
  item: 'bateria-marca-aa',
  hash,
  file: `bateria-marca-aa.${hash}.json`,
  title: { es: 'Una batería BRAND1' },
  product: 'bateria-marca-aa',
  kind: 'product',
  sample: true,
  status: 'published',
  map: 'world',
  aliases: [],
})
const save = { id: 's1', item: 'bateria-marca-aa', hash: 'old111', path: ['bateria'], lens: 'made' as const, savedAt: '' }

describe('a saved trace and the current data', () => {
  it('offers the newer version when the data has changed since saving', () => {
    expect(newerVersion(save, [entry('new222')])?.hash).toBe('new222')
  })
  it('says nothing when the save is still current, or the item is gone', () => {
    expect(newerVersion(save, [entry('old111')])).toBeUndefined()
    expect(newerVersion(save, [])).toBeUndefined()
    expect(newerVersion(save, null)).toBeUndefined()
  })
})
