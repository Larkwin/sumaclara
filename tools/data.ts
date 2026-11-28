// npm run data:check     check data/ and report
// npm run data           check, then write one bundle per item to public/bundles/
// npm run data:strings   print the data text with no current English, as a stub for data/i18n/en.yaml
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { CatalogueEntry } from '../src/bundle/types.ts'
import { check } from './lib/check.ts'
import { catalogueEntry, compileItem, hash12, matchCatalogue, type Untranslated } from './lib/compile.ts'
import { loadDir, type Issue } from './lib/load.ts'

const command = process.argv[2] ?? 'build'
const root = resolve(import.meta.dirname, '..')
const ds = loadDir(join(root, 'data'))
const report = check(ds)

// With `strings`, stdout is the YAML stub alone; the report goes to stderr.
const say = command === 'strings' ? console.error : console.log
const line = (mark: string, i: Issue) => say(`${mark} ${i.file} ${i.path}: ${i.message}`)
report.warnings.forEach((w) => line('!', w))
report.errors.forEach((e) => line('✗', e))

for (const [id, item] of Object.entries(report.items)) {
  const r = item.reach
  const kind = r.item.sample ? 'sample' : 'real'
  say(
    `  ${id}: ${kind}, ${r.item.status}, ${r.nodes.length} nodes, ${r.steps.length} steps, ` +
      `${r.rows.length} claim rows, ${item.missing.length} missing`,
  )
}

if (report.errors.length) {
  say(`\n${report.errors.length} error(s). Nothing written.`)
  process.exit(1)
}

// English is the default display language: every data string needs English, or
// screens mix the two languages. A published item without it fails; a draft is reported.
const untranslated: Record<string, Untranslated[]> = {}
const bundles = Object.keys(report.items).map((id) => compileItem(ds, report.items[id], (untranslated[id] = [])))

if (command === 'strings') {
  const seen = new Set<string>()
  console.log('# Data text with no current English. Fill in each text; keep the hash, which is of the Spanish.')
  for (const [id, list] of Object.entries(untranslated)) {
    const fresh = list.filter((u) => !seen.has(u.key) && seen.add(u.key))
    if (!fresh.length) continue
    console.log(`\n# ${id}`)
    for (const u of fresh) {
      console.log(`${u.key}: { text: "", hash: "${hash12(u.es)}" }  # ${u.stale ? 'STALE ' : ''}es: ${JSON.stringify(u.es)}`)
    }
  }
  process.exit(0)
}

let unEnglished = 0
for (const b of bundles) {
  const n = new Set(untranslated[b.item].map((u) => u.key)).size
  if (!n) continue
  const mark = b.status === 'published' ? '✗' : '!'
  console.log(`${mark} ${b.item}: ${n} data string(s) with no English. List them with npm run data:strings.`)
  if (b.status === 'published') unEnglished++
}
if (unEnglished) {
  console.log(`\n${unEnglished} published item(s) without full English. Nothing written.`)
  process.exit(1)
}

if (command === 'check') {
  console.log('\nData checks pass.')
  process.exit(0)
}

const out = join(root, 'public', 'bundles')
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
const catalogue: CatalogueEntry[] = []
for (const bundle of bundles) {
  const id = bundle.item
  const file = `${id}.${bundle.hash}.json`
  writeFileSync(join(out, file), JSON.stringify(bundle))
  catalogue.push(catalogueEntry(ds, bundle, file))
  const t = bundle.translated.en
  console.log(`  wrote ${file} (English ${t.done} of ${t.total} strings)`)
}
writeFileSync(join(out, 'index.json'), JSON.stringify(catalogue, null, 2))
// The photo-matching function reads this from the site, so a photo is matched
// against what the site lists, with brand checks it can trust.
writeFileSync(join(out, 'match.json'), JSON.stringify(matchCatalogue(ds), null, 2))
console.log(`\n${catalogue.length} bundle(s) in public/bundles.`)
