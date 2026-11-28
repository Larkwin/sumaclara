// CORS for the API, answered by the functions themselves: API Gateway's CORS
// settings refuse the native apps' origin (capacitor://localhost). The web
// build calls /api on its own origin and needs none.
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'

const PREFLIGHT = {
  'access-control-allow-methods': 'GET, POST',
  'access-control-allow-headers': 'content-type',
  'access-control-max-age': '3600',
}

/** The CORS headers for a request from this origin: none unless it is allowed. */
export function corsFor(origin: string | undefined, origins: readonly string[]): Record<string, string> {
  return origin && origins.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'origin' } : {}
}

type Handler = (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyStructuredResultV2>

/** Answers OPTIONS, and adds CORS headers to every other answer. */
export function withCors(origins: readonly string[], route: Handler): Handler {
  return async (event) => {
    const cors = corsFor(event.headers?.origin, origins)
    if (event.routeKey?.startsWith('OPTIONS ')) {
      return { statusCode: 204, headers: Object.keys(cors).length ? { ...cors, ...PREFLIGHT } : {} }
    }
    const res = await route(event)
    return { ...res, headers: { ...res.headers, ...cors } }
  }
}

export function json(statusCode: number, body: unknown): APIGatewayProxyStructuredResultV2 {
  return {
    statusCode,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(body),
  }
}

/** Origins allowed to call the API directly, from ALLOWED_ORIGINS. */
export const envOrigins = () => (process.env.ALLOWED_ORIGINS ?? '').split(',').filter(Boolean)
