# CLAUDE.md

Trace: a phone-first app (plus a one-page site) that shows what a product or service is made of, where each part has been and what it took. Hackathon build for UN SDG 12.8, Costa Rica.

Read the technical design doc before changing data shapes or drawings: https://claude.ai/artifact/LLh1YE4CKJUWApG6LhHoR5

Read `STATUS.md` for where the build stands, what hasn't been verified, and what comes next. Keep it current when you finish a piece of work.

## Non-negotiables

- **One trace screen renders any item from data.** No screens or components special-cased for a product.
- **No scores, ratings or verdicts.** No red, amber or green. Grades are never shown by colour.
- **Grades are stored as five values:** `documented`, `disclosed`, `typical`, `modelled`, `unknown`. Screens show words (Probado, La empresa dice, Típico, Estimación, Desconocido). Drawings and maps show three line styles: solid for documented, dashed for the middle three, a cut for unknown.
- **Unknown is a result.** Write it out where the value would be; never blank, never zero.
- **The accent colour (`--accent`, #FFC94D) means "tappable" and nothing else.**
- **Spanish is the source language.** Every screen string goes in `src/i18n/es-CR.json` first, then `en.json`. Leave about 25% extra room for Spanish.
- **Samples are always stamped** and use invented companies only (BRAND1, BRAND2, BRAND3, REFINERY1, PROCESSOR1).
- **Saved traces open offline.** Fonts are bundled; nothing on the trace screen may need the network.

## Commands

- `npm run dev`: compile data, then the web dev server
- `npm run data:check`: check `data/` and list missing fields per item
- `npm run data`: check, then write bundles to `public/bundles/`
- `npm run check`: lint, tests, build
- `npm run e2e`: the judge's path in a browser (builds with the stand-in sync server)
- `npm run sync:dev`: the stand-in sync server on port 4175
- `npm run sync`: build and copy into the native projects

## Stack

React, TypeScript and Vite, wrapped by Capacitor for iOS and Android. AWS for the backend, as CDK code in `infra/`: S3 and CloudFront for the web build, API Gateway, Lambda and DynamoDB for saves, deployed by GitHub Actions through OIDC. Data is authored as YAML in `data/`, checked and compiled by `tools/`. The app talks to the backend only through `src/saves/sync.ts` (two calls).
