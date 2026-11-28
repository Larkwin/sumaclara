// The rules from the technical design: references resolve, samples stay
// separate, unknowns carry a reason, and missing fields are listed. A published
// real item with a missing field fails; drafts and samples build with a list.
import type { Missing } from '../../src/bundle/types.ts'
import { isPlaceholder, reach, type Reach } from './graph.ts'
import type { Dataset, Issue } from './load.ts'

export interface MissingAt extends Missing {
  file: string
}

export interface ItemReport {
  item: string
  errors: Issue[]
  warnings: Issue[]
  missing: MissingAt[]
  reach: Reach
}

export interface CheckReport {
  errors: Issue[]
  warnings: Issue[]
  items: Record<string, ItemReport>
}

const NEEDS_COORDS = new Set(['region', 'zone', 'city', 'site', 'port'])

export function check(ds: Dataset): CheckReport {
  const report: CheckReport = { errors: [...ds.issues], warnings: [], items: {} }
  for (const id of Object.keys(ds.items).sort()) {
    const item = checkItem(ds, id)
    report.items[id] = item
    report.errors.push(...item.errors)
    report.warnings.push(...item.warnings)
  }

  // A product matched by photo needs words on its label to check the match against.
  for (const item of Object.values(ds.items)) {
    if (item.photo && item.kind !== 'category' && !(item.photo.description && item.photo.must_read?.length)) {
      report.errors.push({ file: item.file, path: 'item.photo', message: 'a product matched by photo needs a description and must_read words' })
    }
  }

  // One product, several items: each needs a variant to tell them apart.
  const byProduct = new Map<string, string[]>()
  for (const [id, item] of Object.entries(ds.items)) byProduct.set(item.product, [...(byProduct.get(item.product) ?? []), id])
  for (const ids of byProduct.values()) {
    if (ids.length < 2) continue
    for (const id of ids) {
      if (!ds.items[id].variant) {
        report.errors.push({ file: ds.items[id].file, path: 'item.variant', message: `product "${ds.items[id].product}" has ${ids.length} items; each needs a variant` })
      }
    }
  }

  const usedNodes = new Set(Object.values(report.items).flatMap((i) => i.reach.nodes))
  for (const [id, node] of Object.entries(ds.nodes)) {
    if (!usedNodes.has(id)) report.warnings.push({ file: node.file, path: `nodes.${id}`, message: 'no item uses this node' })
  }
  return report
}

function checkItem(ds: Dataset, itemId: string): ItemReport {
  const r = reach(ds, itemId)
  const item = r.item
  const errors: Issue[] = []
  const warnings: Issue[] = []
  const missing: MissingAt[] = []
  const miss = (file: string, at: string, field: string) => {
    if (!missing.some((m) => m.file === file && m.at === at)) missing.push({ file, at, field })
  }

  const tables: Record<string, Record<string, unknown>> = {
    node: ds.nodes,
    step: ds.steps,
    place: ds.places,
    org: ds.orgs,
    source: ds.sources,
    context: ds.contexts,
    measure: ds.measures,
    item: ds.items,
  }
  for (const ref of r.refs) {
    if (isPlaceholder(ref.id)) miss(ref.file, ref.at, ref.kind)
    else if (!tables[ref.kind][ref.id]) {
      errors.push({ file: ref.file, path: ref.at, message: `unknown ${ref.kind} "${ref.id}"` })
    }
  }
  if (item.kind_of && !ds.items[item.kind_of]) {
    errors.push({ file: item.file, path: 'item.kind_of', message: `unknown category item "${item.kind_of}"` })
  } else if (item.kind_of && ds.items[item.kind_of].kind !== 'category') {
    errors.push({ file: item.file, path: 'item.kind_of', message: `"${item.kind_of}" is not a category item` })
  }
  for (const c of r.cycles) errors.push({ file: c.file, path: c.at, message: 'the chain loops back on itself' })

  for (const { claim, file, at } of r.claims) {
    if (claim.grade === 'unknown') {
      if (!claim.reason && !claim.would_need) {
        errors.push({ file, path: at, message: 'an unknown claim needs a reason or would_need' })
      }
    } else if (!claim.source) {
      miss(file, `${at}.source`, 'source')
    }
  }
  for (const t of r.texts) if (isPlaceholder(t.text)) miss(t.file, t.at, 'text')
  for (const v of r.values) {
    if (v.value && 'n' in v.value && typeof v.value.n === 'string') miss(v.file, v.at, 'value')
  }

  for (const sid of r.steps) {
    const step = ds.steps[sid]
    const base = `steps.${sid}`
    if (step.known) {
      // A place can be an explicit Unknown, as for a category: made anywhere.
      if (!step.place) {
        if (step.location?.grade !== 'unknown') miss(step.file, `${base}.place`, 'place')
      } else if (!step.location) miss(step.file, `${base}.location`, 'location')
    } else {
      if (!step.reason) errors.push({ file: step.file, path: base, message: 'where the record stops, a reason is required' })
      if (step.inputs.length) errors.push({ file: step.file, path: base, message: 'a step with an unknown maker cannot have inputs' })
    }
    // Journey links carry a location: a part nobody here made needs a place of
    // origin, unless its origin is unknown.
    step.inputs.forEach((input, i) => {
      const producer = ds.nodes[input.node]?.made_by
      if (!producer && input.origin.grade !== 'unknown' && !input.origin.place) {
        miss(step.file, `${base}.inputs[${i}].origin.place`, 'place')
      }
    })
    const numbers = step.inputs.map((i) => i.n)
    const repeated = numbers.filter((n, i) => numbers.indexOf(n) !== i)
    if (repeated.length) errors.push({ file: step.file, path: `${base}.inputs`, message: `balloon numbers repeat: ${repeated.join(', ')}` })
    const principals = step.inputs.filter((i) => i.principal).length
    if (principals > 1) errors.push({ file: step.file, path: `${base}.inputs`, message: 'more than one principal input' })
    if (principals === 0 && step.inputs.length > 1) {
      warnings.push({ file: step.file, path: `${base}.inputs`, message: 'no principal input; routes follow balloon 1' })
    }
  }

  for (const pid of r.places) {
    const place = ds.places[pid]
    if (NEEDS_COORDS.has(place.kind) && (typeof place.lat !== 'number' || typeof place.lon !== 'number')) {
      miss(place.file, `${pid}.lat`, 'coordinates')
    }
    if (place.kind !== 'country' && !place.name) miss(place.file, `${pid}.name`, 'name')
    if (isPlaceholder(place.name)) miss(place.file, `${pid}.name`, 'name')
  }
  for (const oid of r.orgs) {
    const org = ds.orgs[oid]
    if (isPlaceholder(org.name)) miss(org.file, `${oid}.name`, 'name')
  }
  for (const sid of r.sources) {
    const source = ds.sources[sid]
    if (isPlaceholder(source.name)) miss(source.file, `${sid}.name`, 'name')
    if (isPlaceholder(source.published)) miss(source.file, `${sid}.published`, 'date')
  }

  if (!item.sample) {
    const fictional = [
      ...[...r.places].filter((id) => ds.places[id].fictional).map((id) => `place "${id}"`),
      ...[...r.orgs].filter((id) => ds.orgs[id].fictional).map((id) => `organisation "${id}"`),
      ...[...r.sources].filter((id) => ds.sources[id].fictional).map((id) => `source "${id}"`),
    ]
    for (const what of fictional) {
      errors.push({ file: item.file, path: 'item.sample', message: `a real item reaches the fictional ${what}` })
    }
  }

  const seen = new Map<string, string>()
  for (const row of r.rows) {
    const at = `claims[${row.index}]`
    const measure = ds.measures[row.measure]
    if (measure?.computed) {
      errors.push({ file: row.file, path: at, message: `"${row.measure}" is calculated by the compiler; don't write it` })
    }
    if (measure?.unit && row.unit && row.unit !== measure.unit) {
      warnings.push({ file: row.file, path: at, message: `unit "${row.unit}" differs from the measure's "${measure.unit}"` })
    }
    const key = `${row.on} ${row.measure}`
    const first = seen.get(key)
    if (first) errors.push({ file: row.file, path: at, message: `${key} is already claimed in ${first}` })
    else seen.set(key, `${row.file} ${at}`)
  }
  for (const row of r.stray) {
    errors.push({ file: row.file, path: `claims[${row.index}].on`, message: `"${row.on}" is not part of this item's trace` })
  }

  if (item.status === 'published' && !item.sample && missing.length) {
    errors.push({ file: item.file, path: 'item.status', message: `published, but ${missing.length} field(s) are missing` })
  }

  return { item: itemId, errors, warnings, missing, reach: r }
}
