# Status

Where the build stands, for whoever picks it up next. Updated 28 November 2026, on the `claude/quirky-turing-i1dpdq` branch: the one-page site, and the domain sumaclara.org.

**The product is named Sumaclara** (one word; decided 28 November 2026), at sumaclara.org. The site uses the name; the app, its screens and the repository's docs still say Trace until a separate change renames them.

The design is in the [technical design doc](https://claude.ai/artifact/LLh1YE4CKJUWApG6LhHoR5), with the coffee sourcing sheet in its second tab. The [brief](https://claude.ai/artifact/7UTyfrjpwgy9mLNu4ZUqwA), [design handoff](https://claude.ai/artifact/Lf3rn2XnsJKhY3GGSf939M) and [prototype canvas](https://claude.ai/code/artifact/701fc3e6-c205-4632-9227-3047c7cc26f4) are the source of truth for the why and the UX.

## Done

| Area | What exists | Where |
| --- | --- | --- |
| App shell | React, TypeScript, Vite, wrapped by Capacitor 8. App ID `co.larkwin.trace`, name "Trace", portrait only. iOS uses Swift Package Manager. Look F colours, bundled fonts. Opens in English; Spanish is one tap away (Español). | `src/`, `ios/`, `android/` |
| Data | Shared registries, the ICE grid as a shared node, the Tarrazú coffee (real, `draft`, 45 fields still to source) and three samples, all `published`, with invented figures labelled "(muestra)", "(sample)" in English: the BRAND1 battery (round trip, nothing missing); the BRAND2 pineapple (missing field: its farm is named but has no location, and its water figure isn't recorded, next to explicit Unknowns); and the BRAND3 beer as two records of one product (possible duplicate: brewed in Cartago, or in Guadalajara and imported), sharing one malt node from `items/shared/cerveza.yaml`. English for every data string of every item, in `data/i18n/en.yaml`. | `data/` |
| Data tools | Checker and compiler; `npm run data:strings` lists data text with no English, and a published item without full English fails the build. One bundle per item, named by content hash, plus a catalogue. Journey measures (distance, borders, hand-offs, share known, round trips) graded by their weakest input. | `tools/` |
| Trace screen | One screen for every item: depth strip, Made of (stand-in shapes per form), Journey (the route on a map, then the same stops as a list), What it took, peek card, where the record stops. An item of a product with several records says so at its top level ("2 records, possibly the same product. This one: Brewed in Costa Rica.") with a button to each other record, named by its `variant`; a saved copy keeps the names even where it can't open them. The home list shows the variant under the title. | `src/trace/` |
| Maps | Two base maps drawn from Natural Earth (the world-atlas package, public domain): Costa Rica at 1:10m in Transverse Mercator on 84°W with a 50 km scale bar, and the world at 1:110m in Equal Earth centred on 160°W. `npm run maps` writes them; they're committed and ship inside the app. The compiler projects every route onto its trace's map: stop positions, great-circle lines, an arrow for a leg from beyond the Costa Rica map, and a crop of the world around the trace's stops. The app draws lines in ink (solid or dashed from the same rules as the list), markers by place precision, a cut mark after an unknown origin, labels as buttons that open the stop's card, and the lines drawing on in order. Traces saved before maps show the list alone. A wide route plays a tour the first time each part is shown in a session: the map flies along it a step at a time (short legs share a step), drawing each leg and naming the stops it reaches, then pulls back to the whole route, in about 5 to 12 seconds. Skip, tapping a stop, or choosing one in the list ends it; Replay plays it again. Which routes tour depends on the geometry alone (`src/trace/maptour.ts`): the battery's parts do, the coffee's one regional leg doesn't. No tour with reduced motion. | `data/registry/maps.yaml`, `tools/maps.ts`, `tools/lib/geo.ts`, `tools/lib/routemap.ts`, `src/maps/`, `src/trace/RouteMap.tsx` |
| Saving | On the phone first with a frozen copy, then sent to the server. Retry, resend when back online, Saved screen, share links `/t/<id>`, newer-version notice, offline bar. | `src/saves/`, `src/SavedScreen.tsx` |
| Backend | AWS as CDK code: S3 and CloudFront for the site, `/api` through API Gateway and Lambda to DynamoDB, and a GitHub OIDC deploy role. Live at https://d1ygma80xyigxw.cloudfront.net. | `infra/` |
| CI | Every push and pull request: lint, unit tests, build, browser tests, infra tests and synth. Pushes to `main` deploy once these pass and `AWS_DEPLOY_ROLE_ARN` is set. | `.github/workflows/ci.yml` |
| One-page site | At `sumaclara.org` once the domain is attached (and at `/about` on every host), a second page of the same Vite build: the idea, why it matters (three sourced outside figures), how it works, the battery sample's route drawn from its bundle with the app's own stop, line and label rules, the five grades and the three line styles, a count of the demo records' facts by grade (computed on load, one ink, words beside the bars), SDG target 12.8 and UNEP's five information principles, the principles, the demo records, who it's for, and how it stays free. Paper and navy ink, with three navy bands carrying the app's grid. English by default, Español one tap away (remembered; `?lang=es` for a shared link); words in `site/i18n/`, filled into the HTML at build time so it reads without JavaScript. Every outside figure was checked against its source page on 28 November 2026 and links to it; a numbered Sources section lists all 18. Its Open buttons point at `/app`, which goes to `app.sumaclara.org` from the site's host and to `/` elsewhere. Carries the map credit. | `site/`, `tools/site-html.ts` |
| Domain | `sumaclara.org` for the site, `app.sumaclara.org` for the app and its share links, `www` redirected to the root; one distribution, routed by host (`infra/lib/routing.ts`). A DNS-validated certificate for the three names, TLS 1.2 minimum, A and AAAA alias records. Attached only when the `HOSTED_ZONE_ID` GitHub variable is set; until then the stack is as before. The CloudFront address keeps serving the app at `/` and the site at `/about`. | `infra/lib/trace-stack.ts`, `infra/lib/routing.ts`, `infra/bin/app.ts` |

**Tests, all passing locally (macOS, Node 26) and in GitHub Actions:**
- 78 unit tests (`npm test`), including the site's words in both languages, and where places land on the maps, how labels are placed, how a tour is planned, the pineapple's unrecorded farm, the beer records naming each other, and a product with several items needing a variant on each.
- 18 browser tests (`npm run e2e`): the judge's path in English, the route map and its labels, the map tour, the pineapple's missing field, the beer's two records, offline reopen with the map, the switch to Spanish, an iPhone SE-sized screen, and the site at `/about` (English with and without JavaScript, its route from the data, Spanish, 320 px, Open reaching the app, every figure linked to a source, the Spanish edition of a source in Spanish). They run with reduced motion, except the tour's own test.
- 41 infra tests (`npm test` in `infra/`), including the routing rules for every host and the domain's certificate, aliases and records.
- A real `cdk synth` against the production build.

## Verified

- **GitHub Actions.** App and infra checks pass on every push. The actions run on their Node 24 majors (checkout v7, setup-node v7, configure-aws-credentials v6). Pushes to `main` deploy; the first successful deploy was `6596424`, in about 5 minutes.
- **The live site** (https://d1ygma80xyigxw.cloudfront.net): the app, share links `/t/<id>`, the catalogue served `no-cache`, and the API (`POST /api/saves` validates, `GET /api/saves/{id}` returns 404 for unknown saves). A preflight from `capacitor://localhost` gets the CORS headers; one from another origin doesn't.
- **iOS against the live site** (built with `VITE_SYNC_URL=https://d1ygma80xyigxw.cloudfront.net/api VITE_SHARE_URL=https://d1ygma80xyigxw.cloudfront.net`, fresh install):
  - A save syncs in under a second; Saved says "también en línea", and the API returns the save.
  - Its share link opens in a browser at the same place (Cátodo, Recorrido).
  - With the Mac's network cut: the trace opens from the phone with the offline bar ("Sin conexión. Los rastreos guardados se abren igual."); a save stays on the phone ("En este teléfono. No se pudo guardar en línea." with Reintentar); Reintentar while offline tries again without trouble; the save reopens with "Sin conexión · mostrando la copia guardada".
  - Back online, the app sent the waiting save by itself within a second of the network returning, so Reintentar wasn't needed. Retry succeeding after a failure is covered by the browser test.
- **iOS Simulator** (Xcode 27.2, iOS 27.2, iPhone 18 Pro), first run, built with no sync server:
  - Builds and launches. The first frame is blank for about 3 seconds on a cold start, then the home list.
  - Walk: open the BRAND1 battery, peek at Metales del cátodo, Ver dentro, Recorrido, save ("Guardado en este teléfono"), Atrás twice, Guardados, Abrir. It reopens on Cátodo with Recorrido selected.
  - The save survives quitting the app and rebooting the simulator. Files are in the app's `Documents/trace/` (`saves.json`, `device.json`, `bundles/<hash>.json`).
  - Fonts load from the app (Fraunces 400, Source Serif 4 400 and 600).
  - Safe areas: the page uses `viewport-fit=cover`; the insets are 62 px top and 34 px bottom, and the top bar and lens bar pad for them.
  - The camera permission prompt shows the Spanish text from `Info.plist`.
- **Fixed on that run:** the peek card's title was cut off and unreachable, and Ver dentro sat half under the lens bar. The info band now centres safely, the peek keeps its title and actions in view while its lines scroll, and the stage is sized from the height inside the safe areas.

Xcode 27 has no Simulator.app (DeviceHub replaces it) and `simctl` cannot tap. The runs were driven through the simulator's web inspector socket, the channel Safari's Develop menu uses, with `simctl io screenshot` for the pictures. WebKit's inspector ignores `awaitPromise` on `Runtime.evaluate`; use `Runtime.awaitPromise` for async steps. To test offline, the Mac's own network has to be cut: the simulator has no network switch of its own.

## Not yet verified

- **The site's figures: what's left to check by hand.** Every figure on the site was checked on 28 November 2026 against the source page itself, by research agents and spot-checks (the UN Goal 12 text, the 2026 statistical annex, and INEC's table 34, where the phone share was recomputed from the counts: 97.5%, not 97.4%). Five things a script couldn't settle:
    - UNEP's guidelines: the English edition (wedocs.unep.org) blocks scripts. The five principle names were confirmed in the official Spanish edition. Open the English link once in a browser.
    - ICAFE's report link is a rolling "actual" address. It served the 2025 report on 28 November 2026; if the 2026 report replaces it after this year's coffee congress, update the coffee figures.
    - The FAO pineapple share (63% in 2025) is provisional, and the site says so.
    - The IEA published a 2026 edition of its critical minerals outlook that couldn't be opened; the site cites the 2025 edition's figures.
    - The Ecolabel Index count (456) is undated; the site says when it was read.
- **The brief's evidence figures, corrected.** The design brief lists two under "verify before submission":
    - "53.4% of connected households go online mainly by mobile" is not what INEC measured: ENAHO asks about each connection type separately, so the shares add to 125%. The site uses 97.5% of homes with a mobile phone (ENAHO July 2025, table 34) and SUTEL's 106 mobile internet subscriptions per 100 people instead.
    - The Etiqueta Ambiental market study (65% distrust unverified labels, 36% knew the label, 70% named price) exists on One Planet Network (fieldwork August 2024 to August 2025; the 36% is an average), but its page blocks scripts, so it is not on the site. Open it in a browser and confirm before using it.
- **The site and the domain on the live deploy.** Set `HOSTED_ZONE_ID` (see `infra/README.md`, "The domain"), push to `main`, then check: `sumaclara.org` shows the site, `www.sumaclara.org` redirects to it, `app.sumaclara.org` opens the app, a share link `app.sumaclara.org/t/<id>` opens its trace, the site's Open buttons reach the app, and the CloudFront address still opens the app at `/`.
- **Phone builds against the domain.** Rebuild with `VITE_SYNC_URL=https://app.sumaclara.org/api VITE_SHARE_URL=https://app.sumaclara.org` so share links use the new address. The current iOS build keeps working against the CloudFront address.

- **Android.** Never compiled: this Mac has no Android SDK, Android Studio or Java. Deferred by choice: iOS only for now, Android once it is installed.
- **A real phone.** Only the simulator so far. The cloud environment's AWS keys were rejected by AWS; deploys don't need them, so remove them from that environment's settings.

## AWS

Account `040211217890`, region `us-east-1`. Set `AWS_REGION=us-east-1` for any local `cdk` command: the local CLI profile defaults to `ca-central-1`.

- **Done, 28 November 2026:** CDK bootstrap (`CDKToolkit`) and `GithubDeployStack`, which made the role `arn:aws:iam::040211217890:role/sdg-trace-github-deploy`. It uses the account's existing GitHub OIDC provider, which another project made; don't delete that provider during clean-up. The GitHub variables `AWS_DEPLOY_ROLE_ARN` and `AWS_REGION` are set.
- **First deploy.** `main` at `6663208` failed twice; both causes were fixed in `6596424`, which deployed:
  1. GitHub couldn't assume the role. The repository uses GitHub's immutable OIDC subjects, so tokens say `repo:Larkwin@263109032/sdg-trace@1475136838:ref:refs/heads/main`, not `repo:Larkwin/sdg-trace:…`. The role now trusts the immutable form (`subjectPrefix` in `infra/bin/app.ts`); the corrected role is already deployed.
  2. `TraceStack` then failed and rolled back: API Gateway's CORS settings refuse `capacitor://localhost` ("Invalid format for origin"). The sync function now answers CORS itself, for the two native origins, with an `OPTIONS` route beside each call. The rollback left nothing behind.
- **Tags.** Everything is tagged `project=sdg-trace`: the bootstrap stack (`--tags project=sdg-trace`) and both app stacks (`Tags.of(app)` in `infra/bin/app.ts`, which CloudFormation copies to each resource). The saves table is kept when its stack is deleted, and carries the tag too. To list what exists: `aws resourcegroupstaggingapi get-resources --tag-filters Key=project,Values=sdg-trace --region us-east-1` (IAM roles don't show there; `aws iam list-role-tags --role-name sdg-trace-github-deploy`).
- **Shared.** The bootstrap stack serves any CDK app in this account and region, not only Trace. Check before removing it.

## Next, in order

1. **The two category traces**, "Coffee, any origin" and "AA battery, any brand", with the `kind_of` fallback graded Typical. `kind_of` is in the schema and checked, but inheritance isn't implemented yet. Plan, from a review on 28 November:
    - Category traces are real, not samples, because the real coffee will point at its category. Every source must be one actually read; anything not found in reasonable time becomes an explicit Unknown ("no public source found yet").
    - Inherit measures only for now, not inputs: BRAND1's parts are lithium-ion-like, while most real AA batteries are alkaline.
    - `reach()` must follow `kind_of`, so inherited sources go through the fictional-record check and into the bundle.
    - Taken claims are capped at Typical (a weaker grade stays weaker), remember `inherited_from`, reuse the category's translation keys, and lose to anything the item states, an explicit Unknown included. Say "from the category" in words on screen.
    - First check which measures each item actually lacks; the battery states almost all of them.
2. **Ask and Confirm.** On-device search over the catalogue's aliases. Photo matching through a second Lambda at `/api/match`, which holds the model key; this is the only place a model is used. Confirm with its no-match and possible-duplicate states. The current home list is a stand-in for both.
3. **How to read.** It carries the map credit ("Map outlines: Natural Earth"; add "Cantons: geoBoundaries" if canton outlines arrive); until then the credit sits under each map. The one-page site is done (`/about`) and carries it already. Link the two once How to read exists, and add TestFlight and APK links to the site's closing section when there are builds (it says "in testing" for now).
4. **Coffee sourcing**, from the sourcing tab. Anything not found becomes an explicit Unknown. Change `status` to `published` only once `npm run data:check` shows 0 missing. Update the English for any Spanish that changes.
5. **Android**, once Android Studio is installed on the Mac: an emulator image, `npm run sync`, and the same walk as on iOS.

## Open decisions

- Which model to use for photo matching (SPUR credits). Decided 28 November: models are used for photo matching only; the stand-in drawings stay and data text is translated by hand.
- Spanish grade words, for native review: Probado, La empresa dice, Típico, Estimación, Desconocido.
- Headline measures (currently distance, borders, emissions, water).
- Branching for levels with more than six parts (the GPU trace).
- Whether draft items appear in demo builds. Today the coffee draft is listed, marked "Borrador".
- Totals: try calculating per-cup emissions from stage figures, and compare.

## Known gaps

- **Drawings are the stand-in shapes, by choice**, one simple shape per form.
- **Map limits.**
  - Los Santos is a dashed ring at its centre point, not its canton outlines. Those need geoBoundaries and a licence check.
  - Country and sea names show only where the whole name fits in the view.
  - Crowded stops can go unlabelled on the whole-route view (Monterrey and Manzanillo on the battery's world map). The tour names them as it passes, and the list under the map names every stop.
  - The tour ran at a steady 60 fps on the iPhone 18 Pro simulator; not yet tried on a real phone.
  - On phones the list under the map is short and scrolls.
  - The coffee's mills have no coordinates yet, so its line runs dashed from Los Santos to San José, and the list says "Location not recorded yet" for them.
  - The web build shows maps offline only in a page that loaded them first (no service worker); the phone apps always have them.
- **Differs from the design doc, on purpose:** map label positions are worked out in the app (`src/trace/maplabels.ts`), from each language's real text, not by the compiler. Bundles stay the same in both languages; the compiler stores stop positions only.
- **Bundle hashes** were checked to match between CI (Node 22) and a Mac on Node 26, with map paths in the bundles. If a hash ever differs, build the phone app on Node 22 (`.nvmrc`) so its share links match the website's bundles.
- **The web build has no service worker.** Saved traces open offline in the native apps and within a loaded web session, but not after an offline reload of the website.
- **The "?" button only shows a "comes next" message**, and so does "Add your record".
- **Permission text is English only.** `Info.plist` holds English purpose strings and there is no `es.lproj/InfoPlist.strings`, so a phone set to Spanish also sees English. Add it with Ask and Confirm, when the camera is first used.
- **Organisation names stay as written** and aren't translated. No screen shows them today; the coffee's bracketed org names (`[Beneficio]`) are only markers for fields still to source.
- **English data text was written in a Claude Code session** (`origin: claude` in `en.yaml`); a review by a fluent reader is welcome. So was the site's Spanish (`site/i18n/es-CR.json`, in usted, as the app): a native review is welcome, especially the official Spanish text of target 12.8.
- **Android has no camera permission** in its manifest yet. Also for Ask and Confirm.
- **App icon and splash are Capacitor's defaults.**
- **An origin given only as a country** (the beers' malt from Canada) is listed but not drawn on the Costa Rica map: a whole country isn't a point there, so no arrow comes in from the edge. The world map draws it as an area.
- **The possible-duplicate state on Confirm** ("2 records · possibly the same", with each record's variant) comes with Ask and Confirm. Duplicate rows across different products (the design's `duplicate` table) aren't in the schema yet.
