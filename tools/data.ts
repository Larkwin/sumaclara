// npm run data:check   check data/ and report
// npm run data         check, then write one bundle per item to public/bundles/
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { CatalogueEntry } from '../src/bundle/types.ts'
import { check } from './lib/check.ts'
import { catalogueEntry, compileItem } from './lib/compile.ts'
import { loadDir, type Issue } from './lib/load.ts'

const command = process.argv[2] ?? 'build'
const root = resolve(import.meta.dirname, '..')
const ds = loadDir(join(root, 'data'))
const report = check(ds)

const line = (mark: string, i: Issue) => console.log(`${mark} ${i.file} ${i.path}: ${i.message}`)
report.warnings.forEach((w) => line('!', w))
report.errors.forEach((e) => line('✗', e))

for (const [id, item] of Object.entries(report.items)) {
  const r = item.reach
  const kind = r.item.sample ? 'sample' : 'real'
  console.log(
    `  ${id}: ${kind}, ${r.item.status}, ${r.nodes.length} nodes, ${r.steps.length} steps, ` +
      `${r.rows.length} claim rows, ${item.missing.length} missing`,
  )
}

if (report.errors.length) {
  console.log(`\n${report.errors.length} error(s). Nothing written.`)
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
for (const id of Object.keys(report.items)) {
  const bundle = compileItem(ds, report.items[id])
  const file = `${id}.${bundle.hash}.json`
  writeFileSync(join(out, file), JSON.stringify(bundle))
  catalogue.push(catalogueEntry(ds, bundle, file))
  const t = bundle.translated.en
  console.log(`  wrote ${file} (English ${t.done} of ${t.total} strings)`)
}
writeFileSync(join(out, 'index.json'), JSON.stringify(catalogue, null, 2))
console.log(`\n${catalogue.length} bundle(s) in public/bundles.`)
