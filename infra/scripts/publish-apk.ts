// Put the Android app on the site, so a phone can install it from a link:
// https://sumaclara.org/downloads/sumaclara.apk always gives the newest, and
// each version also keeps its own address. The steps around it are in
// docs/releasing.md.
//
//   npm run apk:publish -- ~/Downloads/<the signed universal APK from Play Console>.apk
//
// It only takes an APK that Google Play signed (our certificate below), for
// org.sumaclara.app, without Play's install check, with a higher version code
// than the one on the site:
// anything else would make phones refuse the next update. It reads the
// version from the APK itself, so the file can have any name.
//
// It writes into the live site bucket, so it checks the account first. The
// stack's deploys never remove these files (they don't prune), but a rebuilt
// stack starts without them: publish again.
import { HeadObjectCommand, ListBucketsCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { GetCallerIdentityCommand, STSClient } from '@aws-sdk/client-sts'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const ACCOUNT = '040211217890'
const REGION = 'us-east-1'
const PACKAGE = 'org.sumaclara.app'
/** Google Play's app signing certificate for org.sumaclara.app (SHA-256), from Play Console. */
const PLAY_SIGNING_CERT = '701c559600060c42e13a00f65fa0cb84e463e2dbe048f94b73a42e833dd0a866'

const file = process.argv[2]
if (!file?.endsWith('.apk') || !existsSync(file)) throw new Error('usage: npm run apk:publish -- <path to the signed universal APK from Play Console>')

// The Android SDK's own tools read the APK: newest build-tools first.
const sdk = process.env.ANDROID_HOME ?? join(homedir(), 'Library/Android/sdk')
const tools = join(sdk, 'build-tools', readdirSync(join(sdk, 'build-tools')).sort().reverse()[0])
// apksigner runs on Java: Homebrew's JDK 21, unless JAVA_HOME says otherwise.
const brewJdk = '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home'
const javaHome = process.env.JAVA_HOME ?? (existsSync(brewJdk) ? brewJdk : undefined)
const env = { ...process.env, ...(javaHome && { JAVA_HOME: javaHome, PATH: `${javaHome}/bin:${process.env.PATH}` }) }
const badging = execFileSync(join(tools, 'aapt2'), ['dump', 'badging', file]).toString()
const pkg = badging.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m)
if (!pkg) throw new Error('could not read the package name and version from the APK')
const [, name, code, version] = pkg
if (name !== PACKAGE) throw new Error(`this APK is ${name}, not ${PACKAGE}`)

// Play's Automatic protection adds an install check that sends anyone who didn't
// install from Google Play to Play instead: such an APK is useless on the site.
const manifest = execFileSync(join(tools, 'aapt2'), ['dump', 'xmltree', file, '--file', 'AndroidManifest.xml']).toString()
if (manifest.includes('com.pairip.licensecheck'))
  throw new Error(
    "this APK carries Google Play's install check (Automatic protection), so it would only send people to Play. " +
      'Turn Automatic protection off in Play Console (App integrity), upload a new version, and download its APK.',
  )

const certs = execFileSync(join(tools, 'apksigner'), ['verify', '--print-certs', file], { env }).toString()
const cert = certs.match(/certificate SHA-256 digest: (\w+)/)?.[1]
if (cert !== PLAY_SIGNING_CERT)
  throw new Error(
    `this APK is signed by ${cert ?? 'nothing'}, not Google Play's key for ${PACKAGE}. ` +
      "Publish the signed universal APK from Play Console (App bundle explorer → Downloads), not one from npm run apk.",
  )

const who = await new STSClient({ region: REGION }).send(new GetCallerIdentityCommand({}))
if (who.Account !== ACCOUNT) throw new Error(`these credentials are for account ${who.Account}, not ${ACCOUNT}; stopping`)

const s3 = new S3Client({ region: REGION })
const bucket = (await s3.send(new ListBucketsCommand({}))).Buckets?.map((b) => b.Name ?? '').find((n) => n.startsWith('tracestack-site'))
if (!bucket) throw new Error('no site bucket in this account: deploy the stack first')

// Never go backwards: a phone won't install a lower version code over a higher one.
const live = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: 'downloads/sumaclara.apk' })).catch(() => undefined)
const liveCode = Number(live?.Metadata?.['version-code'] ?? 0)
if (liveCode >= Number(code)) throw new Error(`the site already has version code ${liveCode}; this APK is ${code}. Raise versionCode and build again.`)

const versioned = `sumaclara-${version}-${code}.apk`
const body = readFileSync(file)
const put = (key: string, cacheControl: string) =>
  s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: 'application/vnd.android.package-archive',
      ContentDisposition: 'attachment; filename="sumaclara.apk"',
      CacheControl: cacheControl,
      Metadata: { 'version-code': code, 'version-name': version },
    }),
  )
// The version's own file never changes; the newest is checked every time.
await put(`downloads/${versioned}`, 'public, max-age=31536000, immutable')
await put('downloads/sumaclara.apk', 'no-cache')
console.log(`${version} (${code}), signed by Google Play\nhttps://sumaclara.org/downloads/sumaclara.apk\nhttps://sumaclara.org/downloads/${versioned}`)
