import { afterEach, describe, expect, it, vi } from 'vitest'
import { follow, getState, joinTalk, latestSender, notesHtml, parseRemote, postSlide, Refused, type PitchState, type SendStatus } from './pitch-remote.ts'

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

describe('a stalled connection (venue Wi-Fi)', () => {
  afterEach(() => vi.unstubAllGlobals())
  // A fetch that never answers, until its signal gives up.
  const hang = () =>
    vi.stubGlobal('fetch', (_url: string, init?: RequestInit) => new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('timed out')))))

  it('gives up reading the slide instead of waiting on it', async () => {
    hang()
    await expect(getState('/api', 20)).rejects.toThrow()
  })

  it('gives up sending, so the phone can say Retrying', async () => {
    hang()
    const sent = postSlide('/api', 'k', 3, 20)
    await expect(sent).rejects.toThrow()
    await expect(sent).rejects.not.toBeInstanceOf(Refused)
  })
})

describe('the phone joining the talk', () => {
  const noWait = () => Promise.resolve()
  const recent = (slide: number): PitchState => ({ slide, at: 1000, age: 60_000 })

  it('keeps asking until the server answers, then picks up the slide in progress', async () => {
    const adopt = vi.fn()
    const start = vi.fn()
    const offline = vi.fn()
    let calls = 0
    const get = async () => {
      if (++calls < 3) throw new Error('offline')
      return recent(7)
    }
    await joinTalk(get, { moved: () => false, adopt, start, offline, stopped: () => false }, noWait)
    expect(calls).toBe(3)
    expect(offline).toHaveBeenCalledTimes(2)
    expect(adopt).toHaveBeenCalledWith(7)
    expect(start).not.toHaveBeenCalled()
  })

  it('leaves the phone where the presenter moved it while it waited', async () => {
    const adopt = vi.fn()
    const start = vi.fn()
    await joinTalk(async () => recent(7), { moved: () => true, adopt, start, offline: () => {}, stopped: () => false }, noWait)
    expect(adopt).not.toHaveBeenCalled()
    expect(start).not.toHaveBeenCalled()
  })

  it('starts at the first slide when no talk is in progress', async () => {
    const start = vi.fn()
    await joinTalk(async () => ({ slide: 9, at: 1000, age: 60 * 60_000 }), { moved: () => false, adopt: vi.fn(), start, offline: () => {}, stopped: () => false }, noWait)
    expect(start).toHaveBeenCalledOnce()
  })

  it('stops asking once the view has gone', async () => {
    let calls = 0
    let gone = false
    const get = async (): Promise<PitchState> => {
      calls++
      gone = true
      throw new Error('offline')
    }
    await joinTalk(get, { moved: () => false, adopt: vi.fn(), start: vi.fn(), offline: () => {}, stopped: () => gone }, noWait)
    expect(calls).toBe(1)
  })
})
