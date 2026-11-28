// Sending saves to the server under an anonymous device ID, and fetching one
// back for a share link. The contract is two calls:
//
//   POST {base}/saves        { deviceId, save }  → 2xx
//   GET  {base}/saves/{id}                       → 200 { id, item, hash, path, lens, savedAt }
//
// tools/sync-dev-server.ts implements it for local runs and tests.
import type { Lens } from '../trace/model.ts'

export interface SavePayload {
  id: string
  item: string
  /** The bundle's hash: the save is frozen to this version. */
  hash: string
  path: string[]
  lens: Lens
  savedAt: string
}

export interface SyncClient {
  readonly enabled: boolean
  push(deviceId: string, save: SavePayload): Promise<void>
  get(id: string): Promise<SavePayload>
}

const TIMEOUT_MS = 8000

export function httpSync(base: string, fetchImpl: typeof fetch = (...a) => fetch(...a)): SyncClient {
  const root = base.replace(/\/+$/, '')
  return {
    enabled: true,
    async push(deviceId, save) {
      const res = await fetchImpl(`${root}/saves`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deviceId, save }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (!res.ok) throw new Error(`server answered ${res.status}`)
    },
    async get(id) {
      const res = await fetchImpl(`${root}/saves/${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(TIMEOUT_MS) })
      if (!res.ok) throw new Error(`server answered ${res.status}`)
      return (await res.json()) as SavePayload
    },
  }
}

/** No server configured: saves stay on the device and nothing is sent. */
export const noSync: SyncClient = {
  enabled: false,
  push: async () => {},
  get: async () => {
    throw new Error('no sync server is configured')
  },
}
