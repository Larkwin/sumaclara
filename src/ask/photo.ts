// Asking by photo: shrink the picture on the phone, send it to the API, and
// turn the answer into what Confirm shows. The server holds the product list
// and the model; the app sends only the photo.
//
//   POST {base}/match  { image: <base64 JPEG> }
//     → 200 { objectType, productId, categoryId, confidence, labelText, model }
import type { CatalogueEntry } from '../bundle/types.ts'
import type { Results } from './search.ts'

export interface PhotoMatch {
  objectType: string
  productId: string | null
  categoryId: string | null
  confidence: number
  labelText: string | null
  model: string
}

/** Long side in pixels: enough to read a label, small enough to send quickly. */
const MAX_SIDE = 1024
/** The server answers within 25 s; give up a little after. */
const TIMEOUT_MS = 28_000

/** The photo as a JPEG no bigger than MAX_SIDE, as base64 and as a URL to show it. */
export async function shrink(file: Blob): Promise<{ base64: string; url: string }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const url = canvas.toDataURL('image/jpeg', 0.82)
  return { url, base64: url.slice(url.indexOf(',') + 1) }
}

export async function matchPhoto(base: string, base64: string, fetchImpl: typeof fetch = (...a) => fetch(...a)): Promise<PhotoMatch> {
  const res = await fetchImpl(`${base.replace(/\/+$/, '')}/match`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ image: base64 }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`server answered ${res.status}`)
  return (await res.json()) as PhotoMatch
}

/**
 * What Confirm lists for a photo: every record of the product it matched, if
 * this build has it, then the category traces for it or for what the photo shows.
 */
export function photoResults(catalogue: CatalogueEntry[], match: PhotoMatch): Results {
  // A product this build doesn't list (an older app than the site) is no match here.
  const entries = match.productId ? catalogue.filter((e) => e.product === match.productId && e.kind !== 'category') : []
  const products = entries.length ? [{ product: match.productId!, entries: [...entries].sort((a, b) => a.item.localeCompare(b.item)) }] : []
  const wanted = new Set([...entries.map((e) => e.kindOf), match.categoryId].filter((k): k is string => Boolean(k)))
  const categories = catalogue.filter((e) => e.kind === 'category' && wanted.has(e.item))
  return { query: match.labelText ?? match.objectType, products, categories }
}
