# infra

The AWS set-up for Trace, as code (AWS CDK, TypeScript). One domain serves everything:

| Path | What | AWS |
| --- | --- | --- |
| `/` | The web build | Private S3 bucket behind CloudFront (origin access control, security headers) |
| `/t/<id>` | Share links | A CloudFront function serves the app for any path without a file extension |
| `/api/saves` | The sync API | API Gateway (HTTP API, throttled) → Lambda (Node 22, arm64) → DynamoDB |

- **Saves table.** On-demand, with point-in-time recovery. It is kept if the stack is deleted. Rows hold an anonymous device ID, which trace and where in it, and nothing personal.
- **Sync function.** It can read and write single saves and nothing else. It validates every field, refuses to overwrite another device's save, and never returns device IDs.
- **Uploads.** Hashed files are cached for a year; `index.html` and `bundles/index.json` are never cached. Old files are kept, so a share link to an earlier version of a trace still loads that version.
- **Deploys.** GitHub Actions deploys through OpenID Connect, so no AWS keys are stored in GitHub. Only workflows on `main` of `Larkwin/sdg-trace` can assume the role, and the role can only hand off to the CDK bootstrap roles. The repository uses GitHub's immutable OIDC subjects, so tokens name it by IDs (`repo:Larkwin@263109032/sdg-trace@1475136838`); that prefix is `subjectPrefix` in `bin/app.ts`. If the role can't be assumed ("Not authorized to perform sts:AssumeRoleWithWebIdentity"), compare it with `gh api repos/Larkwin/sdg-trace/actions/oidc/customization/sub`.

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

Copy the `DeployRoleArn` output, then in GitHub go to the repository's **Settings → Secrets and variables → Actions → Variables**, and add:

| Variable | Value |
| --- | --- |
| `AWS_DEPLOY_ROLE_ARN` | the `DeployRoleArn` output |
| `AWS_REGION` | `us-east-1` |

The next push to `main` deploys, after the app and infrastructure checks pass. The run's summary shows the site address and the sync URL.

## Native builds

The phone apps call the API by its full address. Build them with the deploy's outputs:

```bash
VITE_SYNC_URL=https://<site>/api VITE_SHARE_URL=https://<site> npm run sync
```

## Day to day

| Command (in `infra/`) | Does |
| --- | --- |
| `npm test` | The Lambda's tests and the stacks' assertions |
| `npm run synth` | Synthesises the templates (needs `npm run build` in the root first for the site upload) |
| `npx cdk diff TraceStack` | What a deploy would change (needs credentials) |
| `npx cdk destroy TraceStack` | Removes the stack; the saves table is kept on purpose |

## Later

- **A custom domain.** Add an ACM certificate (in us-east-1) and a Route 53 alias. That's also when a TLS 1.2 minimum takes effect: the default `*.cloudfront.net` certificate ignores it.
- **Photo matching.** A second Lambda behind `/api/match`, holding the model key.
