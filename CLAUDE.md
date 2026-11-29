# CLAUDE.md

Sumaclara (one word; first called Trace, and the repository is still `sdg-trace`): a phone-first app (plus a short public site) that shows what a product or service is made of, where each part has been and what it took. Hackathon build for UN SDG 12.8, Costa Rica.

Read the technical design doc before changing data shapes or drawings: https://claude.ai/artifact/LLh1YE4CKJUWApG6LhHoR5

Read `STATUS.md` for where the build stands, what hasn't been verified, and what comes next. Keep it current when you finish a piece of work.

What is left to do is tracked in the [Sumaclara Tracker](https://claude.ai/artifact/YcU3VPm19q7Tri6BDUP4jm), a shared sheet the team edits: one row per task, with its status, owner and group. When you start or finish a task, update its row (Status, and Updated with the date) through the Claude Docs connector's Sheets calls; add a row for new work, and never delete one. STATUS.md keeps the detail behind each row.

## Non-negotiables

- **One trace screen renders any item from data.** No screens or components special-cased for a product.
- **No scores, ratings or verdicts.** No red, amber or green. Grades are never shown by colour.
- **Grades are stored as five values:** `documented`, `disclosed`, `typical`, `modelled`, `unknown`. Screens show words: Proven, Company says, Typical, Estimate, Unknown (in Spanish: Probado, La empresa dice, Típico, Estimación, Desconocido). Drawings and maps show three line styles: solid for documented, dashed for the middle three, a cut for unknown.
- **Unknown is a result.** Write it out where the value would be; never blank, never zero.
- **The accent colour (`--accent`, #FFC94D) means "tappable" and nothing else.** That holds in the app. The public site (`site/`) is a marketing page and may also use it as a highlight, always as a fill behind navy text or on navy (decided 29 November 2026); grades there are still never shown by colour.
- **English is the default display language; Spanish is the source language.** The app opens in English because the demo audience reads English (decided 28 November 2026); Spanish is one tap away. Every screen string goes in `src/i18n/es-CR.json` first, then `en.json` (the site's words: `site/i18n/`, the same way). Data is written in Spanish, and every data string needs English in `data/i18n/en.yaml` (`npm run data:strings` lists gaps; a published item without full English fails the build). Leave about 25% extra room for Spanish.
- **Models are for photo matching only.** No generated drawings (the current drawings stay) and no machine translation job.
- **Samples are always stamped** and use invented companies only (BRAND1, BRAND2, BRAND3, REFINERY1, PROCESSOR1).
- **Saved traces open offline.** Fonts are bundled; nothing on the trace screen may need the network.
- **The privacy policy stays true.** `site/privacy.html` says what the app, the site and the server keep. Change it in the same commit as anything that changes that: see "What the policy rests on" in `site/README.md`. Nothing is stored on a device before the person asks for something that needs it, and no cookies, analytics or third-party requests without consent.

## Commands

- `npm run dev`: compile data, then the web dev server (the app at `/`, the site's home page at `/about`, its long version at `/details`, its privacy policy at `/privacy`, the pitch deck at `/pitch`)
- `npm run data:check`: check `data/` and list missing fields per item
- `npm run data:strings`: list data text with no current English, as a stub for `data/i18n/en.yaml`
- `npm run maps`: redraw the base maps in `src/maps/` from `data/registry/maps.yaml` (bump a map's version when its drawing changes; commit the output)
- `npm run data`: check, then write bundles to `public/bundles/`
- `npm run check`: lint, tests, build
- `npm run e2e`: the judge's path in a browser (builds with the stand-in sync server)
- `npm run sync:dev`: the stand-in sync server on port 4175
- `npm run sync`: build and copy into the native projects
- `npm run aab`: the signed Android bundle for Google Play; releasing either phone app, and the APK on the site: `docs/releasing.md`
- `npm run store:assets`: store screenshots and the Play feature graphic, from the real app

## Stack

React, TypeScript and Vite, wrapped by Capacitor for iOS and Android. AWS for the backend, as CDK code in `infra/`: S3 and CloudFront for the web build, API Gateway, Lambda and DynamoDB for saves, deployed by GitHub Actions through OIDC. Data is authored as YAML in `data/`, checked and compiled by `tools/`. The app talks to the backend only through `src/saves/sync.ts` (two calls: send a save, fetch a shared one), `src/ask/photo.ts` (one call: match a photo) and `src/ask/request.ts` (one call: ask for a trace we don't have, counted by `infra/lambda/requests.ts`; only a product name, checked by `infra/lambda/request-core.ts` in the app and on the server). Photo matching runs in `infra/lambda/match.ts`: Claude Haiku 5.5 on the Anthropic API, its key only in Secrets Manager, then Claude on Bedrock if that fails; the app sends only the photo, and the product list comes from `bundles/match.json`.
