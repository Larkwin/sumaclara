// The pitch remote, in the deck (site/pitch.html): the big screen (#present)
// follows the slide the presenter's phone sets through /api/pitch, and the
// phone (#remote=<key>&n=<notes>) shows the notes and sends each move. The
// audience view never runs any of this. Temporary: removed after the hackathon.
//
// The notes come only from the phone's own link, after the #, which browsers
// never send to a server; the big screen never has them.
import { checkSlide, decodeNotes } from '../infra/lambda/pitch-core.ts'

/** What the deck's inline script hands this module (window.pitchDeck). */
export interface Deck {
  slides: { t: string; sec: number }[]
  slideHtml(i: number): string
  current(): number
  /** Clamps; fires `deck:show` with `{ i, from }` on the document. */
  show(i: number, from?: 'server'): void
  view(): 'present' | 'follow' | 'remote'
}

export interface DeckShow {
  i: number
  from?: 'server'
}

declare global {
  interface Window {
    pitchDeck?: Deck
  }
}

export interface PitchState {
  slide: number
  at: number
  age: number | null
}

export type SendStatus = 'sending' | 'sent' | 'retrying' | 'refused'

/** The server said no (wrong key or slide): retrying won't help. */
export class Refused extends Error {}

/** A slide set this recently is still the talk in progress. */
const RECENT_MS = 15 * 60_000
const POLL_MS = 350
const RETRY_MS = 1000

/** The key and the packed notes from the presenter's link, or null. */
export function parseRemote(hash: string): { key: string; notes: string } | null {
  if (!hash.startsWith('#remote=')) return null
  const params = new URLSearchParams(hash.slice(1))
  const key = params.get('remote') ?? ''
  return key ? { key, notes: params.get('n') ?? '' } : null
}

/** One note as HTML: everything escaped, then **bold**. */
export function notesHtml(note: string): string {
  const escaped = note.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
  return escaped.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
}

/**
 * What the big screen does with a poll: on first contact, go to the slide only
 * if it was set recently (a reload mid-talk); after that, whenever it was set
 * again since the last look.
 */
export function follow(lastAt: number | null, res: PitchState): { show: number | null; lastAt: number } {
  if (lastAt === null) return { show: res.age !== null && res.age < RECENT_MS ? res.slide : null, lastAt: res.at }
  return { show: res.at !== lastAt ? res.slide : null, lastAt: res.at }
}

/**
 * Sends the phone's slide: one request at a time, only the latest slide, and
 * retries until it is sent. A refusal stops the retries until the next tap.
 */
export function latestSender(
  send: (i: number) => Promise<void>,
  onStatus: (s: SendStatus) => void,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): (i: number) => void {
  let want: number | null = null
  let busy = false
  async function flush() {
    busy = true
    while (want !== null) {
      const i = want
      want = null
      onStatus('sending')
      try {
        await send(i)
        if (want === null) onStatus('sent')
      } catch (e) {
        if (e instanceof Refused) {
          onStatus('refused')
          want = null
          break
        }
        want ??= i
        onStatus('retrying')
        await wait(RETRY_MS)
      }
    }
    busy = false
  }
  return (i) => {
    want = i
    if (!busy) void flush()
  }
}

function asState(v: unknown): PitchState | null {
  const r = v as Partial<PitchState> | null
  const slide = checkSlide(r?.slide)
  if (slide === null || typeof r?.at !== 'number' || !(r.age === null || typeof r.age === 'number')) return null
  return { slide, at: r.at, age: r.age }
}

async function getState(api: string): Promise<PitchState> {
  const res = await fetch(`${api}/pitch`, { cache: 'no-store' })
  const state = res.ok ? asState(await res.json()) : null
  if (!state) throw new Error(`pitch state: ${res.status}`)
  return state
}

/** The big screen: polls while visible, backing off while the API fails. */
export function startFollowing(deck: Deck, api: string): () => void {
  let lastAt: number | null = null
  let delay = POLL_MS
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  async function tick() {
    if (stopped) return
    if (!document.hidden) {
      try {
        const f = follow(lastAt, await getState(api))
        lastAt = f.lastAt
        if (f.show !== null && f.show !== deck.current()) deck.show(f.show, 'server')
        delay = POLL_MS
      } catch {
        delay = Math.min(delay * 2, 5000)
      }
    }
    if (!stopped) timer = setTimeout(tick, delay)
  }
  void tick()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}

const STATUS_WORDS: Record<SendStatus | 'idle' | 'offline', string> = {
  idle: 'Ready',
  sending: 'Sending',
  sent: 'Sent',
  retrying: 'Retrying',
  refused: 'Key refused',
  offline: 'Not connected',
}

/** The presenter's phone: notes, previews, a clock, and Back and Next that move the big screen. */
export function startRemote(deck: Deck, api: string, remote: { key: string; notes: string }): () => void {
  const $ = (id: string) => document.getElementById(id)!
  const status = $('rstat')
  const setStatus = (s: keyof typeof STATUS_WORDS) => {
    status.textContent = STATUS_WORDS[s]
    status.dataset.state = s
  }
  let notes: string[][] | null = null
  let notesFailed = false

  // The clock starts at the first move, against each slide's target time.
  const total = deck.slides.reduce((a, s) => a + s.sec, 0)
  const by = (i: number) => deck.slides.slice(0, i + 1).reduce((a, s) => a + s.sec, 0)
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  let t0: number | null = null
  const clock = setInterval(() => {
    const elapsed = t0 === null ? 0 : (Date.now() - t0) / 1000
    $('clock').textContent = fmt(elapsed)
    $('clock').classList.toggle('over', t0 !== null && elapsed > by(deck.current()))
  }, 500)

  function preview(wrapId: string, i: number) {
    const wrap = $(wrapId)
    wrap.innerHTML = i < deck.slides.length ? deck.slideHtml(i) : ''
    const slide = wrap.firstElementChild as HTMLElement | null
    if (slide) {
      slide.classList.add('on')
      slide.style.transform = `scale(${wrap.clientWidth / 1600})`
    }
  }

  function render() {
    const i = deck.current()
    const s = deck.slides[i]
    const next = deck.slides[i + 1]
    const list = notes?.[i] ?? []
    const body = notesFailed
      ? '<p>These notes didn’t open. Make a fresh link with npm run pitch:link.</p>'
      : list.length
        ? `<ul>${list.map((n) => `<li>${notesHtml(n)}</li>`).join('')}</ul>`
        : '<p>No notes for this slide.</p>'
    const meta = `Slide ${i + 1} of ${deck.slides.length} · aim for ${s.sec}s · by ${fmt(by(i))} of ${fmt(total)}`
    $('nbody').innerHTML = `<div class="meta">${meta}</div><div class="ttl">${notesHtml(s.t)}</div>${body}`
    $('nbody').scrollTop = 0
    $('rnextt').textContent = next ? `Next: ${next.t}` : 'Last slide'
    $('ndots').innerHTML = deck.slides.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')
    preview('rcur', i)
    preview('rnext', i + 1)
  }

  const sendSlide = latestSender(async (i) => {
    const res = await fetch(`${api}/pitch`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slide: i, key: remote.key }),
    })
    if (res.status === 400 || res.status === 401) throw new Refused()
    if (!res.ok) throw new Error(`pitch: ${res.status}`)
  }, setStatus)

  const onShow = (e: Event) => {
    const { i, from } = (e as CustomEvent<DeckShow>).detail
    render()
    if (from === 'server') return
    t0 ??= Date.now()
    navigator.vibrate?.(10)
    sendSlide(i)
  }
  document.addEventListener('deck:show', onShow)
  const back = () => deck.show(deck.current() - 1)
  const next = () => deck.show(deck.current() + 1)
  const reset = () => (t0 = null)
  $('nprev').addEventListener('click', back)
  $('nnext').addEventListener('click', next)
  $('reset').addEventListener('click', reset)
  const resize = new ResizeObserver(() => {
    preview('rcur', deck.current())
    preview('rnext', deck.current() + 1)
  })
  resize.observe($('remote'))

  // Keep the phone's screen on while presenting, where the browser allows it.
  let lock: WakeLockSentinel | null = null
  const wake = () => {
    if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => (lock = l), () => {})
  }
  document.addEventListener('visibilitychange', wake)
  wake()

  setStatus('idle')
  render()
  decodeNotes(remote.notes).then(
    (n) => (notes = n),
    () => (notesFailed = true),
  ).finally(render)
  // Pick up the talk where it is (a reload mid-talk), or start it at the first slide.
  getState(api).then(
    (state) => {
      const f = follow(null, state)
      if (f.show !== null) deck.show(f.show, 'server')
      else deck.show(0)
    },
    () => setStatus('offline'),
  )

  return () => {
    clearInterval(clock)
    document.removeEventListener('deck:show', onShow)
    document.removeEventListener('visibilitychange', wake)
    $('nprev').removeEventListener('click', back)
    $('nnext').removeEventListener('click', next)
    $('reset').removeEventListener('click', reset)
    resize.disconnect()
    void lock?.release()
  }
}
