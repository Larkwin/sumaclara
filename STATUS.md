# Status

Where the build stands, for whoever picks it up next. Updated 28 November 2026, at commit `e410b3f` on `main`.

The design is in the [technical design doc](https://claude.ai/artifact/LLh1YE4CKJUWApG6LhHoR5), with the coffee sourcing sheet in its second tab. The [brief](https://claude.ai/artifact/7UTyfrjpwgy9mLNu4ZUqwA), [design handoff](https://claude.ai/artifact/Lf3rn2XnsJKhY3GGSf939M) and [prototype canvas](https://claude.ai/code/artifact/701fc3e6-c205-4632-9227-3047c7cc26f4) are the source of truth for the why and the UX.

## Done

| Area | What exists | Where |
| --- | --- | --- |
| App shell | React, TypeScript, Vite, wrapped by Capacitor 8. App ID `co.larkwin.trace`, name "Trace", portrait only. iOS uses Swift Package Manager. Look F colours, bundled fonts, Spanish-first strings. | `src/`, `ios/`, `android/` |
| Data | Shared registries, the ICE grid as a shared node, the Tarrazú coffee (real, `draft`, 45 fields still to source) and the BRAND1 battery (sample, `published`, invented figures labelled "(muestra)", nothing missing). | `data/` |
| Data tools | Checker and compiler. One bundle per item, named by content hash, plus a catalogue. Journey measures (distance, borders, hand-offs, share known, round trips) graded by their weakest input. | `tools/` |
| Trace screen | One screen for every item: depth strip, Made of (stand-in shapes per form), Journey (as a stop list), What it took, peek card, where the record stops. | `src/trace/` |
| Saving | On the phone first with a frozen copy, then sent to the server. Retry, resend when back online, Saved screen, share links `/t/<id>`, newer-version notice, offline bar. | `src/saves/`, `src/SavedScreen.tsx` |
| Backend | AWS as CDK code: S3 and CloudFront for the site, `/api` through API Gateway and Lambda to DynamoDB, and a GitHub OIDC deploy role. | `infra/` |
| CI | Every push and pull request: lint, unit tests, build, browser tests, infra tests and synth. Pushes to `main` deploy once these pass and `AWS_DEPLOY_ROLE_ARN` is set. | `.github/workflows/ci.yml` |

**Tests, all passing in the cloud session:**
- 44 unit tests (`npm test`).
- 5 browser tests of the judge's path (`npm run e2e`).
- 29 infra tests (`npm test` in `infra/`).
- A real `cdk synth` against the production build.

## Not yet verified

- **Native builds.** iOS and Android have never been compiled; the cloud session had no Xcode or Android SDK. Check on the first simulator run:
  - safe areas
  - bundled fonts
  - the camera permission text
  - file storage, which uses native files on a phone (IndexedDB on the web)
- **AWS.** Nothing has been deployed. The cloud environment's AWS keys were rejected by AWS. Deploys don't need them, so remove them from that environment's settings.
- **GitHub Actions.** The workflow's first runs were triggered by pushes but never seen, because the cloud session's GitHub token was invalid. Check the Actions tab.

## Next, in order

1. **Local set-up.** `npm install`, `npm run dev`, `npx playwright install chromium`, `npm run e2e`.
2. **First simulator run.** `npm run sync` then `npm run ios`. Walk the battery sample: save it, reopen it, then turn off the network and reopen it again.
3. **AWS, once.** Follow `infra/README.md`:
    - CDK bootstrap in us-east-1.
    - `npm run deploy:github-role`.
    - Set the `AWS_DEPLOY_ROLE_ARN` and `AWS_REGION` variables in GitHub.
    - The next push to `main` deploys. Then rebuild the phone app with `VITE_SYNC_URL=https://<site>/api VITE_SHARE_URL=https://<site>`.
4. **Drawings.** The generation job and `data/drawings/picks.yaml`, replacing the stand-in shapes in `src/trace/glyphs.tsx`. Needs the SPUR models chosen (still to test).
5. **Maps.** The two base maps (`cr`, `world`) and projected routes, as specified in the design doc's Maps sections. Journey keeps its stop list as the words.
6. **The rest of the demo set:**
    - The pineapple (BRAND2) shows a missing field.
    - The beer (BRAND3) shows a possible duplicate: the same beer brewed in two places.
    - Two category traces, "Coffee, any origin" and "AA battery, any brand", with the `kind_of` fallback graded Typical. `kind_of` is in the schema and checked, but inheritance isn't implemented yet.
7. **Ask and Confirm.** On-device search over the catalogue's aliases. Photo matching through a second Lambda at `/api/match`, which holds the model key. Confirm with its no-match and possible-duplicate states. The current home list is a stand-in for both.
8. **English data text.** The translation job into `data/i18n/en.yaml`. Bundles already use any translation whose hash matches the current Spanish.
9. **How to read, and the one-page site.** The site carries the map data credits.
10. **Coffee sourcing**, from the sourcing tab. Anything not found becomes an explicit Unknown. Change `status` to `published` only once `npm run data:check` shows 0 missing.

## Open decisions

- Which SPUR models to use for drawings and translation (to test).
- Spanish grade words, for native review: Probado, La empresa dice, Típico, Estimación, Desconocido.
- Headline measures (currently distance, borders, emissions, water).
- Branching for levels with more than six parts (the GPU trace).
- Whether draft items appear in demo builds. Today the coffee draft is listed, marked "Borrador".
- Totals: try calculating per-cup emissions from stage figures, and compare.
- A custom domain. It brings an ACM certificate, Route 53, and the TLS 1.2 minimum.

## Known gaps

- **Drawings and maps are stand-ins.** Each part is a simple shape for its form, and the Journey lens is a list.
- **The web build has no service worker.** Saved traces open offline in the native apps and within a loaded web session, but not after an offline reload of the website.
- **Data text has no English yet.** Only screen text is translated.
- **The "?" button only shows a "comes next" message**, and so does "Add your record".
