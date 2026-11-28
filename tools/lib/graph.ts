// Walks one item's graph from its root node and records everything it reaches,
// with the file and path of each reference, so the checker can point at it.
import type { ClaimRow, Dataset, From } from './load.ts'
import type * as S from './schema.ts'

export const PLACEHOLDER = /\[[^\]]*\]/

export function isPlaceholder(value: unknown): boolean {
  return typeof value === 'string' && PLACEHOLDER.test(value)
}

/** A value still waiting for its figure or words, such as { n: "[##]" }. */
export function isPlaceholderValue(value: S.ValueIn | undefined): boolean {
  if (!value) return false
  if ('n' in value) return typeof value.n === 'string'
  if ('text' in value) return isPlaceholder(value.text)
  if ('list' in value) return value.list.some(isPlaceholder)
  return false
}

export type RefKind = 'node' | 'step' | 'place' | 'org' | 'source' | 'context' | 'measure' | 'item'

export interface Site {
  file: string
  at: string
}
export interface Ref extends Site {
  kind: RefKind
  id: string
}
export interface ClaimSite extends Site {
  claim: S.ClaimIn
}
export interface TextSite extends Site {
  text: string
}
export interface ValueSite extends Site {
  value: S.ValueIn
}

export interface Reach {
  item: From<S.ItemIn>
  nodes: string[]
  steps: string[]
  places: Set<string>
  orgs: Set<string>
  sources: Set<string>
  contexts: string[]
  /** Claim rows that apply to this item. */
  rows: ClaimRow[]
  /** Claim rows in this item's file whose subject the item never reaches. */
  stray: ClaimRow[]
  /**
   * Item measures taken from the category the item is a kind of: those the item
   * doesn't state, or states only as a placeholder. An explicit Unknown is stated.
   * A category's own placeholder is never taken.
   */
  inherited: { row: ClaimRow; from: string }[]
  refs: Ref[]
  claims: ClaimSite[]
  texts: TextSite[]
  values: ValueSite[]
  cycles: Site[]
}

export function reach(ds: Dataset, itemId: string): Reach {
  const item = ds.items[itemId]
  const r: Reach = {
    item,
    nodes: [],
    steps: [],
    places: new Set(),
    orgs: new Set(),
    sources: new Set(),
    contexts: [],
    rows: [],
    stray: [],
    inherited: [],
    refs: [],
    claims: [],
    texts: [],
    values: [],
    cycles: [],
  }

  const ref = (kind: RefKind, id: string | undefined, file: string, at: string) => {
    if (id === undefined) return
    r.refs.push({ kind, id, file, at })
    if (isPlaceholder(id)) return
    if (kind === 'place' && ds.places[id]) r.places.add(id)
    if (kind === 'org' && ds.orgs[id]) r.orgs.add(id)
    if (kind === 'source' && ds.sources[id]) {
      r.sources.add(id)
      const publisher = ds.sources[id].publisher
      if (publisher) ref('org', publisher, ds.sources[id].file, `${id}.publisher`)
    }
  }
  const text = (value: string | undefined, file: string, at: string) => {
    if (value !== undefined) r.texts.push({ text: value, file, at })
  }
  const claim = (c: S.ClaimIn | undefined, file: string, at: string) => {
    if (!c) return
    r.claims.push({ claim: c, file, at })
    ref('source', c.source, file, `${at}.source`)
    text(c.note, file, `${at}.note`)
    text(c.reason, file, `${at}.reason`)
    text(c.would_need, file, `${at}.would_need`)
  }
  const legs = (list: S.LegIn[] | undefined, file: string, at: string) => {
    list?.forEach((leg, j) => {
      const base = `${at}.legs[${j}]`
      ref('place', leg.place, file, `${base}.place`)
      ref('org', leg.org, file, `${base}.org`)
      claim(leg.location, file, `${base}.location`)
      text(leg.activity, file, `${base}.activity`)
    })
  }

  const seenNodes = new Set<string>()
  const seenSteps = new Set<string>()

  const visitNode = (id: string, file: string, at: string, path: string[]) => {
    ref('node', id, file, at)
    const node = ds.nodes[id]
    if (!node) return
    if (path.includes(id)) {
      r.cycles.push({ file: node.file, at: `nodes.${id}: ${[...path, id].join(' → ')}` })
      return
    }
    if (seenNodes.has(id)) return
    seenNodes.add(id)
    r.nodes.push(id)
    text(node.name, node.file, `nodes.${id}.name`)
    if (node.made_by) visitStep(node.made_by, node.file, `nodes.${id}.made_by`, [...path, id])
  }

  const visitStep = (id: string, file: string, at: string, path: string[]) => {
    ref('step', id, file, at)
    const step = ds.steps[id]
    if (!step || seenSteps.has(id)) return
    seenSteps.add(id)
    r.steps.push(id)
    const f = step.file
    const base = `steps.${id}`
    text(step.title, f, `${base}.title`)
    text(step.summary, f, `${base}.summary`)
    text(step.reason, f, `${base}.reason`)
    text(step.would_need, f, `${base}.would_need`)
    ref('place', step.place, f, `${base}.place`)
    ref('org', step.operator, f, `${base}.operator`)
    claim(step.location, f, `${base}.location`)
    step.inputs.forEach((input, i) => {
      const ib = `${base}.inputs[${i}]`
      claim(input.contains, f, `${ib}.contains`)
      if (input.amount) {
        claim(input.amount, f, `${ib}.amount`)
        r.values.push({ value: input.amount.value, file: f, at: `${ib}.amount.value` })
      }
      claim(input.origin, f, `${ib}.origin`)
      ref('place', input.origin.place, f, `${ib}.origin.place`)
      text(input.note, f, `${ib}.note`)
      legs(input.legs, f, ib)
      visitNode(input.node, f, `${ib}.node`, path)
    })
  }

  visitNode(item.root, item.file, 'item.root', [])
  if (item.here) {
    ref('place', item.here.place, item.file, 'item.here.place')
    ref('org', item.here.org, item.file, 'item.here.org')
    claim(item.here, item.file, 'item.here')
    text(item.here.activity, item.file, 'item.here.activity')
    legs(item.here.legs, item.file, 'item.here')
  }
  text(item.per, item.file, 'item.per')
  text(item.variant, item.file, 'item.variant')

  // Data stays where its source puts it: a context (a country and a commodity)
  // applies to a step in that country whose output is that commodity.
  for (const [cid, ctx] of Object.entries(ds.contexts)) {
    const country = ds.places[ctx.place]?.iso2
    const applies = r.steps.some((sid) => {
      const place = ds.steps[sid].place
      if (!place || ds.places[place]?.iso2 !== country) return false
      return r.nodes.some((nid) => ds.nodes[nid].made_by === sid && ds.nodes[nid].commodity === ctx.commodity)
    })
    if (applies) {
      r.contexts.push(cid)
      ref('place', ctx.place, ctx.file, `${cid}.place`)
    }
  }

  const subjects = new Set([
    `item/${itemId}`,
    ...r.nodes.map((n) => `node/${n}`),
    ...r.steps.map((s) => `step/${s}`),
    ...[...r.orgs].map((o) => `org/${o}`),
    ...r.contexts.map((c) => `context/${c}`),
  ])
  for (const row of ds.claims) {
    if (row.scope !== undefined && row.scope !== itemId) continue
    if (!subjects.has(row.on)) continue
    r.rows.push(row)
    const at = `claims[${row.index}]`
    ref('measure', row.measure, row.file, `${at}.measure`)
    claim(row, row.file, at)
    text(row.per, row.file, `${at}.per`)
    if (row.value !== undefined) r.values.push({ value: row.value, file: row.file, at: `${at}.value` })
  }
  // Claims in this item's own file aimed at something the item never reaches.
  r.stray = ds.claims.filter((row) => row.scope === itemId && !subjects.has(row.on))

  // Category fallback: what the item lacks, its category fills. Measures only for
  // now; the inherited rows' sources count as reached, so the checks see them.
  const category = item.kind_of ? ds.items[item.kind_of] : undefined
  if (category) {
    const stated = new Set(
      r.rows
        .filter((row) => (row.on === `item/${itemId}` || row.on.startsWith('context/')) && !isPlaceholderValue(row.value ?? undefined))
        .map((row) => row.measure),
    )
    for (const row of ds.claims) {
      if (row.on !== `item/${category.id}` || (row.scope !== undefined && row.scope !== category.id)) continue
      // A category still waiting for its own figure has nothing to give yet.
      if (stated.has(row.measure) || isPlaceholderValue(row.value ?? undefined)) continue
      r.inherited.push({ row, from: category.id })
      const at = `claims[${row.index}]`
      ref('measure', row.measure, row.file, `${at}.measure`)
      claim(row, row.file, at)
      text(row.per, row.file, `${at}.per`)
      if (row.value !== undefined) r.values.push({ value: row.value, file: row.file, at: `${at}.value` })
    }
  }

  return r
}
