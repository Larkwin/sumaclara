// The licence texts of the third-party software and data that ship inside
// Sumaclara, written to public/third-party-licenses.txt so every copy of the
// web build and the phone apps carries them (MIT, ISC, Apache and the SIL
// Open Font License all ask for that). THIRD_PARTY_NOTICES.md lists the same
// components for readers of the repository.
//
//   npm run notices      after adding, removing or upgrading a dependency
//
// The npm packages come from the production dependency tree; the Android and
// iOS libraries and the map data are listed by hand below, because npm
// doesn't install them.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const LICENCE_FILE = /^(licen[cs]e|copying|ofl)(\.(md|txt))?$/i

interface Pkg {
  name: string
  version: string
  license: string
  text: string
}

function readPackage(dir: string): Pkg {
  const meta = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name: string; version: string; license?: string }
  const file = readdirSync(dir).find((f) => LICENCE_FILE.test(f))
  if (!file) throw new Error(`${meta.name} has no licence file to copy`)
  return { name: meta.name, version: meta.version, license: meta.license ?? 'see text', text: readFileSync(join(dir, file), 'utf8').trim() }
}

// Everything the app bundle can contain: the production dependency tree.
const tree = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { cwd: root }).toString().trim().split('\n').slice(1)
const npm = [...new Set(tree)].map(readPackage).sort((a, b) => a.name.localeCompare(b.name))

// Built into the native apps by Gradle and Swift Package Manager, not npm.
const native = [
  ['Capacitor for Android and iOS (@capacitor/android, @capacitor/ios, capacitor-swift-pm)', 'MIT', 'Drifty Co. (Ionic)'],
  ['ion-android-filesystem, ion-android-camera, ion-ios-filesystem, ion-ios-camera', 'MIT', 'Ionic'],
  ['AndroidX AppCompat, Core, Core KTX, Core SplashScreen, CoordinatorLayout, ExifInterface; Material Components for Android', 'Apache-2.0', 'The Android Open Source Project'],
  ['Gson', 'Apache-2.0', 'Google Inc.'],
  ['kotlinx.coroutines', 'Apache-2.0', 'JetBrains s.r.o. and Kotlin Programming Language contributors'],
]
const apache = readFileSync(join(root, 'infra/node_modules/aws-cdk-lib/LICENSE'), 'utf8').trim()
const worldAtlas = join(root, 'node_modules/world-atlas')
const maps = existsSync(worldAtlas) ? readPackage(worldAtlas) : undefined

const rule = '='.repeat(78)
const out = [
  'Sumaclara: third-party software and data',
  '',
  'Sumaclara is copyright (c) 2026 Larkwin Group Limited. All rights reserved.',
  'It includes the following third-party components, each under its own licence,',
  'reproduced below. Nothing here grants any right to Sumaclara itself.',
  '',
  ...npm.map((p) => [rule, `${p.name} ${p.version} (${p.license})`, rule, '', p.text, ''].join('\n')),
  rule,
  'Libraries in the Android and iOS apps',
  rule,
  '',
  ...native.map(([what, licence, holder]) => `- ${what}: ${licence}, copyright ${holder}.`),
  '',
  'The MIT License, as for the npm packages above, applies to the MIT-licensed libraries, with their',
  'own copyright holders as listed. The Apache License 2.0 follows.',
  '',
  apache,
  '',
  rule,
  'Map data',
  rule,
  '',
  'Map outlines are drawn from Natural Earth (naturalearthdata.com), which is in the public domain.',
  ...(maps ? [`They were read through the world-atlas package ${maps.version} (${maps.license}):`, '', maps.text] : []),
  '',
].join('\n')

writeFileSync(join(root, 'public/third-party-licenses.txt'), out)
console.log(`public/third-party-licenses.txt: ${npm.length} npm packages, ${native.length} native library groups, map data`)
