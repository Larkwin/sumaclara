# Pitch remote Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ian's phone moves the big screen's slides (`/pitch#present`) and shows his notes; the audience view is untouched.

**Architecture:** A small Lambda at `/api/pitch` keeps one slide number in DynamoDB. The big screen polls it; the phone, holding a secret key and the notes in its link's fragment, posts to it. The deck's inline engine exposes a small bridge (`window.pitchDeck`) that `site/pitch.ts` drives.

**Tech Stack:** TypeScript, Vite, AWS CDK (HTTP API, Lambda Node 22, DynamoDB, Secrets Manager), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-29-pitch-remote-design.md`

## Global Constraints

- The audience view (`/pitch`, no hash) makes no request to `/api/pitch`.
- Speaker notes never go in the repository, on the server, or on the big screen.
- The key travels in the POST body; the function never logs it, or anything per request.
- Poll every 350 ms while visible; adopt a slide on first contact only if set within 15 minutes.
- The deck works unchanged when the API is down.
- English only (the deck's decision); the accent yellow is allowed on the site.

## Review Focus

1. API down or slow while presenting: the phone still moves its own view, shows Retrying, and sends only the latest slide once back. (Task 4 test: sends latest only.)
2. A crafted `#remote` link with HTML in the notes: rendered as text. (Task 4 test: `notesHtml` escapes.)
3. Wrong or missing key, or a slide out of range: 401/400, nothing stored. (Task 2 tests.)
4. Big screen reloaded mid-talk: returns to the current slide. (Task 4 test: `follow` adopts a recent slide on first contact, ignores an old one.)
5. Notes that don't match the deck (a slide added later): the link script refuses. (Task 5 check by title.)

---

### Task 1: Shared core (`infra/lambda/pitch-core.ts`)

**Files:** Create `infra/lambda/pitch-core.ts`, `infra/lambda/pitch-core.test.ts`

**Produces:**
- `MAX_SLIDES = 50`
- `checkSlide(v: unknown): number | null` — an integer 0..MAX_SLIDES-1, else null
- `sameKey(given: unknown, secret: string): boolean` — SHA-256 both, `timingSafeEqual`; false for a non-string or empty secret
- `encodeNotes(notes: string[][]): Promise<string>` / `decodeNotes(s: string): Promise<string[][]>` — JSON, `deflate-raw` via `CompressionStream`, base64url without padding; `decodeNotes` throws on anything not an array of string arrays

- [ ] Tests: `checkSlide` accepts 0 and 11, refuses -1, 1.5, '3', 50; `sameKey` true for the same key, false for another, a number, or an empty secret; notes round-trip with `**bold**`, curly quotes and accents; the encoding has only `[A-Za-z0-9_-]`; `decodeNotes('nonsense')` rejects.
- [ ] Run `cd infra && npx vitest run lambda/pitch-core.test.ts` → FAIL, implement, → PASS.

### Task 2: The function (`infra/lambda/pitch.ts`)

**Files:** Create `infra/lambda/pitch.ts`, `infra/lambda/pitch.test.ts`

**Consumes:** Task 1. **Produces:**
- `interface PitchState { slide: number; at: number }`, `interface PitchStore { get(): Promise<PitchState | null>; set(s: PitchState): Promise<void> }`
- `makePitchHandler(store: PitchStore, key: () => Promise<string>, now = () => Date.now())`
  - `GET /api/pitch` → 200 `{ slide, at, age }` (`{ slide: 0, at: 0, age: null }` when unset), `cache-control: no-store` (from `json()` in `cors.ts`)
  - `POST /api/pitch { slide, key }` → 200 `{ slide, at, age: 0 }`; 401 `{ refused: 'key' }`; 400 `{ refused: 'slide' | 'bad' }`; body over 512 bytes → 400 `bad`
- `dynamoPitch(tableName)` (one item, `id: 'slide'`), `handler` reading the key once from `KEY_SECRET_ID`.

- [ ] Tests: GET unset and set (age = now − at); POST with the right key stores and returns it; wrong key → 401, store untouched; bad slide/body → 400; never calls `console.log` with the key (spy).
- [ ] FAIL → implement → PASS (`npx vitest run lambda/pitch.test.ts`).

### Task 3: The stack (`infra/lib/trace-stack.ts`)

**Files:** Modify `infra/lib/trace-stack.ts`, `infra/test/stacks.test.ts`, `infra/README.md`

- Table `Pitch` (`id` string key, on demand, `DESTROY`); secret `PitchKey`, name `sdg-trace/pitch-remote-key`, generated (32 chars, no punctuation), `DESTROY`; function `PitchRemote` (Node 22, arm64, 128 MB, 5 s, env `TABLE_NAME`, `KEY_SECRET_ID`, log group one month), grants `GetItem` and `PutItem` and secret read; routes `GET` and `POST /api/pitch`; throttles `GET` 10/20, `POST` 5/10.
- [ ] Tests: routes list gains both; secrets test finds the Anthropic one by name and the pitch one generated; `dynamoActions('PitchRemote')` is GetItem + PutItem; route throttles.
- [ ] `cd infra && npm test && npx tsc -p .` → PASS.

### Task 4: The deck (`site/pitch.html`, `site/pitch.ts`, `site/pitch-remote.ts`, stand-in, browser test)

**Files:** Modify `site/pitch.html`, `site/pitch.ts`, `tools/sync-dev-server.ts`; create `site/pitch-remote.ts`, `site/pitch-remote.test.ts`, `e2e/pitch.spec.ts`

**Bridge** (inline script → `window.pitchDeck`): `{ slides: {t, sec}[]; slideHtml(i): string; current(): number; show(i: number, from?: 'server'): void; view(): 'present' | 'follow' | 'remote' }`; `show` dispatches `deck:show` with `{ i, from }`. `view()` is `remote` for hashes starting `remote`. Keys work in `present` and `remote`. The old, unused notes code in the inline script goes; the `#notes` styles become `#remote`.

**`site/pitch-remote.ts` produces:**
- `parseRemote(hash: string): { key: string; notes: string } | null`
- `notesHtml(note: string): string` — escape `& < > " '`, then `**x**` → `<b>x</b>`
- `follow(lastAt: number | null, res: { slide: number; at: number; age: number | null }): { show: number | null; lastAt: number }` — first contact shows only if `age < 15 min`; later shows when `at` changed
- `latestSender(send: (i: number) => Promise<void>, onStatus: (s: 'sending' | 'sent' | 'retrying' | 'refused') => void): (i: number) => void` — one request at a time, only the latest slide, retry every 1 s, stop on a 401/400 (`send` throws `Refused`)
- `startFollowing(deck, api): () => void`, `startRemote(deck, api, remote): () => void` (DOM: previews of current and next slide, notes, next title, clock vs target, dots, status, Wake Lock, vibrate)

**Stand-in:** `GET/POST /pitch` with key `dev`; `POST /__pitch/reset`.

- [ ] Unit tests: `parseRemote` (with/without `n`, other hashes → null); `notesHtml('<img> **5**')` → `&lt;img&gt; <b>5</b>`; `follow` cases (first recent, first old, unchanged, changed); `latestSender` with a failing then working `send` delivers only the last of three taps, and stops on `Refused`.
- [ ] Browser test: remote at `/pitch#remote=dev&n=<encodeNotes of 12 slides>` shows slide 1's notes; tapping Next twice puts `#stage .slide.cur` at `data-i="2"` on `/pitch#present` in another page; the audience page makes no `/pitch` API request.
- [ ] `npm run check && npm run e2e` → PASS.

### Task 5: The link script, docs and tracker

**Files:** Create `infra/scripts/pitch-link.ts`; modify `infra/package.json` (`pitch:link`), `STATUS.md`, `infra/README.md`

- Checks the account (as `scripts/requests.ts`), reads the secret, reads `../Claude outputs/pitch-notes.json` (`{ t, notes }[]`), refuses unless its titles equal the deck's (`{t:'…'` in `site/pitch.html`), converts `<b>x</b>` to `**x**` and strips other tags, prints `https://sumaclara.org/pitch#remote=<key>&n=<encodeNotes>` and copies it with `pbcopy` when present.
- [ ] Run it after deploy; open the link on a phone and the big screen on the laptop; tap through.
- [ ] Tracker: a Done row for the remote, a To do row to remove it after the hackathon. STATUS.md: the Pitch deck row.
