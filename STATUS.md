# Status

Where the build stands, for whoever picks it up next. Updated 28 November 2026, on the `match-api` branch: photo matching, end to end (not yet deployed).

The design is in the [technical design doc](https://claude.ai/artifact/LLh1YE4CKJUWApG6LhHoR5), with the coffee sourcing sheet in its second tab. The [brief](https://claude.ai/artifact/7UTyfrjpwgy9mLNu4ZUqwA), [design handoff](https://claude.ai/artifact/Lf3rn2XnsJKhY3GGSf939M) and [prototype canvas](https://claude.ai/code/artifact/701fc3e6-c205-4632-9227-3047c7cc26f4) are the source of truth for the why and the UX.

## Done

| Area | What exists | Where |
| --- | --- | --- |
| App shell | React, TypeScript, Vite, wrapped by Capacitor 8. App ID `co.larkwin.trace`, name "Trace", portrait only. iOS uses Swift Package Manager. Look F colours, bundled fonts. Opens in English; Spanish is one tap away (Español). | `src/`, `ios/`, `android/` |
| Data | Shared registries, the ICE grid as a shared node, the Tarrazú coffee (real, `draft`, 45 fields still to source) and three samples, all `published`, with invented figures labelled "(muestra)", "(sample)" in English: the BRAND1 battery (round trip, nothing missing); the BRAND2 pineapple (missing field: its farm is named but has no location, and its water figure isn't recorded, next to explicit Unknowns); and the BRAND3 beer as two records of one product (possible duplicate: brewed in Cartago, or in Guadalajara and imported), sharing one malt node from `items/shared/cerveza.yaml`. Two category traces, real and `draft`: "Coffee, any origin" and "AA battery, any brand" (alkaline). Their structure is in place, and every figure and source is a placeholder for the research batch below; their known Unknowns (deforestation depends on the farm, origins depend on the maker) are written out. The Tarrazú cup is `kind_of` the coffee category. English for every data string of every item, in `data/i18n/en.yaml`. | `data/` |
| Data tools | Checker and compiler; category fallback (`kind_of`): an item's measures that are missing, or only a placeholder, come from its category, graded no better than Typical (a weaker grade stays weaker) and marked with where they came from. An explicit Unknown on the item wins, a category's own placeholder gives nothing, the category's sources go through the same checks, and its claim ids are kept so its English applies. Measures only, not parts. A category's step can be made anywhere (its place an explicit Unknown), and a category shows no journey counts of its own. Placeholders filled this way still count as missing, so a real item stays a draft until it has its own figure; `npm run data:strings` lists data text with no English, and a published item without full English fails the build. One bundle per item, named by content hash, plus a catalogue. Journey measures (distance, borders, hand-offs, share known, round trips) graded by their weakest input. | `tools/` |
| Trace screen | One screen for every item: depth strip, Made of (stand-in shapes per form), Journey (the route on a map, then the same stops as a list), What it took, peek card, where the record stops. An item of a product with several records says so at its top level ("2 records, possibly the same product. This one: Brewed in Costa Rica.") with a button to each other record, named by its `variant`; a saved copy keeps the names even where it can't open them. The home list shows the variant under the title, and categories last, tagged Category. Tiles say what a figure is per ("per kg") and, for one taken from a category, "From: Coffee, any origin"; the peek card explains it. | `src/trace/` |
| Maps | Two base maps drawn from Natural Earth (the world-atlas package, public domain): Costa Rica at 1:10m in Transverse Mercator on 84°W with a 50 km scale bar, and the world at 1:110m in Equal Earth centred on 160°W. `npm run maps` writes them; they're committed and ship inside the app. The compiler projects every route onto its trace's map: stop positions, great-circle lines, an arrow for a leg from beyond the Costa Rica map, and a crop of the world around the trace's stops. The app draws lines in ink (solid or dashed from the same rules as the list), markers by place precision, a cut mark after an unknown origin, labels as buttons that open the stop's card, and the lines drawing on in order. Traces saved before maps show the list alone. A wide route plays a tour the first time each part is shown in a session: the map flies along it a step at a time (short legs share a step), drawing each leg and naming the stops it reaches, then pulls back to the whole route, in about 5 to 12 seconds. Skip, tapping a stop, or choosing one in the list ends it; Replay plays it again. Which routes tour depends on the geometry alone (`src/trace/maptour.ts`): the battery's parts do, the coffee's one regional leg doesn't. No tour with reduced motion. | `data/registry/maps.yaml`, `tools/maps.ts`, `tools/lib/geo.ts`, `tools/lib/routemap.ts`, `src/maps/`, `src/trace/RouteMap.tsx` |
| Ask and Confirm | Home is Ask: a search box over the catalogue, then the list ("Or open a trace"). Search runs on the phone (`src/ask/search.ts`): titles and variants in both languages plus each item's aliases, accents and articles ignored, plurals and word starts matched; it works offline. Confirm ("Is this what you mean?") lists the matches: several records of one product together ("2 records, possibly the same product"), then the category traces that fit, outlined dashed and marked "Category · Typical", including the category a matched product is a kind of. A search with no match says "No trace for … yet" and offers Search again. Back from a trace opened there returns to Confirm. Photo matching isn't built yet. | `src/ask/`, `src/Home.tsx` |
| Photo matching | Ask has "Take a photo" (the camera on a phone; a file picker on a computer). The phone shrinks the photo to 1024 px and sends only that to `POST /api/match`. The function (`infra/lambda/match.ts`) builds the prompt from `bundles/match.json`, which the data build writes from each item's `photo` (class, a description for the model, and `must_read` brand words); asks Claude Haiku 5.5 on the Anthropic API with thinking off; and falls back to Claude Haiku 4.5 on Bedrock on a missing or refused key, rate limits, timeouts or server errors (not on a bad request). A pick counts only if its brand words were read on the label. Confirm then says "Is this what you photographed?" with what was read, or "We have no record for this brand." with the category trace for what it saw. Offline, Ask says photos need a connection and points to search. The key is only in Secrets Manager (`sdg-trace/anthropic-api-key`), read again after a 401, so replacing it needs no redeploy. Only JPEGs up to 1.5 MB are accepted, the route is throttled to 2 a second (burst 5), and the image is never stored or logged. | `infra/lambda/match.ts`, `src/ask/photo.ts`, `data/items/*` (`photo`) |
| Saving | On the phone first with a frozen copy, then sent to the server. Retry, resend when back online, Saved screen, share links `/t/<id>`, newer-version notice, offline bar. | `src/saves/`, `src/SavedScreen.tsx` |
| Backend | AWS as CDK code: S3 and CloudFront for the site, `/api` through API Gateway and Lambda to DynamoDB, and a GitHub OIDC deploy role. Live at https://d1ygma80xyigxw.cloudfront.net. | `infra/` |
| CI | Every push and pull request: lint, unit tests, build, browser tests, infra tests and synth. Pushes to `main` deploy once these pass and `AWS_DEPLOY_ROLE_ARN` is set. | `.github/workflows/ci.yml` |

**Tests, all passing locally (macOS, Node 26) and in GitHub Actions:**
- 88 unit tests (`npm test`), including where places land on the maps, how labels are placed, how a tour is planned, the pineapple's unrecorded farm, the beer records naming each other, a product with several items needing a variant on each, the category fallback's rules, and search over the real catalogue.
- 18 browser tests (`npm run e2e`): the judge's path in English, the route map and its labels, the map tour, the pineapple's missing field, the beer's two records, the coffee category, search to Confirm and back, a search with no match, a photo matched, a brand with no record, a failed check and offline photos (with the API stubbed), offline reopen with the map, the switch to Spanish, and an iPhone SE-sized screen. They run with reduced motion, except the tour's own test.
- 50 infra tests (`npm test` in `infra/`), including the photo-match checks, the match function's fallbacks and refusals, and its route, throttle, secret and IAM.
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

1. **Photo matching: deploy and check.** Built on `match-api`. After the merge deploys it: one live call through the site should be answered by Bedrock (the secret holds a random placeholder, and the answer names the model); then store the Anthropic key (`aws secretsmanager put-secret-value --secret-id sdg-trace/anthropic-api-key --secret-string file://$HOME/.config/trace/anthropic-key --region us-east-1`) and a second call should be answered by `claude-haiku-5-5`. The key used on 28 November lasts 3 hours: replace it with a longer-lived one for the demo, in a workspace with a spend limit. Then try phone photos of the demo objects, and rebuild the iOS app with `VITE_SYNC_URL` so it has the photo button. Model choice, from a head-to-head on 28 November (`infra/scripts/match-eval.ts`, 12 photos: 9 freely licensed Commons photos of real brands and objects, and 3 drawn labels for BRAND1, BRAND2 and BRAND3 "Hecha en México"):
    - Most models read the real brand ("DURACELL") and still picked the sample, even Sonnet 4.6, and two invented a "BRAND2" sticker on plain pineapples. So the honesty rule is enforced in code (`infra/lambda/match-core.ts`): a product counts only if its `mustRead` words are in the label text the model read.
    - With that check: Claude Haiku 4.5 12/12 right, labels 8/8, 0.9 s median, about $0.0019 a call; Claude Sonnet 4.6 12/12, 1.3 s, $0.0055; Nova 2 Lite 12/12 but weaker label reading (6/8), 1.2 s, $0.0003; Ministral 3 14B 11/12; Gemma 3 12B 10/12 (invented stickers); Nemotron Nano 12B VL 9/12.
    - GPT-6 Luna, Claude Haiku 5.5 and Sonnet 5.5 refused ("not available for this account"): access is pending with AWS. Re-run with `node scripts/match-eval.ts <photo dir> Haiku` once approved.
    - Haiku 5.5 on the Anthropic API (same photos and prompt): with thinking off, 12/12, labels 8/8, 0.8 s median, about $0.0002 a call (a tenth of Haiku 4.5); it picked a sample once before the brand check caught it. At low effort with thinking on, 12/12 but one answer took 11 s. Haiku 4.5 on the API matched its Bedrock run (12/12, 0.9 s).
    - Recommended: Claude Haiku 5.5 with thinking off, on the Anthropic API for now (the key held by the Lambda, in Secrets Manager), moving to Bedrock (`us.anthropic.claude-haiku-5-5`) once access is approved. Haiku 4.5 on Bedrock is the fallback that works today. Then retest on phone photos of the demo objects.
    - The runner reads the Anthropic key from `ANTHROPIC_API_KEY`; locally it is kept in `~/.config/trace/anthropic-key`, outside the repo. English permission text gets its Spanish (`es.lproj/InfoPlist.strings`) and Android gets its camera permission at the same time. Aliases are Spanish only; English search relies on titles and variants.
2. **How to read, and the one-page site.** Both carry the map credit ("Map outlines: Natural Earth"; add "Cantons: geoBoundaries" if canton outlines arrive). Until then the credit sits under each map.
3. **The research batch**, done together later without rushing (decided 28 November). Every figure from a source actually read; anything not found becomes an explicit Unknown ("no public source found yet"). Change an item's `status` to `published` only once `npm run data:check` shows 0 missing for it, and update the English for any Spanish that changes.
    - **Coffee, any origin** (9 missing): emissions and land per kg of coffee (likely Poore & Nemecek 2018, via Our World in Data); water per cup (likely the Water Footprint Network); the largest producing country and its share (ICO or FAOSTAT); a typical dose per cup (the SCA brewing guide). Once sourced, these fill the Tarrazú cup's placeholders, graded Estimate or Typical.
    - **AA battery, any brand** (9 missing): grams of manganese dioxide, zinc and steel in an alkaline AA (a maker's safety data sheet); emissions and energy per battery (a life-cycle study, such as Olivetti et al. 2011 for NEMA); the country that exports the most (HS 850610, from OEC or UN Comtrade).
    - **The Tarrazú cup** (45 missing), from the Coffee sourcing tab of the design doc.
    - Then decide whether the BRAND1 sample should point at the AA category. Its chemistry is lithium-like, so the alkaline figures may not fit it.
4. **Android**, once Android Studio is installed on the Mac: an emulator image, `npm run sync`, and the same walk as on iOS.

## Open decisions

- Which model to use for photo matching: Claude Haiku 5.5, thinking off, recommended after the head-to-head (see Next, Photo matching), to confirm; and whether to call it on the Anthropic API until Bedrock access arrives. Decided 28 November: models are used for photo matching only; the stand-in drawings stay and data text is translated by hand.
- Spanish grade words, for native review: Probado, La empresa dice, Típico, Estimación, Desconocido.
- Headline measures (currently distance, borders, emissions, water).
- Branching for levels with more than six parts (the GPU trace).
- Whether draft items appear in demo builds. Today the coffee draft is listed, marked "Borrador".
- Totals: try calculating per-cup emissions from stage figures, and compare.
- A custom domain. It brings an ACM certificate, Route 53, and the TLS 1.2 minimum.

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
- **English data text was written in a Claude Code session** (`origin: claude` in `en.yaml`); a review by a fluent reader is welcome.
- **Android has no camera permission** in its manifest yet. Also for Ask and Confirm.
- **App icon and splash are Capacitor's defaults.**
- **An origin given only as a country** (the beers' malt from Canada) is listed but not drawn on the Costa Rica map: a whole country isn't a point there, so no arrow comes in from the edge. The world map draws it as an area.
- **The category fallback covers measures, not parts.** An item with fewer parts than its category doesn't gain the category's parts.
- **The possible-duplicate state on Confirm** ("2 records · possibly the same", with each record's variant) comes with Ask and Confirm. Duplicate rows across different products (the design's `duplicate` table) aren't in the schema yet.
