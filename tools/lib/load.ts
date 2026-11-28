// Reads data/ into one Dataset. Parsing and shape errors become issues with
// the file and path, so the checker can report everything in one pass.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { parse } from 'yaml'
import { z } from 'zod'
import * as S from './schema.ts'

export interface Issue {
  file: string
  path: string
  message: string
}

export type From<T> = T & { file: string }

export interface ClaimRow extends S.ClaimRowIn {
  file: string
  index: number
  /** Claims written in an item's own file apply to that item only. */
  scope?: string
}

export interface Dataset {
  places: Record<string, From<S.PlaceIn>>
  orgs: Record<string, From<S.OrgIn>>
  sources: Record<string, From<S.SourceIn>>
  measures: Record<string, From<S.MeasureIn>>
  contexts: Record<string, From<S.ContextIn>>
  maps: Record<string, From<S.MapIn>>
  items: Record<string, From<S.ItemIn>>
  nodes: Record<string, From<S.NodeIn>>
  steps: Record<string, From<S.StepIn>>
  claims: ClaimRow[]
  /** English translations keyed by string key. */
  translations: Record<string, { text: string; hash: string }>
  issues: Issue[]
}

function emptyDataset(): Dataset {
  return {
    places: {},
    orgs: {},
    sources: {},
    measures: {},
    contexts: {},
    maps: {},
    items: {},
    nodes: {},
    steps: {},
    claims: [],
    translations: {},
    issues: [],
  }
}

function zodIssues(file: string, error: z.ZodError): Issue[] {
  return error.issues.map((i) => ({ file, path: i.path.join('.'), message: i.message }))
}

function addAll<T>(
  ds: Dataset,
  target: Record<string, From<T>>,
  entries: Record<string, T>,
  file: string,
  kind: string,
) {
  for (const [key, value] of Object.entries(entries)) {
    const existing = target[key]
    if (existing) {
      ds.issues.push({ file, path: key, message: `${kind} "${key}" is already defined in ${existing.file}` })
      continue
    }
    target[key] = { ...value, file }
  }
}

/** Load from an in-memory map of paths (relative to data/) to YAML text. */
export function loadFromFiles(files: Record<string, string>): Dataset {
  const ds = emptyDataset()
  const paths = Object.keys(files).sort()

  for (const file of paths) {
    if (!file.endsWith('.yaml')) continue
    let raw: unknown
    try {
      raw = parse(files[file]) ?? {}
    } catch (e) {
      ds.issues.push({ file, path: '', message: `not valid YAML: ${(e as Error).message}` })
      continue
    }

    if (file.startsWith('registry/')) {
      const name = file.slice('registry/'.length) as keyof typeof S.registryFiles
      const schema = S.registryFiles[name]
      if (!schema) {
        ds.issues.push({ file, path: '', message: 'unknown registry file' })
        continue
      }
      const parsed = schema.safeParse(raw)
      if (!parsed.success) {
        ds.issues.push(...zodIssues(file, parsed.error))
        continue
      }
      const target = {
        'places.yaml': ds.places,
        'orgs.yaml': ds.orgs,
        'sources.yaml': ds.sources,
        'measures.yaml': ds.measures,
        'contexts.yaml': ds.contexts,
        'maps.yaml': ds.maps,
      }[name] as Record<string, From<unknown>>
      addAll(ds, target, parsed.data as Record<string, unknown>, file, name.replace('.yaml', '').replace(/s$/, ''))
      continue
    }

    if (file.startsWith('items/')) {
      const parsed = S.ItemFile.safeParse(raw)
      if (!parsed.success) {
        ds.issues.push(...zodIssues(file, parsed.error))
        continue
      }
      const { item, nodes, steps, claims } = parsed.data
      if (item) addAll(ds, ds.items, { [item.id]: item }, file, 'item')
      addAll(ds, ds.nodes, nodes, file, 'node')
      addAll(ds, ds.steps, steps, file, 'step')
      claims.forEach((c, index) => ds.claims.push({ ...c, file, index, scope: item?.id }))
      continue
    }

    if (file === 'i18n/en.yaml') {
      const parsed = z.record(z.string(), S.TranslationIn).safeParse(raw)
      if (!parsed.success) {
        ds.issues.push(...zodIssues(file, parsed.error))
        continue
      }
      for (const [key, t] of Object.entries(parsed.data)) ds.translations[key] = { text: t.text, hash: t.hash }
    }
  }
  return ds
}

function walk(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walk(full))
    else out.push(full)
  }
  return out
}

/** Load every YAML file under a data directory. */
export function loadDir(dir: string): Dataset {
  const files: Record<string, string> = {}
  for (const full of walk(dir)) {
    if (!full.endsWith('.yaml')) continue
    files[relative(dir, full).split(sep).join('/')] = readFileSync(full, 'utf8')
  }
  return loadFromFiles(files)
}
