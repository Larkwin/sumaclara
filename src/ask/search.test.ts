// Search over the real catalogue, as the build writes it.
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { check } from '../../tools/lib/check.ts'
import { catalogueEntry, compileItem } from '../../tools/lib/compile.ts'
import { loadDir } from '../../tools/lib/load.ts'
import { search, terms } from './search.ts'

const ds = loadDir(fileURLToPath(new URL('../../data', import.meta.url)))
const report = check(ds)
const catalogue = Object.keys(report.items).map((id) => catalogueEntry(ds, compileItem(ds, report.items[id]), `${id}.json`))
const items = (r: ReturnType<typeof search>) => ({
  products: r.products.map((p) => p.entries.map((e) => e.item)),
  categories: r.categories.map((e) => e.item),
})

describe('search', () => {
  it('drops articles and accents from the query', () => {
    expect(terms('Una taza de Café')).toEqual(['taza', 'cafe'])
  })

  it('finds the Tarrazú cup and offers its category beside it', () => {
    expect(items(search(catalogue, 'café tarrazú'))).toEqual({
      products: [['cafe-tarrazu-taza']],
      categories: ['cafe-cualquier-origen'],
    })
  })

  it('lists both beer records together, as possibly the same product', () => {
    expect(items(search(catalogue, 'cerveza')).products).toEqual([['cerveza-marca3-cr', 'cerveza-marca3-mx']])
    // English titles count too.
    expect(items(search(catalogue, 'beer')).products).toEqual([['cerveza-marca3-cr', 'cerveza-marca3-mx']])
  })

  it('matches plurals and the start of a word', () => {
    expect(items(search(catalogue, 'pilas')).products).toEqual([['bateria-marca-aa']])
    expect(items(search(catalogue, 'piñ')).products).toEqual([['pina-marca2']])
  })

  it('finds the AA category by its own words', () => {
    expect(items(search(catalogue, 'pila alcalina')).categories).toEqual(['bateria-aa-tipica'])
  })

  it('finds nothing for an object it has no trace for', () => {
    expect(items(search(catalogue, 'zapatos'))).toEqual({ products: [], categories: [] })
    expect(items(search(catalogue, 'de la'))).toEqual({ products: [], categories: [] })
  })
})
