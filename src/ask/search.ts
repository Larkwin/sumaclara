// Search on the phone, over the catalogue: titles and variants in both
// languages, and each item's aliases. No network, so it works offline.
// Results come back the way Confirm shows them: products (several records of
// one product together), then the category traces that fit.
import type { CatalogueEntry } from '../bundle/types.ts'

const STOP = new Set([
  'a', 'an', 'the', 'of', 'and', 'with', 'for',
  'un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'de', 'del', 'y', 'en', 'con', 'para',
])

export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

function words(text: string): string[] {
  return normalize(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
}

/** The words of a query worth matching: no articles, nothing shorter than two letters. */
export function terms(query: string): string[] {
  return [...new Set(words(query).filter((w) => w.length > 1 && !STOP.has(w)))]
}

/** A word matches a term exactly, or as the start of it ("cerv" → "cerveza", "pilas" → "pila"). */
function wordScore(word: string, term: string): number {
  if (word === term) return 2
  if (term.length >= 3 && word.startsWith(term)) return 1
  if (word.length >= 4 && term.startsWith(word)) return 1
  return 0
}

function score(entry: CatalogueEntry, query: string, ts: string[]): number {
  const texts = [entry.title.es, entry.title.en, entry.variant?.es, entry.variant?.en, ...entry.aliases]
  const ws = [...new Set(texts.flatMap((t) => (t ? words(t) : [])))]
  let total = 0
  for (const term of ts) total += Math.max(0, ...ws.map((w) => wordScore(w, term)))
  // The whole query is one of the item's own names.
  const whole = normalize(query).trim()
  if (total > 0 && entry.aliases.some((a) => normalize(a) === whole)) total += 3
  return total
}

export interface Results {
  query: string
  /** Matched products, best first; a product with several records lists them all. */
  products: { product: string; entries: CatalogueEntry[] }[]
  /** Category traces that fit: matched by the words, or the category a matched product is a kind of. */
  categories: CatalogueEntry[]
}

export function search(catalogue: CatalogueEntry[], query: string): Results {
  const ts = terms(query)
  const scored = new Map<string, number>()
  if (ts.length) for (const e of catalogue) scored.set(e.item, score(e, query, ts))
  const s = (e: CatalogueEntry) => scored.get(e.item) ?? 0
  const byTitle = (a: CatalogueEntry, b: CatalogueEntry) => a.item.localeCompare(b.item)

  const productHits = catalogue.filter((e) => e.kind !== 'category' && s(e) > 0)
  const products = [...new Set(productHits.map((e) => e.product))]
    .map((product) => ({
      product,
      // Every record of the product, even one the words missed: they may be the same thing.
      entries: catalogue.filter((e) => e.product === product).sort(byTitle),
    }))
    .sort((a, b) => Math.max(...b.entries.map(s)) - Math.max(...a.entries.map(s)) || a.product.localeCompare(b.product))

  const related = new Set(productHits.map((e) => e.kindOf).filter((k): k is string => Boolean(k)))
  const categories = catalogue
    .filter((e) => e.kind === 'category' && (s(e) > 0 || related.has(e.item)))
    .sort((a, b) => s(b) - s(a) || byTitle(a, b))

  return { query, products, categories }
}
