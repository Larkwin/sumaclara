# site

The one-page public website for Sumaclara: what it is, why it matters (sourced figures, globally and in Costa Rica), how it works, the evidence grades, SDG target 12.8, the principles, the demo records, how it stays free, and the sources. It opens in English with Español one tap away, and carries the map credit.

It is served at `sumaclara.org` once the domain is attached, and at `/about` on every host. Its Open buttons point at `/app`, which goes to `app.sumaclara.org` from the site's host and to `/` everywhere else (`infra/lib/routing.ts`; the dev and preview servers do the same).

```bash
npm run dev
```

Then open http://localhost:5173/about (the app stays at `/`).

## How it's built

| File | What it is |
| --- | --- |
| `index.html` | The page. Elements with a `data-t` key are written empty; their text comes from `i18n/`. |
| `i18n/es-CR.json`, `i18n/en.json` | Every word on the page, Spanish first, then English, as in the app. Also the links that differ by language (`href.*`), used with `data-t-href`, such as a source's Spanish edition. |
| `main.ts` | The language switch, and the parts drawn from the trace data: the battery sample's route (its bundle, its base map, and the app's own rules for stops, line styles and labels) and the count of facts by grade. |
| `site.css` | The look: paper and navy ink, with three navy bands that carry the app's grid. |
| `../tools/site-html.ts` | The Vite plugin that fills `data-t` elements with English at build time, so the page reads in full before any script runs, and answers `/about` in dev and preview. |

The build makes it a second page (`dist/site/index.html`). In production, CloudFront sends the domain's root and `/about` to it (`infra/lib/routing.ts`), and it is deployed uncached like the app's `index.html`.

## Rules it keeps

The same as the app's: the accent (`#FFC94D`) marks tappable things only; grades are words and line styles, never colours; samples are stamped.

Every outside figure links to the page it came from, next to the figure, and again in the numbered Sources section. To add one: open the source itself (not a search result or a news story about it, unless that is the only source), copy the figure and its year exactly, link it beside the figure, and add it to Sources. Say when a figure is provisional or computed from a table. A figure that changes every year carries its year.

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
| No cookies; the site's only storage is `sumaclara-language`, when tapped | `site/lang.ts` (`STORE_KEY`; tested against the policy's text in `site.test.ts`); no analytics, embeds or third-party requests; fonts and maps are bundled |

If analytics, an embed, a third-party font or anything else that stores or sends data is ever added, it needs consent first, and the policy has to change with it.

## Tests

`site/site.test.ts` checks both languages have the same keys and no empty strings, every key the page uses exists, nothing is unused, and the grade words match the app. `e2e/site.spec.ts` loads `/about` in a browser: English with and without JavaScript, the route from the data, the switch to Spanish, a 320 px screen, Open reaching the app, and every figure linked to a source (with the Spanish edition in Spanish).
