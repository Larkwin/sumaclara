import { describe, expect, it } from 'vitest'
import type { Bundle } from '../bundle/types.ts'
import { memoryFiles } from './files.ts'
import { Saves } from './saves.ts'
import { noSync, type SavePayload, type SyncClient } from './sync.ts'

function bundle(hash = 'aaa111', item = 'bateria-marca-aa'): Bundle {
  return { v: 1, item, hash, title: { es: 'Una batería BRAND1' }, sample: true, root: 'bateria' } as unknown as Bundle
}

/** A server that can be switched off, recording what it received. */
function fakeServer() {
  const received: { deviceId: string; save: SavePayload }[] = []
  const state = { down: false }
  const client: SyncClient = {
    enabled: true,
    async push(deviceId, save) {
      if (state.down) throw new Error('no connection')
      received.push({ deviceId, save })
    },
    async get(id) {
      const hit = received.find((r) => r.save.id === id)
      if (!hit) throw new Error('not found')
      return hit.save
    },
  }
  return { client, received, state }
}

let n = 0
const ids = () => `id-${++n}`
const clock = () => new Date('2026-11-29T15:00:00Z')

describe('saving a trace', () => {
  it('keeps it on the device and sends it to the server', async () => {
    const files = memoryFiles()
    const server = fakeServer()
    const saves = new Saves(files, server.client, { now: clock, makeId: ids })
    await saves.init()

    const s = await saves.save(bundle(), ['bateria', 'metales-catodo'], 'journey')

    expect(s.sync).toBe('synced')
    expect(server.received).toHaveLength(1)
    expect(server.received[0].deviceId).toBe(saves.deviceId)
    expect(server.received[0].save).toMatchObject({ item: 'bateria-marca-aa', hash: 'aaa111', path: ['bateria', 'metales-catodo'], lens: 'journey' })
    expect(files.data.has('trace/bundles/aaa111.json')).toBe(true)
  })

  it('keeps one save per item, with the same id, at the latest place', async () => {
    const saves = new Saves(memoryFiles(), noSync, { now: clock, makeId: ids })
    await saves.init()
    const first = await saves.save(bundle(), ['bateria'], 'made')
    const second = await saves.save(bundle(), ['bateria', 'metales-catodo'], 'made')
    expect(saves.all()).toHaveLength(1)
    expect(second.id).toBe(first.id)
    expect(second.path).toEqual(['bateria', 'metales-catodo'])
  })

  it('stays on the device when no server is configured', async () => {
    const saves = new Saves(memoryFiles(), noSync, { now: clock, makeId: ids })
    await saves.init()
    expect((await saves.save(bundle(), ['bateria'], 'made')).sync).toBe('local')
  })
})

describe('what is stored on the device', () => {
  it('stores nothing until something is saved', async () => {
    const files = memoryFiles()
    const saves = new Saves(files, fakeServer().client, { now: clock, makeId: ids })
    await saves.init()
    expect([...files.data.keys()]).toEqual([])
    expect(saves.deviceId).toBe('')
  })

  it('makes the device ID at the first send, keeps it, and reuses it', async () => {
    const files = memoryFiles()
    const server = fakeServer()
    const saves = new Saves(files, server.client, { now: clock, makeId: ids })
    await saves.init()
    await saves.save(bundle('aaa111', 'one'), ['one'], 'made')
    await saves.save(bundle('bbb222', 'two'), ['two'], 'made')
    const id = saves.deviceId
    expect(id).not.toBe('')
    expect(server.received.map((r) => r.deviceId)).toEqual([id, id])
    expect(JSON.parse(files.data.get('trace/device.json')!)).toEqual({ id })
  })

  it('makes no device ID when saves stay on the device', async () => {
    const files = memoryFiles()
    const saves = new Saves(files, noSync, { now: clock, makeId: ids })
    await saves.init()
    await saves.save(bundle(), ['bateria'], 'made')
    expect(files.data.has('trace/device.json')).toBe(false)
  })
})

describe('when sending fails', () => {
  it('marks the save failed with the reason, and Retry sends it', async () => {
    const server = fakeServer()
    const saves = new Saves(memoryFiles(), server.client, { now: clock, makeId: ids })
    await saves.init()
    server.state.down = true

    const s = await saves.save(bundle(), ['bateria'], 'made')
    expect(s.sync).toBe('failed')
    expect(s.error).toBe('no connection')
    expect(saves.all()[0].sync).toBe('failed')

    server.state.down = false
    const again = await saves.retry(s.id)
    expect(again?.sync).toBe('synced')
    expect(again?.error).toBeUndefined()
    expect(server.received).toHaveLength(1)
  })

  it('sends everything still waiting when the phone is back online', async () => {
    const server = fakeServer()
    const saves = new Saves(memoryFiles(), server.client, { now: clock, makeId: ids })
    await saves.init()
    server.state.down = true
    await saves.save(bundle('h1', 'a'), ['a'], 'made')
    await saves.save(bundle('h2', 'b'), ['b'], 'made')
    server.state.down = false
    await saves.sendWaiting()
    expect(saves.all().map((s) => s.sync)).toEqual(['synced', 'synced'])
  })

  it('treats a send cut off by closing the app as failed', async () => {
    const files = memoryFiles()
    const server = fakeServer()
    const first = new Saves(files, server.client, { now: clock, makeId: ids })
    await first.init()
    await first.save(bundle(), ['bateria'], 'made')
    // Simulate a crash mid-send.
    const stored = JSON.parse(files.data.get('trace/saves.json')!)
    stored[0].sync = 'pending'
    files.data.set('trace/saves.json', JSON.stringify(stored))

    const reopened = new Saves(files, server.client, { now: clock, makeId: ids })
    await reopened.init()
    expect(reopened.all()[0].sync).toBe('failed')
  })
})

describe('offline', () => {
  it('reopens a save from its frozen copy with nothing but the device', async () => {
    const files = memoryFiles()
    const saves = new Saves(files, noSync, { now: clock, makeId: ids })
    await saves.init()
    const s = await saves.save(bundle('frozen1'), ['bateria'], 'made')

    // A fresh start: same files, no network, no catalogue.
    const later = new Saves(files, noSync, { now: clock, makeId: ids })
    await later.init()
    const copy = await later.snapshot(later.all()[0])
    expect(copy?.hash).toBe('frozen1')
    expect(later.deviceId).toBe(saves.deviceId)
    expect(later.all()[0].id).toBe(s.id)
  })

  it('removes the frozen copy with the last save that used it', async () => {
    const files = memoryFiles()
    const saves = new Saves(files, noSync, { now: clock, makeId: ids })
    await saves.init()
    const s = await saves.save(bundle('gone1'), ['bateria'], 'made')
    await saves.remove(s.id)
    expect(files.data.has('trace/bundles/gone1.json')).toBe(false)
    expect(saves.all()).toEqual([])
  })
})
