# brand/

The Sumaclara mark, in the forms the app, the site and the pitch need. Everything is drawn from the mark in `public/favicon.svg`: same shapes, same colours, only re-framed.

## What is here

| Folder | Files | For |
|---|---|---|
| `source/` | `icon-square.svg` | Full-bleed square. Rendered to the iOS icon, the Apple touch icon, the maskable web icons and the store icons. |
| | `icon-adaptive-foreground.svg`, `icon-adaptive-monochrome.svg` | Android's adaptive layers on the 108 dp canvas: full colour, and one colour for themed icons (Android 13 and later). |
| | `icon-legacy-square.svg`, `icon-legacy-round.svg` | Android launchers for API 24 and 25. |
| | `mark-on-navy.svg`, `mark-on-paper.svg`, `mark-one-colour-white.svg`, `mark-one-colour-navy.svg` | The mark with no tile behind it. |
| `logo/` | `mark-*.png`, `lockup-on-navy.png`, `lockup-on-paper.png` | Transparent PNGs for slides and video. The lockups set "Sumaclara" in Fraunces at the masthead's proportions. |
| `store/` | `app-store-icon-1024.png`, `play-store-icon-512.png` | Store listings, and anywhere else that asks for a plain square icon. |
| `share/` | `og-image-es.png` | The link-preview card in Spanish. The English one is `public/og-image.png`. Its words are `hero.title` and `hero.eyebrow` from `site/i18n`. |

## Where the rendered files live

- iOS: `ios/App/App/Assets.xcassets/AppIcon.appiconset/` (one 1024 px icon, no alpha) and `Splash.imageset/`.
- Android: `android/app/src/main/res/mipmap-*/` (launcher, round, foreground, monochrome), `values/ic_launcher_background.xml` (the navy behind the foreground) and `drawable*/splash.png`.
- Web: `public/favicon.ico`, `apple-touch-icon.png`, `icon-*.png`, `manifest.webmanifest`, `og-image.png`.

## Sizing

- Full-bleed icons show the mark at 85% of its favicon size. It reaches 37% of the width from the centre; a maskable web icon allows 40%.
- The Android adaptive layers show it at 60%. It reaches 28 dp from the centre; the safe circle is 33 dp.
- Splash screens show the mark alone on navy: 17% of the side on iOS (the square is cropped to the phone), 36% of the short side on Android.

## If the mark changes

Redraw `public/favicon.svg`, apply the same change to the SVGs in `source/`, and render each to the sizes above. Files in `public/` other than the entry points are served with a one-year immutable cache (`infra/lib/trace-stack.ts`), so a changed icon or preview card needs a new file name to reach people who already have the old one.
