# Releasing the phone apps

How a new version reaches phones: Android (Google Play, and the APK on the site) and iPhone (TestFlight, then the App Store). The web app needs none of this: a merge into `main` deploys it.

Both apps carry the web app inside them, built at release time. A change to the app's screens or data reaches phones only through a new version.

## Android

Google Play holds the key that phones see (Play App Signing). Our release key in `~/.config/sumaclara/` is only the **upload key**. The APK on the site comes from Google Play too, so every copy is signed alike and each can update the others.

**Automatic protection must stay off** (Play Console → App integrity). When it is on, Play adds an install check to every APK it makes, the downloadable one included, and a phone that installs it from anywhere but Google Play is sent to Play instead of opening the app (seen on 29 November with 1.0.1 (2)). It applies to builds processed after it changes, so turning it off needs a new upload.

1. **Raise the version** in `android/app/build.gradle`: `versionCode` by one (Play and phones take each code once, and only upwards) and `versionName` as people should see it (`1.0.1`, `1.1`).
2. **Build the bundle**, in the root: `npm run aab`. It builds the web app against `app.sumaclara.org`, signs the bundle with the upload key, checks the signature, and leaves `dist-android/sumaclara-<versionName>-<versionCode>.aab`.
3. **Upload it** in Play Console: Test and release → Internal testing (or the track in use) → Create new release → upload the `.aab` → Next → roll out. The warnings about a deobfuscation file and native debug symbols can be ignored (tracker #32).
4. **Download the APK Google signed**: Test and release → App bundle explorer → choose the new version → Downloads → *Signed, universal APK*. It appears once Play has processed the bundle, a few minutes after the upload.
5. **Put it on the site**, from `infra/` (needs AWS credentials for the account): `npm run apk:publish -- ~/Downloads/<that file>.apk`. The script refuses an APK not signed by Google Play, for another app, carrying Play's install check, or with a version code no higher than the one already on the site, and it reads the version from the APK itself, so the file can keep Play's name. The site links `/downloads/sumaclara.apk`, so nothing else changes.
6. **Check it**: open https://sumaclara.org/downloads/sumaclara.apk on an Android phone, install it over the previous version, and open a saved trace (saves survive an update). Note the version in `STATUS.md` and the tracker.

`npm run apk` still builds an APK signed with the upload key, for a quick test on a phone or the emulator. Don't hand those out: phones that have the Play-signed app won't take them as updates, and the publish script won't put them on the site.

The first APK on the site, 1.0 (1), was signed with our key before Play existed. A phone that has it must uninstall it once (losing its saves) before installing any later version.

## iPhone

1. **Raise the version** in Xcode (App target → General): *Version* as people should see it, *Build* by one. Or in `ios/App/App.xcodeproj/project.pbxproj`: `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION`, in both configurations.
2. **Copy the web app in**, in the root: `VITE_SYNC_URL=https://app.sumaclara.org/api VITE_SHARE_URL=https://app.sumaclara.org npm run sync`. Xcode doesn't build the web app; without this step the old one ships.
3. **Archive**: `npm run ios` opens the project; destination *Any iOS Device (arm64)*; Product → Archive. Release is signed with the "Sumaclara App Store" profile (manual signing: the team has no registered devices).
4. **Upload**: in the Organizer, Distribute App → App Store Connect → Upload. Processing takes 10 to 30 minutes; then the build is in TestFlight.
5. **TestFlight**: add the build to the internal group, or to an external group (its first build of a version goes through Beta App Review) and its public link.

## Store pictures and text

`npm run store:assets` remakes the screenshots for both stores and the Play feature graphic from the real app. The listing text and the answers to the stores' forms are in `docs/store/google-play.md`; change them with the privacy policy when what the app collects changes.
