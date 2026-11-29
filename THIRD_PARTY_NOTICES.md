# Third-party components

Sumaclara is copyright Larkwin Group Limited, all rights reserved (see `LICENSE`). It is built with the components below, each under its own licence; nothing in `LICENSE` changes their terms. Their full licence texts ship inside the web build and both phone apps as `third-party-licenses.txt` (made by `npm run notices` from `public/`; run it again after changing a dependency).

Checked 29 November 2026.

## In the app (web, iOS and Android)

| Component | Version | Licence | Copyright | Used for |
| --- | --- | --- | --- | --- |
| React, React DOM, Scheduler | 19.3.1, 0.28.0 | MIT | Meta Platforms, Inc. and affiliates | The interface |
| Capacitor core and plugins: camera, filesystem, network, share; synapse | 8.x; 1.0.4 | MIT; ISC | Drifty Co. (Ionic) | The phone apps' bridge to the camera, files, network state and sharing |
| tslib | 2.9.1 | 0BSD | Microsoft Corporation | Helpers for compiled TypeScript |
| Fraunces (`@fontsource/fraunces`) | 5.3.0 | SIL Open Font License 1.1 | The Fraunces Project Authors | Display type |
| Source Serif 4 (`@fontsource/source-serif-4`) | 5.3.1 | SIL Open Font License 1.1 | Adobe (the package's licence file names Google Inc., which distributes it) | Text type |

## In the phone apps only

| Component | Licence | Copyright |
| --- | --- | --- |
| Capacitor for Android and iOS (`@capacitor/android`, `@capacitor/ios`, capacitor-swift-pm) | MIT | Drifty Co. (Ionic) |
| ion-android-filesystem, ion-android-camera, ion-ios-filesystem, ion-ios-camera | MIT | Ionic |
| AndroidX (AppCompat, Core, Core KTX, Core SplashScreen, CoordinatorLayout, ExifInterface), Material Components for Android | Apache-2.0 | The Android Open Source Project |
| Gson | Apache-2.0 | Google Inc. |
| kotlinx.coroutines | Apache-2.0 | JetBrains s.r.o. and contributors |

## Data

| Data | Licence | Used for |
| --- | --- | --- |
| [Natural Earth](https://www.naturalearthdata.com) map outlines, through the `world-atlas` package (ISC, Mike Bostock) | Public domain | The base maps in `src/maps/`, drawn by `npm run maps`; credited on every map |
| Figures and facts in the traces and on the site | Facts belong to no one; each is credited to its source in the data and on screen | The sources' own text and documents remain their publishers' |

## On the server and in the tools

Not distributed to anyone, each under its own licence: the Anthropic TypeScript SDK (Apache-2.0) in the photo-matching function; the AWS SDK for JavaScript and the AWS CDK (Apache-2.0) for the backend; and the build and test tools in `devDependencies` (Vite, TypeScript, Vitest, Playwright, zod, d3-geo, topojson and others).

## Services

Photo matching sends photos to Claude (Anthropic) and, as a fallback, Claude on Amazon Bedrock; the app is hosted on Amazon Web Services. They are services under their providers' terms, not components of the software; the privacy policy (`site/privacy.html`) says what they receive.
