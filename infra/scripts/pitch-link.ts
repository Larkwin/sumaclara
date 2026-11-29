// The presenter's private link for the pitch remote: the key from Secrets
// Manager and the speaker notes from the private copy, packed after the #.
// Open it on the phone, and /pitch?screen#present on the big screen.
// Temporary: removed after the hackathon, with the rest of the remote.
//
//   npm run pitch:link                      notes from ../Claude outputs/pitch-notes.json
//   npm run pitch:link -- <notes.json>      notes from elsewhere ({ t, notes }[], <b> for bold)
//
// The link holds the key: send it only to your own phone.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager'
import { GetCallerIdentityCommand, STSClient } from '@aws-sdk/client-sts'
import { deckTitles, encodeNotes, linkNotes, presenterLink, screenLink } from '../lambda/pitch-core.ts'

const ACCOUNT = '040211217890'
const REGION = 'us-east-1'
const SITE = 'https://sumaclara.org'

const notesFile = process.argv[2] ?? new URL('../../Claude outputs/pitch-notes.json', import.meta.url)
const titles = deckTitles(readFileSync(new URL('../../site/pitch.html', import.meta.url), 'utf8'))
const notes = linkNotes(JSON.parse(readFileSync(notesFile, 'utf8')), titles)

const who = await new STSClient({ region: REGION }).send(new GetCallerIdentityCommand({}))
if (who.Account !== ACCOUNT) throw new Error(`these credentials are for account ${who.Account}, not ${ACCOUNT}; stopping`)
const secret = await new SecretsManagerClient({ region: REGION }).send(new GetSecretValueCommand({ SecretId: 'sdg-trace/pitch-remote-key' }))
const key = (secret.SecretString ?? '').trim()
if (!key) throw new Error('the pitch remote key is empty: deploy the stack first')

const link = presenterLink(SITE, key, await encodeNotes(notes))
console.log(`The big screen: ${screenLink(SITE)}\n`)
console.log(`${notes.length} slides of notes, ${link.length} characters. The presenter's link, for your phone:\n\n${link}\n`)
try {
  execFileSync('pbcopy', { input: link })
  console.log('Copied to the clipboard. Send it to your phone only: it holds the key.')
} catch {
  console.log('Send it to your phone only: it holds the key.')
}
