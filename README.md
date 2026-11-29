# Sumaclara (sdg-trace)

Ask about anything you buy or use. See what it is made of, where each part has been and what it took, with every fact graded and sourced. No scores, no verdicts. Hackathon entry for UN SDG target 12.8, for Costa Rica. Opens in English, with Spanish one tap away.

Name: Sumaclara (first called Trace). The site is at https://sumaclara.org and the app at https://app.sumaclara.org. App ID: `org.sumaclara.app` (iOS and Android). Where the build stands and what comes next: [STATUS.md](STATUS.md).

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
| `site/` | The public website: a short home page at `/about` (and the domain's root), its long version at `/details`, and the privacy policy. See `site/README.md`. |
| `infra/` | The AWS set-up as code (CDK): hosting, the sync API, the saves table, the GitHub deploy role. See `infra/README.md`. |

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

## Saving and sync

A save is written to the phone first, with a frozen copy of the trace it was made from, so saved traces open offline and stay as they were seen. Then it is sent to the sync server under an anonymous device ID. If that fails, the Saved screen says so and offers Retry, and waiting saves are sent again when the connection comes back.

| Setting | What it does | If unset |
| --- | --- | --- |
| `VITE_SYNC_URL` | The sync server. It takes `POST /saves` and `GET /saves/{id}` (see `src/saves/sync.ts`). | Saves stay on the phone; Share is unavailable. |
| `VITE_SHARE_URL` | The public address of the web build, for share links (`/t/{save id}`). | The web build uses its own address; the native apps can't share. |

For local work, run the stand-in server and point the app at it:

```bash
npm run sync:dev
```

```bash
VITE_SYNC_URL=http://127.0.0.1:4175 npm run dev
```

## Tests

`npm test` runs the unit tests: data checks, the compiler, the trace view model, the save service. `npm run e2e` runs the judge's path in a browser against a production build and the stand-in sync server:

- open the battery sample, go a level down, save it, and reopen it from Saved at the same place
- a share link opens the same trace at the same place
- missing data: the coffee draft shows "Sin registrar todavía" for gaps and "Desconocido" for unknowns
- failure: a save made while the server is down shows the failure, and Retry sends it
- offline: a saved trace opens from the phone, and the save is sent once the connection is back

```bash
npm run e2e
```

On a new machine, run `npx playwright install chromium` once first.

## Deploying

Pushes to `main` deploy to AWS from GitHub Actions once the checks pass. The one-time set-up (CDK bootstrap, the GitHub deploy role, two repository variables) is in `infra/README.md`. Pull requests run the same checks without deploying.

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

- **iOS:** TestFlight, then the App Store.
- **Android:** Google Play (open testing since 29 November: anyone can join), and a signed APK on the site.

The steps for a new version of either are in `docs/releasing.md`.

## Licence

Copyright (c) 2026 Larkwin Group Limited. All rights reserved. The repository is public so Sumaclara can be read and evaluated; `LICENSE` says what that permits. "Sumaclara" and its mark are trademarks of Larkwin Group Limited.

Third-party components keep their own licences: `THIRD_PARTY_NOTICES.md` lists them, and their full texts ship in the app as `third-party-licenses.txt` (`npm run notices`).
