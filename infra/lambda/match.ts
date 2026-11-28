// Photo matching behind /api/match. The app sends one photo; everything else
// in the prompt comes from here, from the catalogue the data build writes to
// the site bucket (bundles/match.json), so the endpoint can't be used to ask
// a model anything else, and the brand check runs on trusted data.
//
//   POST /api/match  { image: <base64 JPEG> }
//     → 200 { objectType, productId, categoryId, confidence, labelText, model }
//     · 400 not a JPEG, or too big · 502 no model answered
//
// Models are tried in order: Claude on the Anthropic API (its key in Secrets
// Manager, read again after a 401, so a new key needs no redeploy), then Claude
// on Bedrock if that fails for any reason but a bad request. Both model ids come
// from the environment, so moving to Bedrock alone is a configuration change.
// The image is never stored or logged.
import Anthropic from '@anthropic-ai/sdk'
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime'
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager'
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { envOrigins, json, withCors } from './cors.ts'
import { categoryFor, matchPrompt, parseMatch, SYSTEM_PROMPT, type MatchCatalogue } from './match-core.ts'

/** A phone photo downscaled to 1024 px is well under this. */
export const MAX_IMAGE_BYTES = 1_500_000
const MAX_TOKENS = 400

/** A model that can be asked. `fallback` on an error says whether the next one may be tried. */
export interface Provider {
  name: string
  ask(image: Uint8Array, system: string, prompt: string): Promise<string>
}

export class ProviderError extends Error {
  readonly fallback: boolean
  constructor(message: string, fallback: boolean) {
    super(message)
    this.fallback = fallback
  }
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
}

function readImage(event: APIGatewayProxyEventV2): Uint8Array | string {
  const text = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString('utf8') : (event.body ?? '')
  // Base64 is a third larger than the bytes it carries.
  if (text.length > (MAX_IMAGE_BYTES * 4) / 3 + 1024) return 'image too big'
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return 'body is not JSON'
  }
  const b64 = (body as { image?: unknown })?.image
  if (typeof b64 !== 'string') return 'image missing'
  const bytes = new Uint8Array(Buffer.from(b64, 'base64'))
  if (bytes.length > MAX_IMAGE_BYTES) return 'image too big'
  if (!isJpeg(bytes)) return 'image is not a JPEG'
  return bytes
}

export function makeMatchHandler(deps: {
  catalogue: () => Promise<MatchCatalogue>
  providers: Provider[]
  origins?: readonly string[]
  log?: (entry: Record<string, unknown>) => void
}) {
  const log = deps.log ?? ((entry) => console.log(JSON.stringify(entry)))
  return withCors(deps.origins ?? [], async (event): Promise<APIGatewayProxyStructuredResultV2> => {
    if (event.routeKey !== 'POST /api/match') return json(404, { error: 'not found' })
    const image = readImage(event)
    if (typeof image === 'string') return json(400, { error: image })

    const catalogue = await deps.catalogue()
    const prompt = matchPrompt(catalogue.products, catalogue.categories.map((c) => c.class))
    const failures: string[] = []
    for (const provider of deps.providers) {
      const t0 = Date.now()
      try {
        const reply = await provider.ask(image, SYSTEM_PROMPT, prompt)
        const match = parseMatch(reply, catalogue.products)
        if (!match) throw new ProviderError('reply held no JSON answer', true)
        const result = { ...match, categoryId: categoryFor(match.objectType, catalogue.categories), model: provider.name }
        log({ model: provider.name, ms: Date.now() - t0, productId: result.productId, categoryId: result.categoryId, failures })
        return json(200, result)
      } catch (e) {
        const err = e instanceof ProviderError ? e : new ProviderError(String((e as Error)?.message ?? e), true)
        failures.push(`${provider.name}: ${err.message.slice(0, 120)}`)
        if (!err.fallback) break
      }
    }
    log({ failures })
    return json(502, { error: 'no model could match the photo' })
  })
}

/** Something read now and then: kept for a few minutes, read again on demand. */
export function cached<T>(load: () => Promise<T>, ms = 5 * 60_000): { get: () => Promise<T>; drop: () => void } {
  let value: { at: number; v: Promise<T> } | undefined
  return {
    get() {
      if (!value || Date.now() - value.at > ms) {
        const v = load()
        v.catch(() => (value = undefined))
        value = { at: Date.now(), v }
      }
      return value.v
    },
    drop() {
      value = undefined
    },
  }
}

/** Claude on the Anthropic API. A missing key, or anything not shaped like one, means skip to the next. */
export function anthropicProvider(
  model: string,
  key: { get: () => Promise<string | null>; drop: () => void },
  // Well inside API Gateway's 30 s, with room for the Bedrock fallback after it.
  clientFor: (apiKey: string) => Pick<Anthropic, 'messages'> = (apiKey) => new Anthropic({ apiKey, timeout: 8000, maxRetries: 1 }),
): Provider {
  const ask = async (apiKey: string, image: Uint8Array, system: string, prompt: string) => {
    const client = clientFor(apiKey)
    const res = await client.messages.create({
      model,
      max_tokens: MAX_TOKENS,
      thinking: { type: 'disabled' },
      system,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: Buffer.from(image).toString('base64') } },
            { type: 'text', text: prompt },
          ],
        },
      ],
    })
    if (res.stop_reason === 'refusal') throw new ProviderError(`refused: ${res.stop_details?.category ?? 'no category'}`, true)
    return res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
  }
  return {
    name: model,
    async ask(image, system, prompt) {
      for (const attempt of [1, 2]) {
        const apiKey = await key.get()
        if (!apiKey) throw new ProviderError('no Anthropic key stored', true)
        try {
          return await ask(apiKey, image, system, prompt)
        } catch (e) {
          if (e instanceof ProviderError) throw e
          if (e instanceof Anthropic.AuthenticationError && attempt === 1) {
            // The key may have just been replaced: read it again once.
            key.drop()
            continue
          }
          // Our own bad request should surface, not hide behind the fallback.
          if (e instanceof Anthropic.BadRequestError) throw new ProviderError(`bad request: ${e.message.slice(0, 120)}`, false)
          throw new ProviderError(e instanceof Anthropic.APIError ? `${e.status ?? ''} ${e.name}` : String((e as Error)?.name ?? e), true)
        }
      }
      throw new ProviderError('Anthropic key refused', true)
    },
  }
}

/** Claude on Bedrock, through a cross-region inference profile. */
export function bedrockProvider(model: string, client = new BedrockRuntimeClient({ maxAttempts: 2 })): Provider {
  // Claude 5 models think by default; switch it off for a quick answer.
  const extra = /claude-[a-z]+-[5-9]/.test(model) ? { thinking: { type: 'disabled' } } : undefined
  return {
    name: model,
    async ask(image, system, prompt) {
      try {
        const res = await client.send(
          new ConverseCommand({
            modelId: model,
            system: [{ text: system }],
            messages: [{ role: 'user', content: [{ image: { format: 'jpeg', source: { bytes: image } } }, { text: prompt }] }],
            inferenceConfig: { maxTokens: MAX_TOKENS },
            additionalModelRequestFields: extra,
          }),
          { abortSignal: AbortSignal.timeout(12_000) },
        )
        return (res.output?.message?.content ?? []).map((b) => b.text ?? '').join('')
      } catch (e) {
        const name = (e as Error)?.name ?? 'Error'
        throw new ProviderError(`${name}: ${String((e as Error)?.message ?? '').slice(0, 120)}`, name !== 'ValidationException')
      }
    },
  }
}

/** The Anthropic key from Secrets Manager: null until a real key is stored there. */
export function secretKey(secretId: string, client = new SecretsManagerClient({})) {
  return cached(async () => {
    const res = await client.send(new GetSecretValueCommand({ SecretId: secretId }))
    const value = (res.SecretString ?? '').trim()
    return value.startsWith('sk-ant-') ? value : null
  })
}

export function siteCatalogue(bucket: string, client = new S3Client({})) {
  return cached(async () => {
    const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: 'bundles/match.json' }))
    return JSON.parse(await res.Body!.transformToString()) as MatchCatalogue
  })
}

let live: ReturnType<typeof makeMatchHandler> | undefined
export const handler = (event: APIGatewayProxyEventV2) => {
  if (!live) {
    const env = process.env
    const providers: Provider[] = []
    if (env.ANTHROPIC_MODEL && env.KEY_SECRET_ID) providers.push(anthropicProvider(env.ANTHROPIC_MODEL, secretKey(env.KEY_SECRET_ID)))
    if (env.BEDROCK_MODEL) providers.push(bedrockProvider(env.BEDROCK_MODEL))
    const catalogue = siteCatalogue(env.SITE_BUCKET ?? '')
    live = makeMatchHandler({ catalogue: catalogue.get, providers, origins: envOrigins() })
  }
  return live(event)
}
