import { describe, expect, it } from 'vitest'
import type { CatalogueEntry } from '../bundle/types.ts'
import { photoResults, type PhotoMatch } from './photo.ts'

const entry = (item: string, product: string, kind: CatalogueEntry['kind'] = 'product', kindOf?: string): CatalogueEntry => ({
  item,
  product,
  kind,
  kindOf,
  hash: 'h',
  file: `${item}.json`,
  title: { es: item },
  sample: true,
  status: 'published',
  map: 'world',
  aliases: [],
})
const catalogue = [
  entry('cerveza-marca3-mx', 'cerveza-marca3'),
  entry('cerveza-marca3-cr', 'cerveza-marca3'),
  entry('cafe-tarrazu-taza', 'cafe-tarrazu', 'product', 'cafe-cualquier-origen'),
  entry('cafe-cualquier-origen', 'cafe-cualquier-origen', 'category'),
]
const match = (m: Partial<PhotoMatch>): PhotoMatch => ({ objectType: '', productId: null, categoryId: null, confidence: 1, labelText: null, model: 'm', ...m })

describe('photo results', () => {
  it('lists every record of the matched product, and the category it is a kind of', () => {
    const r = photoResults(catalogue, match({ productId: 'cafe-tarrazu', labelText: 'Tarrazú' }))
    expect(r.products.map((p) => p.entries.map((e) => e.item))).toEqual([['cafe-tarrazu-taza']])
    expect(r.categories.map((e) => e.item)).toEqual(['cafe-cualquier-origen'])
    expect(r.query).toBe('Tarrazú')
  })

  it('puts the records of one product together, in a steady order', () => {
    const r = photoResults(catalogue, match({ productId: 'cerveza-marca3' }))
    expect(r.products[0].entries.map((e) => e.item)).toEqual(['cerveza-marca3-cr', 'cerveza-marca3-mx'])
  })

  it('drops a product this build does not list, keeping the category for what the photo shows', () => {
    const r = photoResults(catalogue, match({ productId: 'nuevo-producto', categoryId: 'cafe-cualquier-origen', objectType: 'coffee' }))
    expect(r.products).toEqual([])
    expect(r.categories.map((e) => e.item)).toEqual(['cafe-cualquier-origen'])
  })
})
