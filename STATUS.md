# Status

Where the build stands, for whoever picks it up next. Updated 28 November 2026, on the `first-deploy-fixes` branch (after the first deploy attempt).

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

**Tests, all passing locally (macOS, Node 26) and in GitHub Actions:**
- 44 unit tests (`npm test`).
- 6 browser tests (`npm run e2e`): the judge's path, plus the peek card on an iPhone SE-sized screen.
- 32 infra tests (`npm test` in `infra/`).
- A real `cdk synth` against the production build.

## Verified

- **GitHub Actions.** Every run on `main` and on branches has passed (app, infra). The deploy job is skipped until `AWS_DEPLOY_ROLE_ARN` is set. The `ci-node24` branch moves the actions to their Node 24 majors (checkout v7, setup-node v7, configure-aws-credentials v6) to clear the Node 20 warning.
- **iOS Simulator** (Xcode 27.2, iOS 27.2, iPhone 18 Pro), built with no sync server:
  - Builds and launches. The first frame is blank for about 3 seconds on a cold start, then the home list.
  - Walk: open the BRAND1 battery, peek at Metales del cátodo, Ver dentro, Recorrido, save ("Guardado en este teléfono"), Atrás twice, Guardados, Abrir. It reopens on Cátodo with Recorrido selected.
  - The save survives quitting the app and rebooting the simulator. Files are in the app's `Documents/trace/` (`saves.json`, `device.json`, `bundles/<hash>.json`).
  - Fonts load from the app (Fraunces 400, Source Serif 4 400 and 600).
  - Safe areas: the page uses `viewport-fit=cover`; the insets are 62 px top and 34 px bottom, and the top bar and lens bar pad for them.
  - The camera permission prompt shows the Spanish text from `Info.plist`.
- **Fixed on that run:** the peek card's title was cut off and unreachable, and Ver dentro sat half under the lens bar. The info band now centres safely, the peek keeps its title and actions in view while its lines scroll, and the stage is sized from the height inside the safe areas.

Xcode 27 has no Simulator.app (DeviceHub replaces it) and `simctl` cannot tap. The run was driven through the simulator's web inspector socket, the channel Safari's Develop menu uses, with `simctl io screenshot` for the pictures.

## Not yet verified

- **iOS offline.** The simulator shares the Mac's network, so reopening a save offline (and the offline bar) has not been seen on iOS yet. It is folded into the walk after the first deploy, which also needs a save made offline and Retry.
- **Android.** Never compiled: this Mac has no Android SDK, Android Studio or Java. Deferred by choice: iOS only for now, Android once it is installed.
- **The app on AWS.** `TraceStack` has not been deployed yet (see AWS below). The cloud environment's AWS keys were rejected by AWS. Deploys don't need them, so remove them from that environment's settings.

## AWS

Account `040211217890`, region `us-east-1`. Set `AWS_REGION=us-east-1` for any local `cdk` command: the local CLI profile defaults to `ca-central-1`.

- **Done, 28 November 2026:** CDK bootstrap (`CDKToolkit`) and `GithubDeployStack`, which made the role `arn:aws:iam::040211217890:role/sdg-trace-github-deploy`. It uses the account's existing GitHub OIDC provider, which another project made; don't delete that provider during clean-up. The GitHub variables `AWS_DEPLOY_ROLE_ARN` and `AWS_REGION` are set.
- **First deploy, from `main` at `6663208`, failed twice; both causes are fixed on `first-deploy-fixes`:**
  1. GitHub couldn't assume the role. The repository uses GitHub's immutable OIDC subjects, so tokens say `repo:Larkwin@263109032/sdg-trace@1475136838:ref:refs/heads/main`, not `repo:Larkwin/sdg-trace:…`. The role now trusts the immutable form (`subjectPrefix` in `infra/bin/app.ts`); the corrected role is already deployed.
  2. `TraceStack` then failed and rolled back: API Gateway's CORS settings refuse `capacitor://localhost` ("Invalid format for origin"). The sync function now answers CORS itself, for the two native origins, with an `OPTIONS` route beside each call. The rollback left nothing behind; the stack sits in `ROLLBACK_COMPLETE`, which the next `cdk deploy` replaces.
- **Tags.** Everything is tagged `project=sdg-trace`: the bootstrap stack (`--tags project=sdg-trace`) and both app stacks (`Tags.of(app)` in `infra/bin/app.ts`, which CloudFormation copies to each resource). The saves table is kept when its stack is deleted, and carries the tag too. To list what exists: `aws resourcegroupstaggingapi get-resources --tag-filters Key=project,Values=sdg-trace --region us-east-1` (IAM roles don't show there; `aws iam list-role-tags --role-name sdg-trace-github-deploy`).
- **Shared.** The bootstrap stack serves any CDK app in this account and region, not only Trace. Check before removing it.

## Next, in order

1. **First deploy.** Bootstrap, the deploy role and the GitHub variables are done.
    - Merge `first-deploy-fixes`; that push deploys. Then rebuild the phone app with `VITE_SYNC_URL=https://<site>/api VITE_SHARE_URL=https://<site>`.
    - Walk it on the simulator: a save syncs; a save made offline shows Retry and sends; a saved trace reopens offline with the offline bar.
2. **Drawings.** The generation job and `data/drawings/picks.yaml`, replacing the stand-in shapes in `src/trace/glyphs.tsx`. Needs the SPUR models chosen (still to test).
3. **Maps.** The two base maps (`cr`, `world`) and projected routes, as specified in the design doc's Maps sections. Journey keeps its stop list as the words.
4. **The rest of the demo set:**
    - The pineapple (BRAND2) shows a missing field.
    - The beer (BRAND3) shows a possible duplicate: the same beer brewed in two places.
    - Two category traces, "Coffee, any origin" and "AA battery, any brand", with the `kind_of` fallback graded Typical. `kind_of` is in the schema and checked, but inheritance isn't implemented yet.
5. **Ask and Confirm.** On-device search over the catalogue's aliases. Photo matching through a second Lambda at `/api/match`, which holds the model key. Confirm with its no-match and possible-duplicate states. The current home list is a stand-in for both.
6. **English data text.** The translation job into `data/i18n/en.yaml`. Bundles already use any translation whose hash matches the current Spanish.
7. **How to read, and the one-page site.** The site carries the map data credits.
8. **Coffee sourcing**, from the sourcing tab. Anything not found becomes an explicit Unknown. Change `status` to `published` only once `npm run data:check` shows 0 missing.

9. **Android**, once Android Studio is installed on the Mac: an emulator image, `npm run sync`, and the same walk as on iOS.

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
- **Permission text has no English.** `Info.plist` holds the Spanish purpose strings and there is no `en.lproj/InfoPlist.strings`, so a phone set to English also sees Spanish. Add it with Ask and Confirm, when the camera is first used.
- **Android has no camera permission** in its manifest yet. Also for Ask and Confirm.
- **App icon and splash are Capacitor's defaults.**
