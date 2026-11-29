// The CDK app. Region comes from the environment (AWS_REGION or the profile);
// us-east-1 if none is set, which also suits a custom domain's certificate later.
import { fileURLToPath } from 'node:url'
import { App, Tags } from 'aws-cdk-lib'
import { GithubDeployStack } from '../lib/github-deploy-stack.ts'
import { TraceStack } from '../lib/trace-stack.ts'

const app = new App()
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION ?? 'us-east-1',
}

// The product's domain, registered in Route 53 in this account. Its hosted zone
// ID comes from the HOSTED_ZONE_ID variable in GitHub (or -c hostedZoneId=...);
// without it the stack serves the CloudFront address only, as before.
const DOMAIN = 'sumaclara.org'
const hostedZoneId = process.env.HOSTED_ZONE_ID || (app.node.tryGetContext('hostedZoneId') as string | undefined)

new TraceStack(app, 'TraceStack', {
  env,
  description: 'Sumaclara (sdg-trace): site, web app, sync API and saves',
  siteDir: fileURLToPath(new URL('../../dist', import.meta.url)),
  extraOrigins: (app.node.tryGetContext('extraOrigins') as string | undefined)?.split(',').filter(Boolean),
  domain: hostedZoneId ? { name: DOMAIN, hostedZoneId } : undefined,
})

new GithubDeployStack(app, 'GithubDeployStack', {
  env,
  description: 'Trace: the role GitHub Actions deploys with',
  repository: 'Larkwin/sumaclara',
  // The repository uses GitHub's immutable OIDC subjects (owner and repository IDs).
  subjectPrefix: 'repo:Larkwin@263109032/sumaclara@1475136838',
  branch: 'main',
  existingProviderArn: app.node.tryGetContext('githubOidcProviderArn') as string | undefined,
})

Tags.of(app).add('project', 'sdg-trace')
