# site

The public website for Sumaclara, in two pages and a privacy policy:

- **The home page** (`index.html`): short scenes, one idea each, with the drawing doing the talking. The coffee taken apart (tap a part's name to see what is known about it), following it down until the record stops, the battery's route across the Pacific drawn leg by leg from its data, how sure each fact is (three lines, five words), three sourced figures, SDG target 12.8, and Open. Its design reference is `docs/design/site-reimagined.html`.
- **In detail** (`details.html`, at `/details`): everything the home page leaves out, in full. The idea, all seven outside figures with their sources, how it works, the battery's figures and stops, the five grades with what each means and a live count of the demo records' facts by grade, SDG target 12.8 with UNEP's five principles, the principles, the demo records, who it's for, how it stays free and the EU rules behind it, and the numbered list of every source. The nav's In detail menu and the footer link to it.

Both link the Android app's open test on Google Play (`play.google.com/apps/testing/org.sumaclara.app`: join with a Google account, then install; switch to the store listing once the app is in production): under the home page's buttons, in the footers, and beside Open at the end of the details page. The APK at `/downloads/sumaclara.apk` stays up for direct installs but isn't linked (`docs/releasing.md`). Both open in English with Español one tap away, and carry the map credit.

The site is served at `sumaclara.org` once the domain is attached, and at `/about` on every host; the details page at `/details` on every host. Its Open buttons point at `/app`, which goes to `app.sumaclara.org` from the site's host and to `/` everywhere else (`infra/lib/routing.ts`; the dev and preview servers do the same).

```bash
npm run dev
```

Then open http://localhost:5173/about and http://localhost:5173/details (the app stays at `/`).

## How it's built

| File | What it is |
| --- | --- |
| `index.html`, `details.html`, `privacy.html` | The pages. Elements with a `data-t` key are written empty; their text comes from `i18n/`. |
| `i18n/es-CR.json`, `i18n/en.json` | Every word on the pages, Spanish first, then English, as in the app. Also the links that differ by language (`href.*`), used with `data-t-href`, such as a source's Spanish edition. |
| `base.ts` | What every page shares: the bundled fonts, the stylesheet, the language switch and the nav's menu (a `<details>` element, so it works without a script; the script adds Escape and closing on a tap outside). |
| `lang.ts` | The language switch: fills every `data-t` element from `i18n/`, and remembers the choice only when tapped. |
| `main.ts` | The home page: the coffee's tappable part names, the battery's route on its map with its distance and borders as counters, and the scenes playing as they come into view. |
| `details.ts` | The details page: the battery's figures and stops, and the count of facts by grade. |
| `journey.ts` | The parts drawn from the trace data, shared by both pages: the route (its bundle, its base map, and the app's own rules for stops, line styles and labels), its figures, and the grade counts. |
| `motion.ts` | Scenes play once, when first seen: `.watch` elements get `.in`, and numbers marked `data-count` count up to the figure already in the page. |
| `site.css` | The look: drafting-paper ground with navy ink, and navy sheets for the nav, the hero, the map and the 12.8 band. |
| `../tools/site-html.ts` | The Vite plugin that fills `data-t` elements with English at build time, so each page reads in full before any script runs, and answers `/about`, `/details` and `/privacy` in dev and preview. |

The build makes them extra pages (`dist/site/index.html`, `details.html`, `privacy.html`). In production, CloudFront sends the domain's root and `/about` to the home page and `/details` to the details page (`infra/lib/routing.ts`), and all three are deployed uncached like the app's `index.html`.

## Rules it keeps

- **Yellow.** The site is a marketing page, not the app, so it uses the accent (`#FFC94D`) a little more freely (decided 29 November 2026): for tappable things, and as a highlight, such as the highlighter under the figures, the five grade words, and the "Unknown" badge. Always as a fill behind navy text, or on navy. In the app it still means tappable and nothing else.
- **Grades** are still words and line styles (solid, dashed, a cut), never a colour code; there is no red, amber or green.
- **Samples are stamped**; the drawings are the app's stand-in shapes.
- **Motion.** Nothing is hidden for an animation unless `html.motion` is set, which each page's `<head>` does only when the visitor hasn't asked for reduced motion (and takes back after 3 seconds if the page's script never arrives). So the pages read in full without a script, with reduced motion, and in tests. Figures that count up are written into the page; the count only replays them.
- **Phones.** Every control is at least 44 px; nothing scrolls sideways at 320 px.

Every outside figure links to the page it came from, next to the figure, and again in the numbered Sources list on the details page. To add one: open the source itself (not a search result or a news story about it, unless that is the only source), copy the figure and its year exactly, link it beside the figure, and add it to Sources. Say when a figure is provisional or computed from a table. A figure that changes every year carries its year.

## The privacy page

`privacy.html` is the privacy policy, served at `/privacy` on every host. The App Store and Google Play link to it, and so do the app's home screen and the site's footer. It is in both languages, like the rest of the site (`pv.*` keys), and names Larkwin as the controller, with ian@larkwin.co as the contact.

### What the policy rests on

Each statement in it is true because of something in the code. Change the policy in the same commit as anything that changes one of these.

| The policy says | Because of |
| --- | --- |
| Nothing is stored on the device until you save | `src/saves/saves.ts` makes the device ID at the first send, not at load (tested in `saves.test.ts` and `e2e/privacy.spec.ts`) |
| A save sends a random code, which trace, where in it, and when | `src/saves/sync.ts` (`SavePayload`) and `infra/lambda/sync.ts` (`receivedAt`); share links never return the device ID |
| Saves are kept while the service runs; backups for 35 days | The DynamoDB table keeps point-in-time recovery (35 days) and is retained (`infra/lib/trace-stack.ts`); there is no deletion route, so deletion is by email |
| The photo is shrunk, its metadata removed, and only it is sent | `shrink()` in `src/ask/photo.ts` redraws it on a canvas (no EXIF) and `matchPhoto()` sends `{ image }` only |
| We don't store or log the photo; logs keep the product, model and time for 30 days | `infra/lambda/match.ts` logs `{ model, ms, productId, categoryId, failures }`; both log groups keep one month |
| Anthropic deletes within 30 days; not used for training; SCCs | Anthropic's Privacy Center, Commercial Terms and DPA, read on 28 November 2026 |
| On Bedrock, AWS may keep it up to 30 days for abuse detection; not shared with Anthropic | Bedrock's data protection and retention pages and the AWS Service Terms, read on 28 November 2026 |
| Asking for a trace sends only the name shown on the button; anything not product-shaped is refused | `requestText()` and `sendRequest()` in `src/ask/request.ts` send `{ text, via }`; `checkRequest()` in `infra/lambda/request-core.ts` runs in the app and again in `infra/lambda/requests.ts` |
| Requests are counts per name, nothing about who asked; deleted two years after the last ask; text never logged | `infra/lambda/requests.ts` (`dynamoRequests`, `KEEP_DAYS`, logs `{ kept, via }` or `{ refused }` only); the Requests table's time to live on `expires` and an UpdateItem-only role (`infra/lib/trace-stack.ts`) |
| No access logs | No CloudFront standard logging and no API Gateway access logs in the stack |
| No cookies; the site's only storage is `sumaclara-language`, when tapped | `site/lang.ts` (`STORE_KEY`; tested against the policy's text in `site.test.ts`); no analytics, embeds or third-party requests; fonts, maps and the logo (`/favicon.svg`) are served from the site itself |

If analytics, an embed, a third-party font or anything else that stores or sends data is ever added, it needs consent first, and the policy has to change with it.

## Tests

`site/site.test.ts` checks both languages have the same keys and no empty strings, every key the pages use exists, nothing is unused, and the grade words match the app. It also checks the structure the pages promise each other: the home page's scenes in order, each figure linked to one source, every outside link listed in the details page's sources, every details section reachable from the nav menu on each page, figures that count up written into the page, and nothing hidden for an animation outside `html.motion`.

`e2e/site.spec.ts` loads the pages in a browser: the home page in English with and without JavaScript, the route and its counters from the data, the coffee's part names, the switch to Spanish (and the details page following it), 320 and 360 px screens with 44 px nav targets, the menu, Open reaching the app, and every figure linked to a source on the details page, with the battery's figures, stops and the grade counts.
