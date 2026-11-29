import { describe, expect, it } from 'vitest'
import { follow, latestSender, notesHtml, parseRemote, Refused, type SendStatus } from './pitch-remote.ts'

describe('the presenter link', () => {
  it('carries the key and the notes after the #', () => {
    expect(parseRemote('#remote=K3y&n=abc-_')).toEqual({ key: 'K3y', notes: 'abc-_' })
    expect(parseRemote('#remote=K3y')).toEqual({ key: 'K3y', notes: '' })
  })

  it('is not any other address', () => {
    for (const hash of ['', '#present', '#remote=', '#remote', '#notes=K3y']) expect(parseRemote(hash)).toBeNull()
  })
})

describe('notes on the phone', () => {
  it('show **bold** as bold and everything else as text, so a link cannot inject markup', () => {
    expect(notesHtml('<img src=x onerror=alert(1)> **115 billion** & "more"')).toBe(
      '&lt;img src=x onerror=alert(1)&gt; <b>115 billion</b> &amp; &quot;more&quot;',
    )
  })
})

describe('the big screen following the phone', () => {
  const MIN = 60_000
  it('returns to the current slide on first contact if it was set in the last 15 minutes', () => {
    expect(follow(null, { slide: 5, at: 1000, age: 3 * MIN })).toEqual({ show: 5, lastAt: 1000 })
  })

  it('ignores an old slide, or none, on first contact', () => {
    expect(follow(null, { slide: 5, at: 1000, age: 16 * MIN })).toEqual({ show: null, lastAt: 1000 })
    expect(follow(null, { slide: 0, at: 0, age: null })).toEqual({ show: null, lastAt: 0 })
  })

  it('moves only when the phone has set a slide since the last look', () => {
    expect(follow(1000, { slide: 5, at: 1000, age: 20 * MIN })).toEqual({ show: null, lastAt: 1000 })
    expect(follow(1000, { slide: 6, at: 2000, age: 0 })).toEqual({ show: 6, lastAt: 2000 })
  })
})

describe('sending from the phone', () => {
  const noWait = () => Promise.resolve()

  it('sends one tap at a time and only the latest, retrying until it gets through', async () => {
    const sent: number[] = []
    const statuses: SendStatus[] = []
    let fail = true
    let release!: () => void
    const firstTry = new Promise<void>((r) => (release = r))
    const send = async (i: number) => {
      sent.push(i)
      if (sent.length === 1) await firstTry
      if (fail) {
        fail = false
        throw new Error('offline')
      }
    }
    const tap = latestSender(send, (s) => statuses.push(s), noWait)
    tap(1)
    tap(2)
    tap(3)
    release()
    await expect.poll(() => statuses.at(-1)).toBe('sent')
    expect(sent).toEqual([1, 3])
    expect(statuses).toEqual(['sending', 'retrying', 'sending', 'sent'])
  })

  it('stops retrying when the server refuses, and tries again on the next tap', async () => {
    const sent: number[] = []
    const statuses: SendStatus[] = []
    const tap = latestSender(
      async (i) => {
        sent.push(i)
        throw new Refused()
      },
      (s) => statuses.push(s),
      noWait,
    )
    tap(1)
    await expect.poll(() => statuses.at(-1)).toBe('refused')
    tap(2)
    await expect.poll(() => sent.length).toBe(2)
    expect(sent).toEqual([1, 2])
  })
})
