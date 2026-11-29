// Asking for a trace we don't have, behind /api/requests: a signal of what
// people want traced. Only a product name that passes checkRequest is kept,
// and only as a count: one row per name, how many times it was asked, the
// first and last day, and whether it came from a search or a photo. Nothing
// about who asked, and the text is never logged. A name nobody has asked for
// in two years is deleted (DynamoDB's time to live, on `expires`).
//
//   POST /api/requests  { text, via: "search" | "photo" }
//     → 202 { kept: true } · 400 { refused: "empty" | "tooLong" | "notAName" | "bad" }
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb'
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { envOrigins, json, withCors } from './cors.ts'
import { checkRequest, requestKey } from './request-core.ts'

const MAX_BODY = 1024
/** How long a name is kept after it was last asked for: the privacy policy says two years. */
export const KEEP_DAYS = 730
const VIA = new Set(['search', 'photo'])

export interface RequestStore {
  count(key: string, text: string, via: 'search' | 'photo', day: string): Promise<void>
}

export function makeRequestsHandler(store: RequestStore, now: () => Date = () => new Date(), origins: readonly string[] = []) {
  return withCors(origins, async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> => {
    if (event.routeKey !== 'POST /api/requests') return json(404, { error: 'not found' })
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString('utf8') : (event.body ?? '')
    if (raw.length > MAX_BODY) return json(400, { refused: 'tooLong' })
    let body: { text?: unknown; via?: unknown }
    try {
      body = JSON.parse(raw)
    } catch {
      return json(400, { refused: 'bad' })
    }
    if (typeof body?.via !== 'string' || !VIA.has(body.via)) return json(400, { refused: 'bad' })
    const checked = checkRequest(body.text)
    if ('refused' in checked) {
      console.log(JSON.stringify({ refused: checked.refused }))
      return json(400, { refused: checked.refused })
    }
    await store.count(requestKey(checked.text), checked.text, body.via as 'search' | 'photo', now().toISOString().slice(0, 10))
    console.log(JSON.stringify({ kept: true, via: body.via }))
    return json(202, { kept: true })
  })
}

/** One row per product name; each request adds one to its count. */
export function dynamoRequests(tableName: string, client = DynamoDBDocumentClient.from(new DynamoDBClient({}))): RequestStore {
  return {
    async count(key, text, via, day) {
      await client.send(
        new UpdateCommand({
          TableName: tableName,
          Key: { name: key },
          UpdateExpression:
            'ADD #count :one, #via :via SET #text = if_not_exists(#text, :text), #first = if_not_exists(#first, :day), #last = :day, #expires = :expires',
          ExpressionAttributeNames: { '#count': 'count', '#via': 'via', '#text': 'text', '#first': 'firstDay', '#last': 'lastDay', '#expires': 'expires' },
          ExpressionAttributeValues: { ':one': 1, ':via': new Set([via]), ':text': text, ':day': day, ':expires': expiresAt(day) },
        }),
      )
    },
  }
}

/** When a row asked for on this day goes, in epoch seconds (what DynamoDB's TTL reads). */
export const expiresAt = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 1000) + KEEP_DAYS * 86_400

let live: ReturnType<typeof makeRequestsHandler> | undefined
export const handler = (event: APIGatewayProxyEventV2) => {
  live ??= makeRequestsHandler(dynamoRequests(process.env.TABLE_NAME ?? ''), undefined, envOrigins())
  return live(event)
}
