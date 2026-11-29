# infra

The AWS set-up for Sumaclara (working title Trace), as code (AWS CDK, TypeScript). One CloudFront distribution serves everything:

| Address | What | AWS |
| --- | --- | --- |
| `sumaclara.org/` | The site's home page | Private S3 bucket behind CloudFront (origin access control, security headers) |
| `…/details` | The site's long version, on every host | The CloudFront function |
| `…/privacy` | The privacy policy, on every host | The CloudFront function |
| `www.sumaclara.org/…` | Redirects to `sumaclara.org/…` | The CloudFront function |
| `app.sumaclara.org/` | The web app | Same bucket and distribution |
| `app.sumaclara.org/t/<id>` | Share links | The CloudFront function serves the app for any path without a file extension. On the root host, `/t/<id>` redirects here. |
| `…/api/saves` | The sync API, on every host | API Gateway (HTTP API, throttled) → Lambda (Node 22, arm64) → DynamoDB |
| `…/api/match` | Photo matching | API Gateway (2 a second) → Lambda → Claude (Anthropic API, then Bedrock) |
| `…/api/requests` | Asking for a trace we don't have | API Gateway (1 a second) → Lambda → DynamoDB (counts only) |
| `…/api/pitch` | The pitch remote, until the hackathon is over: the presenter's phone sets the big screen's slide | API Gateway → Lambda → DynamoDB (one row); the key in Secrets Manager |

The CloudFront address (`*.cloudfront.net`) keeps serving the app at `/` and the site at `/about`, so builds that point at it keep working. `lib/routing.ts` holds the routing rules, and `test/routing.test.ts` checks them for every host.

- **Saves table.** On-demand, with point-in-time recovery. It is kept if the stack is deleted. Rows hold an anonymous device ID, which trace and where in it, and nothing personal.
- **Sync function.** It can read and write single saves and nothing else. It validates every field, refuses to overwrite another device's save, and never returns device IDs.
- **Requests table and function.** One row per product name asked for: a count, search or photo, the first and last day, and nothing about who asked; a row goes two years after the last ask (time to live on `expires`). The function checks the name with `lambda/request-core.ts` (refused, never cleaned), may only `UpdateItem`, and never logs the text. The table is kept if the stack is deleted.
- **Uploads.** Hashed files are cached for a year; `index.html` and `bundles/index.json` are never cached. Old files are kept, so a share link to an earlier version of a trace still loads that version.
- **Deploys.** GitHub Actions deploys through OpenID Connect, so no AWS keys are stored in GitHub. Only workflows on `main` of `Larkwin/sumaclara` (renamed from `sdg-trace` on 29 November; the role's trust names the new name, since GitHub's subject carries it) can assume the role, and the role can only hand off to the CDK bootstrap roles. The repository uses GitHub's immutable OIDC subjects, so tokens name it by IDs (`repo:Larkwin@263109032/sumaclara@1475136838`); that prefix is `subjectPrefix` in `bin/app.ts`. If the role can't be assumed ("Not authorized to perform sts:AssumeRoleWithWebIdentity"), compare it with `gh api repos/Larkwin/sumaclara/actions/oidc/customization/sub`.

## One-time set-up

Do this once, from your machine, with admin credentials for the AWS account (an SSO profile or `aws configure`). Everything after it deploys from GitHub.

```bash
cd infra && npm ci
```

```bash
npx cdk bootstrap aws://<ACCOUNT_ID>/us-east-1
```

```bash
npm run deploy:github-role
```

If the account already has a GitHub OIDC provider (another project made one), pass its ARN instead of creating a second:

```bash
npx cdk deploy GithubDeployStack -c githubOidcProviderArn=arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com
```

The stacks live in `us-east-1`. If your AWS profile defaults to another region, prefix the command with `AWS_REGION=us-east-1`, or CDK looks for the stack in the wrong region and tries to create the role again. Renaming the repository changes the subject GitHub signs its tokens with, so the role must be redeployed before the next deploy from `main` (done on 29 November, `sdg-trace` → `sumaclara`).

Copy the `DeployRoleArn` output, then in GitHub go to the repository's **Settings → Secrets and variables → Actions → Variables**, and add:

| Variable | Value |
| --- | --- |
| `AWS_DEPLOY_ROLE_ARN` | the `DeployRoleArn` output |
| `AWS_REGION` | `us-east-1` |

The next push to `main` deploys, after the app and infrastructure checks pass. The run's summary shows the site address and the sync URL.

### The domain

`sumaclara.org` is registered in Route 53 in this account, which made its hosted zone. The stack attaches the domain once it knows the zone's ID:

1. In the AWS console, open **Route 53 → Hosted zones → sumaclara.org** and copy the **Hosted zone ID** (it starts with `Z`). Or: `aws route53 list-hosted-zones-by-name --dns-name sumaclara.org --query 'HostedZones[0].Id'`.
2. In GitHub, add it as a repository variable named `HOSTED_ZONE_ID`, next to `AWS_DEPLOY_ROLE_ARN`.
3. Push to `main`. The deploy adds a certificate for `sumaclara.org`, `www.sumaclara.org` and `app.sumaclara.org`, validated through DNS records it writes in the zone. It also adds those three names to the distribution with a TLS 1.2 minimum, and creates A and AAAA alias records for each. The first deploy with the domain takes longer: about 5 minutes for the certificate, then the distribution update.

Without the variable, the stack deploys as before, with the CloudFront address only. To synthesise locally with the domain, pass `-c hostedZoneId=Z…`.

## Native builds

The phone apps call the API by its full address. Build them with the app's host, once the domain is live:

```bash
VITE_SYNC_URL=https://app.sumaclara.org/api VITE_SHARE_URL=https://app.sumaclara.org npm run sync
```

Builds made earlier against the CloudFront address (`https://<distribution>.cloudfront.net`) keep working.

### The Android APK

Android ships through Google Play and as an APK on the site; the steps for a new version are in `docs/releasing.md`. From `infra/`, `npm run apk:publish -- <apk>` puts the APK Google Play signed at `https://sumaclara.org/downloads/sumaclara.apk` (always the newest, `no-cache`) and at its own versioned address. It refuses an APK signed by another key, for another app, or no newer than the one there. The site links that newest address (under the home page's buttons, and in its footers), so a new APK needs no change to the site.

- **The upload key** is `~/.config/sumaclara/android-release.jks`, with its passwords in `android-release.properties` beside it (or the file `SUMACLARA_SIGNING` names), never in the repository. Google Play holds the key phones see; if ours is lost, Play Console can reset the upload key. Certificate SHA-256: `03:66:E6:4D:F1:A7:3D:F4:0B:62:52:EF:E8:DE:92:F5:E2:25:B6:4A:E6:31:31:5E:54:AA:D5:CE:2F:E9:B6:F3`.
- **Google Play** takes an app bundle: `npm run aab` builds `dist-android/sumaclara-<version>-<code>.aab`, signed with the upload key. `npm run apk` builds an APK with the same key, for a quick test only.
- **Bump `versionCode`** in `android/app/build.gradle` for each APK or bundle handed out.
- **Needs** JDK 21 (Homebrew's `openjdk@21` is found by itself) and the Android SDK (`ANDROID_HOME`, or `~/Library/Android/sdk`).

## Day to day

| Command (in `infra/`) | Does |
| --- | --- |
| `npm test` | The Lambda's tests and the stacks' assertions |
| `npm run synth` | Synthesises the templates (needs `npm run build` in the root first for the site upload) |
| `npx cdk diff TraceStack` | What a deploy would change (needs credentials) |
| `npm run apk:publish -- <apk>` | Puts the APK Google Play signed on the site (`docs/releasing.md`) |
| `npm run pitch:link` | The presenter's private link for the pitch remote, from the key and `../Claude outputs/pitch-notes.json`; copied to the clipboard (needs credentials) |
| `npm run requests` | What people have asked us to trace, most asked first (`-- --csv` for a spreadsheet; needs credentials) |
| `npx cdk destroy TraceStack` | Removes the stack; the saves and requests tables are kept on purpose |

## Later

- **Photo matching on Bedrock only**, once Haiku 5.5 access is approved there: the model ids at the top of `lib/trace-stack.ts`.
