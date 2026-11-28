# Sumaclara icon assets

Every file here is drawn from the mark in `public/favicon.svg`. Its shapes and colours are unchanged; it is only re-framed for each platform. `preview.png` shows the set.

The `ios/`, `android/` and `public/` folders mirror the repository's own paths, so installing is one copy from the repository root:

```sh
cp -R icon-assets/ios icon-assets/android icon-assets/public .
npm run sync
```

Nothing in the repository was changed to make this folder.

## What the copy replaces

| Path | Files | Replaces |
|---|---|---|
| `ios/App/App/Assets.xcassets/AppIcon.appiconset/` | `AppIcon-512@2x.png`, 1024 px, no alpha | Capacitor's default icon. Same file name, so `Contents.json` stays as it is. This is also the icon the App Store shows. |
| `ios/App/App/Assets.xcassets/Splash.imageset/` | three 2732 px splash images | Capacitor's default splash |
| `android/app/src/main/res/mipmap-*/` | `ic_launcher`, `ic_launcher_round`, `ic_launcher_foreground` at five densities | Capacitor's defaults |
| `android/app/src/main/res/mipmap-*/` | `ic_launcher_monochrome` at five densities | New: the themed icon on Android 13 and later |
| `android/app/src/main/res/mipmap-anydpi-v26/` | `ic_launcher.xml`, `ic_launcher_round.xml` | The same two files, with one `<monochrome>` line added |
| `android/app/src/main/res/values/` | `ic_launcher_background.xml` | Background colour changes from `#FFFFFF` to `#0E2A47` |
| `android/app/src/main/res/drawable*/` | `splash.png` at the 11 sizes already there | Capacitor's default splash |
| `public/` | `favicon.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png`, `manifest.webmanifest`, `og-image.png`, `og-image-es.png` | Nothing. All new; `favicon.svg` is untouched. |

## Two edits the copy does not make

The web files do nothing until the pages point at them.

In `index.html` and `site/index.html`, beside the existing favicon line:

```html
<link rel="icon" href="/favicon.ico" sizes="48x48" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="manifest" href="/manifest.webmanifest" />
```

In `site/index.html`, beside the other `og:` tags (the site has a title and description for link previews but no image yet):

```html
<meta property="og:image" content="https://sumaclara.org/og-image.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
```

`og-image-es.png` is the same card in Spanish. The headline and the line above it are `hero.title` and `hero.eyebrow` from `site/i18n`.

## Not installed by the copy

- `store/app-store-icon-1024.png` and `store/play-store-icon-512.png`: for store listings and anywhere else a plain square icon is asked for.
- `logo/`: the mark on its own (for navy, for paper, and in one colour) and the mark beside the word Sumaclara, as transparent PNGs for the deck and the video. The word is set in Fraunces at the masthead's proportions.
- `source/`: the SVG artwork each PNG was rendered from.

## Notes

- **Sizing.** Full-bleed icons show the mark at 85% of its favicon size, which keeps it inside the safe area of a maskable web icon (it reaches 37% of the width from the centre; the limit is 40%). The Android adaptive layers show it at 60%, inside the 66 dp safe circle (it reaches 28 dp of 33).
- **`favicon.ico` is a fallback.** Browsers that read SVG keep using `favicon.svg`. At 16 px the mark is close to its limit.
- **Android 12 and later** draw their own splash: the launcher icon on the window background. The `splash.png` files are what older versions show. Android stretches them to the screen, as it did the defaults.
- **No dark or tinted iOS variants.** The icon is already dark, and iOS derives both from it.
- **No Play Store feature graphic,** since STATUS.md says Android ships as an APK.
