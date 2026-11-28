// Saved traces. A save is written to the device first, with a frozen copy of
// the bundle it was made from, so it opens offline and stays as it was seen.
// Then it is sent to the server; that step can fail, and Retry sends it again.
//
// Nothing is written to the device until the person saves something: the
// random device ID that groups their saves on the server is made at the first
// send, not when the app opens (the privacy page says so; so does EU law on
// storing things on someone's device).
import type { Bundle, Text } from '../bundle/types.ts'
import type { Lens } from '../trace/model.ts'
import type { Files } from './files.ts'
import type { SavePayload, SyncClient } from './sync.ts'

/** local: no server configured. pending: on the device, being sent. */
export type SyncState = 'local' | 'pending' | 'synced' | 'failed'

export interface Save extends SavePayload {
  title: Text
  sample: boolean
  sync: SyncState
  syncedAt?: string
  error?: string
}

const SAVES = 'trace/saves.json'
const DEVICE = 'trace/device.json'
const bundlePath = (hash: string) => `trace/bundles/${hash}.json`

export class Saves {
  private readonly files: Files
  private readonly sync: SyncClient
  private readonly now: () => Date
  private readonly makeId: () => string
  private items: Save[] = []
  private device = ''
  private listeners = new Set<() => void>()
  private sending = new Set<string>()
  private deviceReady: Promise<string> | null = null
  /** Changes on every update, for React's useSyncExternalStore. */
  version = 0

  constructor(files: Files, sync: SyncClient, opts: { now?: () => Date; makeId?: () => string } = {}) {
    this.files = files
    this.sync = sync
    this.now = opts.now ?? (() => new Date())
    this.makeId = opts.makeId ?? (() => crypto.randomUUID())
  }

  async init(): Promise<void> {
    const device = await this.files.read(DEVICE)
    if (device) this.device = (JSON.parse(device) as { id: string }).id
    const saved = await this.files.read(SAVES)
    this.items = saved ? (JSON.parse(saved) as Save[]) : []
    // A send interrupted by closing the app is a send that didn't happen.
    for (const s of this.items) if (s.sync === 'pending') s.sync = 'failed'
    this.changed()
  }

  /** Empty until the first save is sent to the server. */
  get deviceId(): string {
    return this.device
  }

  /** The device ID, made and stored the first time a save is sent. */
  private ensureDevice(): Promise<string> {
    if (this.device) return Promise.resolve(this.device)
    this.deviceReady ??= (async () => {
      const id = this.makeId()
      await this.files.write(DEVICE, JSON.stringify({ id }))
      this.device = id
      return id
    })().catch((e: unknown) => {
      this.deviceReady = null
      throw e
    })
    return this.deviceReady
  }

  get syncEnabled(): boolean {
    return this.sync.enabled
  }

  /** Newest first. */
  all(): Save[] {
    return [...this.items].sort((a, b) => b.savedAt.localeCompare(a.savedAt))
  }

  forItem(item: string): Save | undefined {
    return this.items.find((s) => s.item === item)
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  /** One save per item: saving again keeps its id and moves it to the new place. */
  async save(bundle: Bundle, path: string[], lens: Lens): Promise<Save> {
    const frozen = bundlePath(bundle.hash)
    if (!(await this.files.read(frozen))) await this.files.write(frozen, JSON.stringify(bundle))
    const existing = this.forItem(bundle.item)
    const save: Save = {
      id: existing?.id ?? this.makeId(),
      item: bundle.item,
      hash: bundle.hash,
      path,
      lens,
      savedAt: this.now().toISOString(),
      title: bundle.title,
      sample: bundle.sample,
      sync: this.sync.enabled ? 'pending' : 'local',
    }
    this.items = [save, ...this.items.filter((s) => s.item !== bundle.item)]
    await this.persist()
    if (this.sync.enabled) await this.send(save.id)
    return this.items.find((s) => s.id === save.id)!
  }

  /** Send a save that failed again. */
  async retry(id: string): Promise<Save | undefined> {
    await this.send(id)
    return this.items.find((s) => s.id === id)
  }

  /** Send every save that isn't on the server yet, for example when the phone comes back online. */
  async sendWaiting(): Promise<void> {
    if (!this.sync.enabled) return
    for (const s of this.items.filter((x) => x.sync === 'failed')) await this.send(s.id)
  }

  /** A save someone shared, fetched from the server for a share link. */
  fetchShared(id: string): Promise<SavePayload> {
    return this.sync.get(id)
  }

  /** The frozen bundle a save was made from. */
  async snapshot(save: SavePayload): Promise<Bundle | null> {
    const text = await this.files.read(bundlePath(save.hash))
    return text ? (JSON.parse(text) as Bundle) : null
  }

  async remove(id: string): Promise<void> {
    const gone = this.items.find((s) => s.id === id)
    this.items = this.items.filter((s) => s.id !== id)
    if (gone && !this.items.some((s) => s.hash === gone.hash)) await this.files.remove(bundlePath(gone.hash))
    await this.persist()
  }

  private async send(id: string): Promise<void> {
    if (this.sending.has(id)) return
    const save = this.items.find((s) => s.id === id)
    if (!save || !this.sync.enabled) return
    this.sending.add(id)
    this.update(id, { sync: 'pending', error: undefined })
    try {
      const { id: sid, item, hash, path, lens, savedAt } = save
      await this.sync.push(await this.ensureDevice(), { id: sid, item, hash, path, lens, savedAt })
      this.update(id, { sync: 'synced', syncedAt: this.now().toISOString() })
    } catch (e) {
      this.update(id, { sync: 'failed', error: e instanceof Error ? e.message : String(e) })
    } finally {
      this.sending.delete(id)
      await this.persist()
    }
  }

  private update(id: string, patch: Partial<Save>) {
    this.items = this.items.map((s) => (s.id === id ? { ...s, ...patch } : s))
    this.changed()
  }

  private async persist() {
    await this.files.write(SAVES, JSON.stringify(this.items))
    this.changed()
  }

  private changed() {
    this.version++
    for (const fn of this.listeners) fn()
  }
}
