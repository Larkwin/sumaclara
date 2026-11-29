// What people have asked us to trace: the counts kept by /api/requests, most
// asked first. It reads the live table, so it checks the account first.
//
//   node scripts/requests.ts          a table in the terminal
//   node scripts/requests.ts --csv    CSV on stdout, safe to open in a spreadsheet
//
// The text was checked before it was kept (lambda/request-core.ts), but it is
// still what strangers typed: it is printed as plain text, and every CSV cell
// is quoted and escaped so a spreadsheet won't run it as a formula.
import { DynamoDBClient, paginateListTables } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, paginateScan } from '@aws-sdk/lib-dynamodb'
import { GetCallerIdentityCommand, STSClient } from '@aws-sdk/client-sts'
import { safeCell } from '../lambda/request-core.ts'

const ACCOUNT = '040211217890'
const REGION = 'us-east-1'
const csv = process.argv.includes('--csv')

const who = await new STSClient({ region: REGION }).send(new GetCallerIdentityCommand({}))
if (who.Account !== ACCOUNT) throw new Error(`these credentials are for account ${who.Account}, not ${ACCOUNT}; stopping`)

const db = new DynamoDBClient({ region: REGION })
let table: string | undefined
for await (const page of paginateListTables({ client: db }, {})) table ??= page.TableNames?.find((t) => t.startsWith('TraceStack-Requests'))
if (!table) throw new Error('no requests table in this account yet: deploy first')

interface Row {
  text: string
  count: number
  via?: Set<string>
  firstDay: string
  lastDay: string
}
const rows: Row[] = []
for await (const page of paginateScan({ client: DynamoDBDocumentClient.from(db) }, { TableName: table })) rows.push(...((page.Items ?? []) as Row[]))
rows.sort((a, b) => b.count - a.count || b.lastDay.localeCompare(a.lastDay))

const via = (r: Row) => [...(r.via ?? [])].sort().join(' + ')
if (csv) {
  const cell = (v: string | number) => `"${safeCell(String(v)).replace(/"/g, '""')}"`
  console.log(['asked', 'times', 'via', 'first', 'last'].map(cell).join(','))
  for (const r of rows) console.log([r.text, r.count, via(r), r.firstDay, r.lastDay].map(cell).join(','))
} else {
  console.error(`${rows.length} names, ${rows.reduce((n, r) => n + r.count, 0)} requests (${table})`)
  // Control characters can't get past the check, but a terminal is no place to trust that.
  const plain = (s: string) => s.replace(/[\p{Cc}\p{Cf}]/gu, '')
  for (const r of rows) console.log(`${String(r.count).padStart(5)}  ${plain(r.text).padEnd(40)}  ${via(r).padEnd(15)}  ${r.firstDay} → ${r.lastDay}`)
}
