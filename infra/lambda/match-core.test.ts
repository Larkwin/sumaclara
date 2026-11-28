import { describe, expect, it } from 'vitest'
import { matchPrompt, parseMatch, type MatchProduct } from './match-core.ts'

const products: MatchProduct[] = [
  { id: 'bateria-marca-aa', class: 'AA battery', description: 'An AA battery labelled BRAND1.', mustRead: ['BRAND1'] },
  { id: 'cafe-tarrazu', class: 'cup of coffee', description: 'Tarrazú coffee.', mustRead: ['Tarrazú'] },
]
const reply = (o: object) => JSON.stringify(o)

describe('photo match', () => {
  it('keeps a pick whose brand the model read on the label', () => {
    const m = parseMatch(reply({ object_type: 'AA battery', product_id: 'bateria-marca-aa', confidence: 0.9, label_text: 'BRAND1 AA 1.5V' }), products)
    expect(m).toEqual({ objectType: 'AA battery', productId: 'bateria-marca-aa', confidence: 0.9, labelText: 'BRAND1 AA 1.5V' })
  })

  it('drops a sample picked for a real brand: a Duracell never opens the BRAND1 sample', () => {
    const m = parseMatch(reply({ object_type: 'AA battery', product_id: 'bateria-marca-aa', confidence: 0.95, label_text: 'DURACELL 1.5 VOLTS' }), products)
    expect(m?.productId).toBeNull()
    expect(m?.objectType).toBe('AA battery')
  })

  it('matches brand words without accents or case', () => {
    expect(parseMatch(reply({ object_type: 'coffee', product_id: 'cafe-tarrazu', confidence: 1, label_text: 'CAFE TARRAZU' }), products)?.productId).toBe('cafe-tarrazu')
  })

  it('refuses an id the list does not hold', () => {
    expect(parseMatch(reply({ object_type: 'shoe', product_id: 'zapato-1', confidence: 1, label_text: 'zapato-1' }), products)?.productId).toBeNull()
  })

  it('reads JSON fenced in markdown, or alone in an array', () => {
    const fenced = '```json\n[\n {"object_type": "liqueur bottle", "product_id": null, "confidence": 0.9, "label_text": "Café Rica"}\n]\n```'
    expect(parseMatch(fenced, products)).toMatchObject({ objectType: 'liqueur bottle', productId: null, labelText: 'Café Rica' })
    expect(parseMatch('I cannot tell.', products)).toBeNull()
  })

  it('lists every product and class in the prompt', () => {
    const p = matchPrompt(products, ['coffee'])
    expect(p).toContain('id: bateria-marca-aa · class: AA battery')
    expect(p).toContain('Known classes: AA battery, cup of coffee, coffee.')
    expect(p).toContain('"nothing clear"')
  })
})
