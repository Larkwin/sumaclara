// The sync API behind /api: the two calls the app makes (src/saves/sync.ts).
//
//   POST /api/saves        { deviceId, save }  → 201 · 400 invalid · 409 another device's save
//   GET  /api/saves/{id}                       → 200 { id, item, hash, path, lens, savedAt } · 404
//
// Saves hold no personal data: an anonymous device ID, which trace, and where
// in it. A save can only be overwritten by the device that made it.
//
// CORS is answered by the function (cors.ts).
import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb'
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { envOrigins, json, withCors } from './cors.ts'

export interface PublicSave {
  id: string
  item: string
  hash: string
  path: string[]
  lens: 'made' | 'journey' | 'took'
  savedAt: string
}

export interface StoredSave extends PublicSave {
  deviceId: string
  receivedAt: string
}

export interface Store {
  get(id: string): Promise<StoredSave | undefined>
  /** 'conflict' when the id belongs to another device. */
  put(save: StoredSave): Promise<'ok' | 'conflict'>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SLUG = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/
const HASH = /^[0-9a-f]{12}$/
const LENSES = new Set(['made', 'journey', 'took'])
const MAX_PATH = 32
const MAX_BODY = 4096

/** The save in a request body, or the reason it is refused. */
export function parseSave(raw: unknown): { deviceId: string; save: PublicSave } | { error: string } {
  if (!raw || typeof raw !== 'object') return { error: 'body must be a JSON object' }
  const { deviceId, save, ...rest } = raw as Record<string, unknown>
  if (Object.keys(rest).length) return { error: `unexpected field: ${Object.keys(rest)[0]}` }
  if (typeof deviceId !== 'string' || !UUID.test(deviceId)) return { error: 'deviceId must be a UUID' }
  if (!save || typeof save !== 'object') return { error: 'save must be an object' }
  const { id, item, hash, path, lens, savedAt, ...extra } = save as Record<string, unknown>
  if (Object.keys(extra).length) return { error: `unexpected field: save.${Object.keys(extra)[0]}` }
  if (typeof id !== 'string' || !UUID.test(id)) return { error: 'save.id must be a UUID' }
  if (typeof item !== 'string' || !SLUG.test(item)) return { error: 'save.item is not a valid id' }
  if (typeof hash !== 'string' || !HASH.test(hash)) return { error: 'save.hash must be 12 hex characters' }
  if (!Array.isArray(path) || path.length < 1 || path.length > MAX_PATH || !path.every((p) => typeof p === 'string' && SLUG.test(p))) {
    return { error: `save.path must be 1 to ${MAX_PATH} valid ids` }
  }
  if (typeof lens !== 'string' || !LENSES.has(lens)) return { error: 'save.lens must be made, journey or took' }
  if (typeof savedAt !== 'string' || savedAt.length > 40 || Number.isNaN(Date.parse(savedAt))) {
    return { error: 'save.savedAt must be an ISO date' }
  }
  return { deviceId, save: { id, item, hash, path: path as string[], lens: lens as PublicSave['lens'], savedAt } }
}

export function makeHandler(store: Store, now: () => Date = () => new Date(), origins: readonly string[] = []) {
  return withCors(origins, routes(store, now))
}

function routes(store: Store, now: () => Date) {
  return async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> => {
    try {
      if (event.routeKey === 'POST /api/saves') {
        const text = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString('utf8') : (event.body ?? '')
        if (text.length > MAX_BODY) return json(413, { error: 'body too large' })
        let raw: unknown
        try {
          raw = JSON.parse(text)
        } catch {
          return json(400, { error: 'body must be JSON' })
        }
        const parsed = parseSave(raw)
        if ('error' in parsed) return json(400, { error: parsed.error })
        const result = await store.put({ ...parsed.save, deviceId: parsed.deviceId, receivedAt: now().toISOString() })
        return result === 'ok' ? json(201, { ok: true }) : json(409, { error: 'this save belongs to another device' })
      }

      if (event.routeKey === 'GET /api/saves/{id}') {
        const id = event.pathParameters?.id ?? ''
        if (!UUID.test(id)) return json(404, { error: 'not found' })
        const found = await store.get(id)
        if (!found) return json(404, { error: 'not found' })
        const { item, hash, path, lens, savedAt } = found
        return json(200, { id, item, hash, path, lens, savedAt } satisfies PublicSave)
      }

      return json(404, { error: 'not found' })
    } catch (e) {
      console.error('sync failed', e)
      return json(500, { error: 'something went wrong' })
    }
  }
}

export function dynamoStore(tableName: string, client = DynamoDBDocumentClient.from(new DynamoDBClient({}))): Store {
  return {
    async get(id) {
      const res = await client.send(new GetCommand({ TableName: tableName, Key: { id } }))
      return res.Item as StoredSave | undefined
    },
    async put(save) {
      try {
        await client.send(
          new PutCommand({
            TableName: tableName,
            Item: save,
            ConditionExpression: 'attribute_not_exists(id) OR deviceId = :device',
            ExpressionAttributeValues: { ':device': save.deviceId },
          }),
        )
        return 'ok'
      } catch (e) {
        if (e instanceof ConditionalCheckFailedException) return 'conflict'
        throw e
      }
    },
  }
}

let live: ReturnType<typeof makeHandler> | undefined

export const handler = (event: APIGatewayProxyEventV2) => {
  live ??= makeHandler(dynamoStore(process.env.TABLE_NAME ?? ''), undefined, envOrigins())
  return live(event)
}
