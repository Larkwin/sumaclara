# data

The source of truth for every trace in v1. YAML in git, checked and compiled by `tools/`, then loaded into Postgres as a copy.

| Folder | Holds |
| --- | --- |
| `items/` | One file per trace (`cafe-tarrazu-taza.yaml`, `bateria-muestra.yaml`). Shared nodes, such as ICE grid electricity, live in `items/shared/`. |
| `registry/` | Records written once and used by every trace: places, organisations, sources, measure types, contexts (a place plus a commodity), and `maps.yaml`: each base map's projection, frame and labels. `npm run maps` draws them into `src/maps/`. |
| `i18n/` | `en.yaml`: English for every data string, keyed by where the string sits, with a hash of the Spanish it translates. When the Spanish changes, the English drops out until it is updated. `npm run data:strings` lists what needs English; written by hand, no translation job. |
| `drawings/` | Empty: drawings are hand-drawn in the app (`src/trace/glyphs.tsx`), and there is no generation job. |

Run `npm run data:check` after any edit. Rules the checker enforces are in the design doc, under "The recommended model in detail". The ones to keep in mind while writing:

- Quote any value with a comma or a bracket inside `{ … }` on one line. Otherwise YAML splits it or reads it as a list.
- Claims written in an item's file apply to that item only. Facts several traces share go in `items/shared/`.

- Write text in Costa Rican Spanish, then add its English to `i18n/en.yaml` (`npm run data:strings` prints the keys and hashes). The app opens in English, and a published item without full English fails the build.
- Every fact is a claim with one of five grades: `documented`, `disclosed`, `typical`, `modelled`, `unknown`.
- A claim needs a source unless its grade is `unknown`, in which case it needs a reason.
- Bracketed placeholders such as `[Mill name]` count as missing fields. A published real item with one fails the build.
- Every node has a `form` (liquid, powder, grains, container, energy, sheet, solid, cell, fruit, gas, service, other), which gives it the generic drawing for that form. When that drawing would mislead, name a library drawing with `drawing:` (coffee-beans, granules, briquettes, bottle, box, bag, can, pineapple, shoot, hop-cone, flame): coffee beans are `grains`, but fertiliser isn't beans. A thing with no fitting drawing needs one drawn in `src/trace/glyphs.tsx` and added to the list in `tools/lib/schema.ts` and `src/bundle/types.ts`.
- Sample items use invented companies only (BRAND1, BRAND2, BRAND3, REFINERY1, PROCESSOR1). A real item must never reach a fictional record.
