# tools

Node scripts that turn `data/` into what the app reads. They are TypeScript, run directly by Node 22 (no build step).

```bash
npm run data:check
```

```bash
npm run data
```

`data:check` reports errors (✗), warnings (!) and each item's count of missing fields. `data` checks first, then writes one bundle per item to `public/bundles/<item>.<hash>.json` plus `index.json`, the catalogue the app searches. Vite copies them into the app. `dev` and `build` run `data` first.

## What is built

| File | Does |
| --- | --- |
| `lib/schema.ts` | The shape of every YAML file. Strict, so a misspelt key is an error. |
| `lib/load.ts` | Reads `data/`. Duplicate ids across files are errors. Claims in an item's file apply to that item only; claims in `items/shared/` apply everywhere. |
| `lib/graph.ts` | Walks one item from its root node and records every reference with its file and path. |
| `lib/check.ts` | The rules from the design doc: references resolve, no loops, samples stay separate, unknowns carry a reason, missing fields are listed, and a published real item with any missing field fails. |
| `lib/journey.ts` | Each top-level part's route, and the journey measures: distance (great-circle minimum), borders, hand-offs, share of the chain known, round trips. |
| `lib/compile.ts` | One frozen bundle per item, named by the hash of its content. |
| `lib/data.test.ts` | Normal, missing-data and failure cases. |

## Still to build

1. **translate**: machine-translate new or changed Spanish strings into `data/i18n/en.yaml`. Bundles already pick up any translation whose hash matches the current Spanish.
2. **maps**: project and simplify the two base maps, and project each route.
3. **draw**: resolve each part's drawing, list gaps, generate candidates, write the contact sheet.
4. **import**: load a database copy of the data, once editing screens need one. Not needed while the YAML in git is the source of truth.
