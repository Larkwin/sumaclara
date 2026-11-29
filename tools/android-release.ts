// A signed Android build: builds the web app against the live API, copies it
// into the Android project, builds the release, checks its signature, and
// leaves it in dist-android/.
//
//   npm run apk     an APK, to hand out from the site
//                   then, from infra/: npm run apk:publish -- ../dist-android/<file>.apk
//   npm run aab     an app bundle, for Google Play (uploaded in Play Console)
//
// Both are signed with the same release key, which Google Play also uses to
// sign the app (Play App Signing with our own key), so the two can update each other.
//
// The release key is outside the repository (see android/app/build.gradle).
// Bump versionCode in android/app/build.gradle for every APK handed out, or
// phones that have the app won't take it as an update.
import { execFileSync } from 'node:child_process'
import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const bundle = process.argv.includes('--bundle')
const signing = process.env.SUMACLARA_SIGNING ?? join(homedir(), '.config/sumaclara/android-release.properties')
if (!existsSync(signing)) throw new Error(`no release key: ${signing} is missing (see android/app/build.gradle)`)

// Gradle 8 needs JDK 21; Homebrew's, unless JAVA_HOME says otherwise.
const brewJdk = '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home'
const javaHome = process.env.JAVA_HOME ?? (existsSync(brewJdk) ? brewJdk : undefined)
const sdk = process.env.ANDROID_HOME ?? join(homedir(), 'Library/Android/sdk')

const env = {
  ...process.env,
  VITE_SYNC_URL: process.env.VITE_SYNC_URL ?? 'https://app.sumaclara.org/api',
  VITE_SHARE_URL: process.env.VITE_SHARE_URL ?? 'https://app.sumaclara.org',
  ANDROID_HOME: sdk,
  ...(javaHome && { JAVA_HOME: javaHome }),
}
const run = (cmd: string, args: string[], cwd = root) => execFileSync(cmd, args, { cwd, env, stdio: 'inherit' })

console.log(`Building against ${env.VITE_SYNC_URL}`)
run('npm', ['run', 'build'])
run('npx', ['cap', 'sync', 'android'])
run('./gradlew', ['--quiet', bundle ? 'bundleRelease' : 'assembleRelease'], join(root, 'android'))

const built = join(root, bundle ? 'android/app/build/outputs/bundle/release/app-release.aab' : 'android/app/build/outputs/apk/release/app-release.apk')
if (!existsSync(built)) throw new Error(`nothing signed was built (${built} is missing)`)

// Check the signature: apksigner for an APK (newest build-tools first), jarsigner for a bundle.
let cert: string | undefined
if (bundle) {
  const jarsigner = javaHome ? join(javaHome, 'bin/jarsigner') : 'jarsigner'
  const verify = execFileSync(jarsigner, ['-verify', '-verbose', '-certs', built], { env }).toString()
  if (!verify.includes('jar verified.')) throw new Error(`jarsigner could not verify the bundle:\n${verify.slice(-2000)}`)
  const keytool = javaHome ? join(javaHome, 'bin/keytool') : 'keytool'
  cert = execFileSync(keytool, ['-printcert', '-jarfile', built], { env }).toString().match(/SHA256: ([\dA-F:]+)/)?.[1]?.replace(/:/g, '').toLowerCase()
} else {
  const tools = readdirSync(join(sdk, 'build-tools')).sort().reverse()[0]
  const verify = execFileSync(join(sdk, 'build-tools', tools, 'apksigner'), ['verify', '--print-certs', built], { env }).toString()
  cert = verify.match(/certificate SHA-256 digest: (\w+)/)?.[1]
}
if (!cert) throw new Error('the signature could not be checked')

const gradle = readFileSync(join(root, 'android/app/build.gradle'), 'utf8')
const code = gradle.match(/versionCode (\d+)/)?.[1]
const name = gradle.match(/versionName "([^"]+)"/)?.[1]
mkdirSync(join(root, 'dist-android'), { recursive: true })
const out = join(root, 'dist-android', `sumaclara-${name}-${code}.${bundle ? 'aab' : 'apk'}`)
copyFileSync(built, out)

const sha = createHash('sha256')
for await (const chunk of createReadStream(out)) sha.update(chunk)
console.log(`\n${out}\n  version ${name} (${code})\n  signed by certificate ${cert}\n  file SHA-256 ${sha.digest('hex')}`)
