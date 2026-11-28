// Photo matching, the part that doesn't depend on which model answers: the
// prompt built from the closed list of products, and the check on the answer.
// The /api/match Lambda and the model comparison (infra/scripts/match-eval.ts)
// both use it, so what is compared is what ships.

export interface MatchProduct {
  id: string
  /** The generic class a photo of it shows, such as "AA battery". */
  class: string
  /** One line on what a photo of this exact product shows, brand first. */
  description: string
  /**
   * Words that must be among the label text the model read before its pick
   * counts. Models pick a sample for a real brand they have just read, so the
   * honesty rule (a real brand never opens a sample as if it were that brand)
   * is checked here, not left to the model.
   */
  mustRead: string[]
}

/** What the server matches photos against: compiled from data/ into bundles/match.json. */
export interface MatchCatalogue {
  products: MatchProduct[]
  /** Category traces by the class of object they cover, offered when no product matches. */
  categories: { item: string; class: string }[]
}

export interface Match {
  /** What the photo shows: one of the known classes, or a short name of its own. */
  objectType: string
  /** A product from the list, or null. Never a product the list doesn't hold. */
  productId: string | null
  confidence: number
  /** Words read on a label, as written. */
  labelText: string | null
}

export const SYSTEM_PROMPT =
  'You identify everyday products in photos for an app that shows where things come from. Answer with JSON only, no other text.'

export function matchPrompt(products: MatchProduct[], extraClasses: string[] = []): string {
  const classes = [...new Set([...products.map((p) => p.class), ...extraClasses])]
  return [
    'Products we have a trace for:',
    ...products.map((p) => `- id: ${p.id} · class: ${p.class} · ${p.description}`),
    '',
    `Known classes: ${classes.join(', ')}.`,
    '',
    'Rules:',
    '1. object_type: the main object in the photo. Use one of the known classes if it fits; otherwise a short English name. If no object can be made out (a blank, dark or blurred photo), use "nothing clear" and do not guess.',
    '2. product_id: choose a product only if the photo clearly shows that product\'s brand name on a label or sticker. A different brand, or no readable brand, is not a match: use null. Never choose a product only because it is the same kind of object.',
    '3. label_text: the main words you can read on labels or stickers, exactly as written in any language, or null.',
    '4. confidence: from 0 to 1, how sure you are of product_id, or that nothing matches.',
    '',
    'Reply with only this JSON:',
    '{"object_type": string, "product_id": string or null, "confidence": number, "label_text": string or null}',
  ].join('\n')
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** The category trace for what the model saw: its class named in the object type, or the other way round. */
export function categoryFor(objectType: string, categories: MatchCatalogue['categories']): string | null {
  const seen = fold(objectType)
  if (!seen) return null
  const hit = categories.find((c) => seen.includes(fold(c.class)) || fold(c.class).includes(seen))
  return hit?.item ?? null
}

/** The JSON object in a model's reply (bare, fenced, or alone in an array). */
function firstObject(reply: string): Record<string, unknown> | null {
  const start = reply.indexOf('{')
  const end = reply.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const raw: unknown = JSON.parse(reply.slice(start, end + 1))
    return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null
  } catch {
    // Several objects, or an array of them: take the first whole one.
    const match = reply.slice(start).match(/^\{[^{}]*\}/)
    try {
      return match ? JSON.parse(match[0]) : null
    } catch {
      return null
    }
  }
}

/** A model's reply as a match, checked against the product list. Null if the reply holds no answer. */
export function parseMatch(reply: string, products: MatchProduct[]): Match | null {
  const raw = firstObject(reply)
  if (!raw) return null
  const labelText = typeof raw.label_text === 'string' && raw.label_text.trim() ? raw.label_text.trim() : null
  const id = typeof raw.product_id === 'string' ? raw.product_id : null
  // A product the list doesn't hold, or whose brand the model didn't read, is no match.
  const product = products.find((p) => p.id === id)
  const read = product && labelText !== null && product.mustRead.every((w) => fold(labelText).includes(fold(w)))
  return {
    objectType: typeof raw.object_type === 'string' ? raw.object_type : '',
    productId: product && read ? product.id : null,
    confidence: typeof raw.confidence === 'number' ? Math.min(1, Math.max(0, raw.confidence)) : 0,
    labelText,
  }
}
