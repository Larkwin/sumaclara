# Google Play: listing and forms

Everything Play Console asks for, ready to paste. Spanish (Costa Rica, `es-419` in Play) and English (`en-US`, the default listing). The answers rest on what the code does, the same ground as the privacy policy (`site/README.md`, "What the policy rests on"); change them together. The App Store's fields are at the end, since most of the text is shared.

Drafted 28 November 2026. Tracker row 30.

## Files

| What | Where | Make it with |
| --- | --- | --- |
| App bundle | `dist-android/sumaclara-<version>-<code>.aab` | `npm run aab` (signed with our upload key; see `infra/README.md`, "The Android APK"). Raise `versionCode` in `android/app/build.gradle` first: Play takes each code once. |
| App icon, 512 × 512 | `brand/store/play-store-icon-512.png` | already made |
| Feature graphic, 1024 × 500 | `brand/store/play-feature-graphic-en.png`, `-es.png` | `npm run store:assets` |
| Phone screenshots, 1080 × 1920, seven per language | `dist-store/google-play/en/`, `es/` | `npm run store:assets` |
| iPhone 6.9-inch screenshots, 1320 × 2868 | `dist-store/app-store/en/`, `es/` | `npm run store:assets` |

The screenshots are the real app at phone size, in order: Ask, Confirm, Made of, Journey, What it took, How to read, Saved.

## Creating the app

- **App name:** Sumaclara. **Default language:** English (United States). **App or game:** App. **Free.**
- **Play App Signing: Google's key** (decided 29 November). Play Console generated the app signing key when the app was made (certificate SHA-256 `70:1C:55:96:00:06:0C:42:E1:3A:00:F6:5F:A0:CB:84:E4:63:E2:DB:E0:48:F9:4B:73:A4:2E:83:3D:D0:A8:66`). Our release key (`~/.config/sumaclara/`) is the **upload key**: every bundle we upload is signed with it, and Google re-signs for phones. A lost upload key can be reset by Google; the signing key is safe with Google.
- **The APK on the site** should come from Google from now on, so every copy carries the same key and updates line up: in Play Console, App bundle explorer → the version → Downloads → *Signed, universal APK*. Rename it `sumaclara-<version>-<code>.apk` and publish it with `npm run apk:publish` in `infra/`. The 1.0 (1) APK there now is signed with our key, so a phone that has it must uninstall it before installing from Play.
- **First track:** Internal testing, with the team's Google accounts.

## Main store listing

### English (en-US)

**App name** (30): Sumaclara

**Short description** (80): See what a product is made of, where it has been and what it took to make it.

**Full description:**

> Sumaclara shows what a product is made of, where each part has been, and what it took to make it.
>
> Photograph something you bought, or type its name. Sumaclara finds its trace and opens it as a drawing: the parts it is made of, and the parts those are made of, level by level, down to where the record stops.
>
> For every part:
> • Made of: what is inside, drawn as a stack of parts.
> • Journey: where it travelled, on a map, with every stop, border and hand-off.
> • What it took: distance, emissions, water, energy and land, and the labour behind it, as far as it is recorded.
>
> Every figure says how well it is known:
> • Proven: a source shows this for this exact product.
> • Company says: the company says this about its supply chain in general.
> • Typical: true for most products like this, not proven for this one.
> • Estimate: worked out from statistics or a model, not measured for this one.
> • Unknown: no public source. The trail stops here, and says so.
>
> No scores, no ratings, no good or bad. What you make of it is up to you.
>
> When we have no trace for something, you can ask for one. Only its name is sent, and we count the requests to decide what to trace next.
>
> • Saved traces open offline, and a share link opens the same trace at the same place.
> • English and Spanish, one tap apart.
> • No account, no ads, no tracking.
>
> This early version has a real trace of a cup of Tarrazú coffee, typical traces for coffee and for AA batteries, and sample traces of invented brands, stamped as samples.
>
> Made in Costa Rica for UN Sustainable Development Goal target 12.8: that people everywhere have the information they need for sustainable lifestyles.

### Español (es-419)

**Nombre** (30): Sumaclara

**Descripción breve** (80): Vea de qué está hecho un producto, por dónde pasó y qué costó hacerlo.

**Descripción completa:**

> Sumaclara muestra de qué está hecho un producto, por dónde pasó cada parte y qué costó hacerlo.
>
> Fotografíe algo que compró, o escriba su nombre. Sumaclara encuentra su rastreo y lo abre como un dibujo: las partes de las que está hecho, y las partes de esas partes, nivel por nivel, hasta donde llega el registro.
>
> Para cada parte:
> • De qué está hecho: lo que hay dentro, dibujado como una pila de partes.
> • Recorrido: por dónde viajó, en un mapa, con cada parada, frontera y traspaso.
> • Lo que costó: distancia, emisiones, agua, energía y tierra, y el trabajo detrás, hasta donde hay registro.
>
> Cada cifra dice qué tan bien se conoce:
> • Probado: una fuente lo muestra para este producto exacto.
> • La empresa dice: la empresa lo dice sobre su cadena de suministro en general.
> • Típico: es cierto para la mayoría de productos como este, sin probarse para este.
> • Estimación: calculado con estadísticas o un modelo, no medido para este.
> • Desconocido: no hay fuente pública. El rastro se detiene aquí, y lo dice.
>
> Sin puntajes, sin calificaciones, sin bueno o malo. Lo que piense de esto es decisión suya.
>
> Si no tenemos el rastreo de algo, puede pedirlo. Solo se envía el nombre, y contamos los pedidos para decidir qué rastrear después.
>
> • Los rastreos guardados se abren sin conexión, y un enlace compartido abre el mismo rastreo en el mismo lugar.
> • Español e inglés, a un toque.
> • Sin cuenta, sin anuncios, sin rastreo de usted.
>
> Esta primera versión tiene un rastreo real de una taza de café de Tarrazú, rastreos típicos del café y de las baterías AA, y rastreos de muestra de marcas inventadas, marcados como muestras.
>
> Hecha en Costa Rica para la meta 12.8 de los Objetivos de Desarrollo Sostenible de la ONU: que las personas de todo el mundo tengan la información que necesitan para estilos de vida sostenibles.

### Store settings

- **Category:** Books & Reference (or Education). **Tags:** pick the closest to reference and sustainability.
- **Contact email:** ian@larkwin.co (the privacy policy's contact). **Website:** https://sumaclara.org. **Privacy policy:** https://sumaclara.org/privacy

## App content (Policy → App content)

| Form | Answer |
| --- | --- |
| Privacy policy | https://sumaclara.org/privacy |
| Ads | No, the app has no ads. |
| Advertising ID | No. The release build asks only for internet, camera and network state; no ads or analytics library is in it. |
| Trader status | Yes, it applies: Larkwin Group Limited publishes it as part of its business, free or not. Google shows the account's trader contact details to people in the EU and UK. |
| Terms of Service | Left blank (optional); there is no terms page. |
| App access | All functionality is available without special access (no login). |
| Target audience | 13 and over; not designed for children. (Choosing under 13 brings the Families policy; the beer sample is another reason not to.) |
| Content rating | See below. |
| News app | No. |
| Government app | No. |
| Financial features | None. |
| Health | None. |
| Data safety | See below. |

### Content rating (IARC questionnaire)

- **Category:** Reference, News, or Educational.
- Violence, fear, sexuality, crude humour, gambling, profanity: **No**.
- **Alcohol, tobacco or drugs:** the beer sample traces a bottle of beer (what it's made of, where it was brewed). Answer **yes, references** if the questionnaire asks about any reference; it is informational, with no use shown and nothing promoting it. This may raise the rating a step in some regions; it doesn't change anything else.
- **Users interact or share content with each other:** No. A share link sends a trace the app already has; people can't post anything others see. Trace requests are counted, never shown.
- **Shares the user's location:** No. **Digital purchases:** No. **Unrestricted internet access:** No (the app shows only its own content).

### Data safety

General questions:

- Does the app collect or share any of the required user data types? **Yes.**
- Is all of the user data collected by your app encrypted in transit? **Yes** (HTTPS only).
- Do you provide a way for users to request that their data is deleted? **Yes**: by email, as the privacy policy says. There are no accounts, so no account-deletion link is needed.

Data types (none is **shared**: Anthropic and AWS process data for us as service providers, which Play doesn't count as sharing, and a share link is sent by the person):

| Play data type | What it is | Collected | Ephemeral | Required | Purpose |
| --- | --- | --- | --- | --- | --- |
| Photos and videos → Photos | The photo taken to recognise a product, shrunk, without location | Yes | No (Anthropic or AWS may keep it up to 30 days) | Optional | App functionality |
| Device or other IDs | The random code made on the phone at the first save | Yes | No | Optional | App functionality |
| App activity → Other user-generated content | A saved trace: which trace, where in it, when | Yes | No | Optional | App functionality |
| App activity → In-app search history | The name sent when someone asks for a trace we don't have, kept only as a count | Yes | No | Optional | Analytics |

Not collected: name, email, phone, location (the photo's location is removed before it is sent), contacts, IP addresses (no access logs are kept), crash logs, diagnostics, anything about purchases or other apps.

## App Store fields (the same text)

- **Name** (30): Sumaclara
- **Subtitle** (30): What's behind what you buy · Lo que hay detrás de su compra
- **Promotional text** (170): Photograph or search for something you buy and see what it's made of, where each part has been and what it took, with every figure marked by how well it's known. · Fotografíe o busque algo que compra y vea de qué está hecho, por dónde pasó cada parte y qué costó, con cada cifra marcada según qué tan bien se conoce.
- **Description:** the full description above, in each language.
- **Keywords** (100): supply chain,traceability,sustainability,origin,ingredients,materials,emissions,water,SDG,ethical · cadena de suministro,trazabilidad,sostenibilidad,origen,materiales,emisiones,agua,ODS,ético
- **Support URL:** https://sumaclara.org. **Privacy policy:** https://sumaclara.org/privacy
- **App Privacy:** as in `STATUS.md`, Next 5, and `ios/App/App/PrivacyInfo.xcprivacy`.
- **Age rating:** the same answers as the IARC questionnaire above (infrequent, mild references to alcohol: the beer sample).
- **Screenshots:** `dist-store/app-store/<lang>/` (6.9-inch; App Store Connect scales them for smaller iPhones).
