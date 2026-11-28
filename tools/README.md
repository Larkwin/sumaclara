# tools

Node scripts that turn `data/` into what the app reads. None exist yet. In build order:

1. **check**: validates the YAML (references, the sample rules, missing fields, no loops).
2. **import**: reloads Postgres from the YAML.
3. **translate**: machine-translates new or changed Spanish strings into `data/i18n/`.
4. **maps**: projects and simplifies the two base maps (`cr`, `world`) into SVG.
5. **draw**: resolves every part's drawing, lists gaps, generates candidates and writes the contact sheet.
6. **compile**: writes one bundle per item (all languages, inlined SVG, calculated journey measures, projected routes), named by its content hash.

Tests for these live next to them as `*.test.ts` and run with `npm test`.
