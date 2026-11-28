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

## Tests

`site/site.test.ts` checks both languages have the same keys and no empty strings, every key the page uses exists, nothing is unused, and the grade words match the app. `e2e/site.spec.ts` loads `/about` in a browser: English with and without JavaScript, the route from the data, the switch to Spanish, a 320 px screen, Open reaching the app, and every figure linked to a source (with the Spanish edition in Spanish).
