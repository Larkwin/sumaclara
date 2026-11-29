// Put a signed APK (from npm run apk in the root) on the site, so a phone can
// install it from a link: https://sumaclara.org/downloads/sumaclara.apk always
// gives the newest, and each version also keeps its own address.
//
//   npm run apk:publish -- ../dist-android/sumaclara-1.0-1.apk
//
// It writes into the live site bucket, so it checks the account first. The
// stack's deploys never remove these files (they don't prune), but a rebuilt
// stack starts without them: publish again.
import { ListBucketsCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { GetCallerIdentityCommand, STSClient } from '@aws-sdk/client-sts'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'

const ACCOUNT = '040211217890'
const REGION = 'us-east-1'
const file = process.argv[2]
if (!file?.endsWith('.apk')) throw new Error('usage: npm run apk:publish -- <path to the .apk>')
const versioned = basename(file)
if (!/^sumaclara-[\w.]+-\d+\.apk$/.test(versioned)) throw new Error(`expected a file named like sumaclara-1.0-1.apk, from npm run apk; got ${versioned}`)

const who = await new STSClient({ region: REGION }).send(new GetCallerIdentityCommand({}))
if (who.Account !== ACCOUNT) throw new Error(`these credentials are for account ${who.Account}, not ${ACCOUNT}; stopping`)

const s3 = new S3Client({ region: REGION })
const bucket = (await s3.send(new ListBucketsCommand({}))).Buckets?.map((b) => b.Name ?? '').find((n) => n.startsWith('tracestack-site'))
if (!bucket) throw new Error('no site bucket in this account: deploy the stack first')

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
    }),
  )
// The version's own file never changes; the newest is checked every time.
await put(`downloads/${versioned}`, 'public, max-age=31536000, immutable')
await put('downloads/sumaclara.apk', 'no-cache')
console.log(`https://sumaclara.org/downloads/sumaclara.apk\nhttps://sumaclara.org/downloads/${versioned}`)
