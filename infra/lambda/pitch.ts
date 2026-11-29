// The pitch remote, behind /api/pitch: the presenter's phone sets which slide
// the big screen (/pitch#present) shows. One number, kept in one row. Anyone
// may read it; only the presenter's key may change it. Nothing about requests
// is logged, and never the key. Temporary: removed after the hackathon.
//
//   GET  /api/pitch                 → 200 { slide, at, age }  (age: ms since it was set, null if never)
//   POST /api/pitch { slide, key }  → 200 { slide, at, age: 0 } · 401 { refused: "key" } · 400 { refused: "slide" | "bad" }
import { createHash, timingSafeEqual } from 'node:crypto'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb'
import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager'
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { json } from './cors.ts'
import { checkSlide } from './pitch-core.ts'

const MAX_BODY = 512

export interface PitchState {
  slide: number
  /** When it was set, in ms since the epoch, by the server's clock. */
  at: number
}

export interface PitchStore {
  get(): Promise<PitchState | null>
  set(state: PitchState): Promise<void>
}

/** Whether the key given is the secret, compared in constant time. */
export function sameKey(given: unknown, secret: string): boolean {
  if (typeof given !== 'string' || !secret) return false
  const hash = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(hash(given), hash(secret))
}

export function makePitchHandler(store: PitchStore, key: () => Promise<string>, now: () => number = Date.now) {
  return async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> => {
    if (event.routeKey === 'GET /api/pitch') {
      const state = await store.get()
      return json(200, state ? { ...state, age: Math.max(0, now() - state.at) } : { slide: 0, at: 0, age: null })
    }
    if (event.routeKey !== 'POST /api/pitch') return json(404, { error: 'not found' })
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString('utf8') : (event.body ?? '')
    if (raw.length > MAX_BODY) return json(400, { refused: 'bad' })
    let body: { slide?: unknown; key?: unknown }
    try {
      body = JSON.parse(raw) ?? {}
    } catch {
      return json(400, { refused: 'bad' })
    }
    if (!sameKey(body.key, await key())) return json(401, { refused: 'key' })
    const slide = checkSlide(body.slide)
    if (slide === null) return json(400, { refused: 'slide' })
    const state = { slide, at: now() }
    await store.set(state)
    return json(200, { ...state, age: 0 })
  }
}

/** The one row: id "slide". */
export function dynamoPitch(tableName: string, client = DynamoDBDocumentClient.from(new DynamoDBClient({}))): PitchStore {
  return {
    async get() {
      const res = await client.send(new GetCommand({ TableName: tableName, Key: { id: 'slide' }, ConsistentRead: true }))
      return res.Item ? { slide: res.Item.slide as number, at: res.Item.at as number } : null
    },
    async set(state) {
      await client.send(new PutCommand({ TableName: tableName, Item: { id: 'slide', ...state } }))
    },
  }
}

/** The presenter's key from Secrets Manager, read once per cold start. */
export function secretKey(secretId: string, client = new SecretsManagerClient({})) {
  let value: Promise<string> | undefined
  return () => {
    value ??= client.send(new GetSecretValueCommand({ SecretId: secretId })).then((r) => (r.SecretString ?? '').trim())
    value.catch(() => (value = undefined))
    return value
  }
}

let live: ReturnType<typeof makePitchHandler> | undefined
export const handler = (event: APIGatewayProxyEventV2) => {
  live ??= makePitchHandler(dynamoPitch(process.env.TABLE_NAME ?? ''), secretKey(process.env.KEY_SECRET_ID ?? ''))
  return live(event)
}
