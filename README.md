# Trace (sdg-trace)

Ask about anything you buy or use. See what it is made of, where each part has been and what it took, with every fact graded and sourced. No scores, no verdicts. Hackathon entry for UN SDG target 12.8; Spanish-first, for Costa Rica.

Working title: Trace. App ID: `co.larkwin.trace`.

## Design docs

- [Product overview and design brief](https://claude.ai/artifact/7UTyfrjpwgy9mLNu4ZUqwA): the why
- [Design handoff](https://claude.ai/artifact/Lf3rn2XnsJKhY3GGSf939M): the decided UX
- [Design canvas and clickable prototype](https://claude.ai/code/artifact/701fc3e6-c205-4632-9227-3047c7cc26f4)
- [Technical design: data model and drawings](https://claude.ai/artifact/LLh1YE4CKJUWApG6LhHoR5): data model, drawings, maps, plan, and the coffee sourcing sheet

## Layout

| Path | What it is |
| --- | --- |
| `src/` | The web UI (React, TypeScript, Vite). The same build runs in the browser and inside the native apps. |
| `ios/`, `android/` | Capacitor native projects. Generated; edit only for native settings such as permissions and icons. |
| `data/` | Traces and shared records as YAML: the source of truth. |
| `tools/` | Scripts that check and compile `data/` into the bundles the app reads. |
| `site/` | The one-page public website. |

## Run it

Needs Node 22 or later.

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run check
```

`check` runs the linter, the tests and a production build. `dev` and `build` first compile `data/` into bundles in `public/bundles/`.

```bash
npm run data:check
```

`data:check` checks the YAML in `data/` and lists, per item, anything still missing. See `tools/README.md`.

## Native builds

iOS needs a Mac with Xcode. Android needs Android Studio with an SDK installed.

```bash
npm run sync
```

```bash
npm run ios
```

```bash
npm run android
```

`sync` builds the web app and copies it into both native projects. `ios` and `android` open the projects in Xcode and Android Studio, where you run them on a device or simulator.

- **iOS:** TestFlight through the existing Apple Developer account.
- **Android:** a signed release APK, shared directly. Not published on the Play Store.
