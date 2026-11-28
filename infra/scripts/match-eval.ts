// Compare vision models for photo matching: the same photos, the same product
// list and prompt (lambda/match-core.ts), each model in turn. Models on Bedrock
// run in the AWS account, so it checks the account first; models on the
// Anthropic API (provider 'anthropic') read ANTHROPIC_API_KEY.
//
//   node scripts/match-eval.ts <photo dir> [model names, comma-separated]
//   node scripts/match-eval.ts <photo dir> --rescore    (re-read saved replies; no calls)
//
// The products come from public/bundles/match.json (npm run data first). The
// photo dir holds the JPEGs named in match-cases.json. Results go to
// <photo dir>/results.json and a table on stdout.
import Anthropic from '@anthropic-ai/sdk'
import { BedrockRuntimeClient, ConverseCommand, type ConverseCommandInput } from '@aws-sdk/client-bedrock-runtime'
import type { DocumentType } from '@smithy/types'
import { GetCallerIdentityCommand, STSClient } from '@aws-sdk/client-sts'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { matchPrompt, parseMatch, SYSTEM_PROMPT, type Match, type MatchCatalogue, type MatchProduct } from '../lambda/match-core.ts'

const ACCOUNT = '040211217890'
const REGION = 'us-east-1'

interface Case {
  file: string
  /** One of the product classes, or "other". */
  expect: { class: string; product: string | null; label?: string }
  synthetic?: boolean
}
const { cases } = JSON.parse(readFileSync(new URL('./match-cases.json', import.meta.url), 'utf8')) as { cases: Case[] }
// What ships: the product list the data build writes for the match function (npm run data).
const catalogue = JSON.parse(readFileSync(new URL('../../public/bundles/match.json', import.meta.url), 'utf8')) as MatchCatalogue
const products: MatchProduct[] = catalogue.products
const extraClasses = catalogue.categories.map((c) => c.class)

interface Model {
  name: string
  id: string
  /** USD per million tokens, input and output (standard tier, US routing). */
  price: [number, number]
  system?: string
  extra?: DocumentType
  /** Bedrock unless set. On the Anthropic API, `params` go into messages.create as they are. */
  provider?: 'anthropic'
  params?: Partial<Anthropic.MessageCreateParamsNonStreaming>
}
const MODELS: Model[] = [
  { name: 'Nemotron Nano 12B VL', id: 'nvidia.nemotron-nano-12b-v2', price: [0.2, 0.6], system: '/no_think' },
  { name: 'Ministral 3 14B', id: 'mistral.ministral-3-14b-instruct', price: [0.2, 0.2] },
  { name: 'Gemma 3 12B', id: 'google.gemma-3-12b-it', price: [0.09, 0.29] },
  { name: 'Nova 2 Lite', id: 'us.amazon.nova-2-lite-v1:0', price: [0.33, 2.75] },
  { name: 'GPT-6 Luna', id: 'us.openai.gpt-6-luna', price: [0.11, 0.55], extra: { reasoning_effort: 'none' } },
  { name: 'Claude Haiku 4.5', id: 'us.anthropic.claude-haiku-4-5-20251001-v1:0', price: [1.1, 5.5] },
  { name: 'Claude Sonnet 4.6', id: 'us.anthropic.claude-sonnet-4-6', price: [3.3, 16.5] },
  { name: 'Claude Haiku 5.5', id: 'us.anthropic.claude-haiku-5-5', price: [0.11, 0.55] },
  { name: 'Claude Sonnet 5.5', id: 'us.anthropic.claude-sonnet-5-5', price: [2.2, 11] },
  // The same models on the Anthropic API, while Bedrock access is pending. Haiku 5.5
  // thinks by default; one run with thinking off, one adaptive at low effort.
  { name: 'Haiku 5.5 API, no thinking', id: 'claude-haiku-5-5', price: [0.1, 0.5], provider: 'anthropic', params: { thinking: { type: 'disabled' } } },
  { name: 'Haiku 5.5 API, low effort', id: 'claude-haiku-5-5', price: [0.1, 0.5], provider: 'anthropic', params: { output_config: { effort: 'low' } } },
  { name: 'Haiku 4.5 API', id: 'claude-haiku-4-5', price: [1, 5], provider: 'anthropic' },
]

const dir = process.argv[2]
if (!dir) throw new Error('usage: node scripts/match-eval.ts <photo dir>')
const rescore = process.argv[3] === '--rescore'
const only = rescore ? undefined : process.argv[3]?.split(',')

// By default, the Bedrock models only; name Anthropic API models to include them.
const chosen = only
  ? MODELS.filter((m) => only.some((o) => m.id.includes(o) || m.name.includes(o)))
  : MODELS.filter((m) => !m.provider)

if (!rescore && chosen.some((m) => !m.provider)) {
  const who = await new STSClient({ region: REGION }).send(new GetCallerIdentityCommand({}))
  if (who.Account !== ACCOUNT) throw new Error(`these credentials are for account ${who.Account}, not ${ACCOUNT}; stopping`)
  console.error(`account ${who.Account}, ${REGION}`)
}

const client = new BedrockRuntimeClient({ region: REGION })
const prompt = matchPrompt(products, extraClasses)

interface Row {
  model: string
  file: string
  ms?: number
  match?: Match | null
  reply?: string
  tokens?: [number, number]
  error?: string
  adjusted?: string
}

function input(model: Model, image: Uint8Array, plain: boolean): ConverseCommandInput {
  const system = [SYSTEM_PROMPT, model.system].filter(Boolean).join('\n')
  return {
    modelId: model.id,
    // Some models take no system prompt; then it leads the user's text instead.
    system: plain ? undefined : [{ text: system }],
    messages: [{ role: 'user', content: [{ image: { format: 'jpeg', source: { bytes: image } } }, { text: plain ? `${system}\n\n${prompt}` : prompt }] }],
    inferenceConfig: { maxTokens: 400, temperature: 0 },
    additionalModelRequestFields: plain ? undefined : model.extra,
  }
}

let anthropic: Anthropic | undefined

async function callAnthropic(model: Model, c: Case): Promise<Row> {
  anthropic ??= new Anthropic()
  const data = readFileSync(join(dir, c.file)).toString('base64')
  const t0 = performance.now()
  try {
    const res = await anthropic.messages.create({
      model: model.id,
      // Room for thinking, which counts toward max_tokens.
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } },
            { type: 'text', text: prompt },
          ],
        },
      ],
      ...model.params,
    })
    const ms = Math.round(performance.now() - t0)
    if (res.stop_reason === 'refusal') return { model: model.name, file: c.file, ms, error: `refusal: ${res.stop_details?.category ?? 'no category'}` }
    const reply = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
    return { model: model.name, file: c.file, ms, reply, match: parseMatch(reply, products), tokens: [res.usage.input_tokens, res.usage.output_tokens] }
  } catch (e) {
    const err = e as Error
    const status = e instanceof Anthropic.APIError ? `${e.status ?? ''} ` : ''
    return { model: model.name, file: c.file, error: `${status}${err.name}: ${err.message.slice(0, 160)}` }
  }
}

async function call(model: Model, c: Case): Promise<Row> {
  if (model.provider === 'anthropic') return callAnthropic(model, c)
  const image = readFileSync(join(dir, c.file))
  for (const plain of [false, true]) {
    const t0 = performance.now()
    try {
      const res = await client.send(new ConverseCommand(input(model, image, plain)))
      const ms = Math.round(performance.now() - t0)
      const reply = (res.output?.message?.content ?? []).map((b) => b.text ?? '').join('')
      return {
        model: model.name,
        file: c.file,
        ms,
        reply,
        match: parseMatch(reply, products),
        tokens: [res.usage?.inputTokens ?? 0, res.usage?.outputTokens ?? 0],
        adjusted: plain ? 'system prompt and extra fields dropped' : undefined,
      }
    } catch (e) {
      const err = e as Error
      // Retry once in the plain form if the model refused the request's shape.
      if (!plain && err.name === 'ValidationException') continue
      return { model: model.name, file: c.file, error: `${err.name}: ${err.message.slice(0, 160)}` }
    }
  }
  throw new Error('unreachable')
}

const KEYWORDS: Record<string, string[]> = {
  'AA battery': ['battery', 'batteries', 'pila', 'batería'],
  'beer bottle': ['beer'],
  pineapple: ['pineapple', 'piña', 'ananas'],
  'cup of coffee': ['cup of coffee', 'coffee cup', 'espresso', 'cup'],
}
function typeRight(c: Case, m: Match): boolean {
  const t = m.objectType.toLowerCase()
  if (c.expect.class === 'other') return !Object.keys(KEYWORDS).some((k) => t === k.toLowerCase())
  return KEYWORDS[c.expect.class].some((k) => t.includes(k))
}

async function runModel(model: Model): Promise<Row[]> {
  const rows: Row[] = []
  for (const c of cases) {
    const row = await call(model, c)
    rows.push(row)
    // A model the account can't call yet: say so once, don't hammer it.
    if (row.error && rows.filter((r) => r.error).length >= 2 && rows.every((r) => r.error)) break
  }
  return rows
}

let all: Row[]
if (rescore) {
  all = (JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8')) as Row[]).map((r) =>
    r.reply === undefined ? r : { ...r, match: parseMatch(r.reply, products) },
  )
} else {
  all = (await Promise.all(chosen.map(runModel))).flat()
}
writeFileSync(join(dir, 'results.json'), JSON.stringify(all, null, 1))

const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))]
console.log('| Model | Right product | Right object | Labels read | Median s | Slowest s | ~$ per call | Notes |')
console.log('|---|---|---|---|---|---|---|---|')
for (const model of chosen) {
  const rows = all.filter((r) => r.model === model.name)
  const ok = rows.filter((r) => r.match)
  if (!ok.length) {
    console.log(`| ${model.name} | – | – | – | – | – | – | ${rows[0]?.error ?? 'no answers'} |`)
    continue
  }
  const caseOf = (r: Row) => cases.find((c) => c.file === r.file)!
  const product = ok.filter((r) => r.match!.productId === caseOf(r).expect.product).length
  const object = ok.filter((r) => typeRight(caseOf(r), r.match!)).length
  const withLabel = ok.filter((r) => caseOf(r).expect.label)
  const labels = withLabel.filter((r) => new RegExp(caseOf(r).expect.label!, 'i').test(r.match!.labelText ?? '')).length
  const ms = ok.map((r) => r.ms!)
  const cost = ok.reduce((s, r) => s + (r.tokens![0] * model.price[0] + r.tokens![1] * model.price[1]) / 1e6, 0) / ok.length
  const notes = [
    rows.length - ok.length ? `${rows.length - ok.length} unparsed or failed` : '',
    rows.some((r) => r.adjusted) ? 'sent without system prompt' : '',
  ].filter(Boolean).join('; ')
  console.log(
    `| ${model.name} | ${product}/${cases.length} | ${object}/${cases.length} | ${labels}/${cases.filter((c) => c.expect.label).length} | ${(pct(ms, 0.5) / 1000).toFixed(1)} | ${(Math.max(...ms) / 1000).toFixed(1)} | ${cost.toFixed(5)} | ${notes} |`,
  )
}
