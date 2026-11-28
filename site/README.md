# site

The one-page public website, served at `/about` next to the app: what Trace is, why it matters, how it works, the evidence grades, SDG target 12.8, the demo records, the principles, and how it stays free. It opens in English with Español one tap away, and carries the map credit.

```bash
npm run dev
```

Then open http://localhost:5173/about (the app stays at `/`).

## How it's built

| File | What it is |
| --- | --- |
| `index.html` | The page. Elements with a `data-t` key are written empty; their text comes from `i18n/`. |
| `i18n/es-CR.json`, `i18n/en.json` | Every word on the page. Spanish first, then English, as in the app. |
| `main.ts` | The language switch, and the parts drawn from the trace data: the battery sample's route (its bundle, its base map, and the app's own rules for stops, line styles and labels) and the count of facts by grade. |
| `site.css` | The look: paper and navy ink, with three navy bands that carry the app's grid. |
| `../tools/site-html.ts` | The Vite plugin that fills `data-t` elements with English at build time, so the page reads in full before any script runs, and answers `/about` in dev and preview. |

The build makes it a second page (`dist/site/index.html`). In production, CloudFront sends `/about` to it (`infra/lib/trace-stack.ts`), and it is deployed uncached like the app's `index.html`.

## Rules it keeps

The same as the app's: the accent (`#FFC94D`) marks tappable things only; grades are words and line styles, never colours; samples are stamped. Every outside figure links to its source. Add a figure only from a source page you have opened.

## Tests

`site/site.test.ts` checks both languages have the same keys and no empty strings, every key the page uses exists, nothing is unused, and the grade words match the app. `e2e/site.spec.ts` loads `/about` in a browser: English with and without JavaScript, the route from the data, the switch to Spanish, a 320 px screen, and Open Trace reaching the app.
