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

new TraceStack(app, 'TraceStack', {
  env,
  description: 'Trace (sdg-trace): web app, sync API and saves',
  siteDir: fileURLToPath(new URL('../../dist', import.meta.url)),
  extraOrigins: (app.node.tryGetContext('extraOrigins') as string | undefined)?.split(',').filter(Boolean),
})

new GithubDeployStack(app, 'GithubDeployStack', {
  env,
  description: 'Trace: the role GitHub Actions deploys with',
  repository: 'Larkwin/sdg-trace',
  // The repository uses GitHub's immutable OIDC subjects (owner and repository IDs).
  subjectPrefix: 'repo:Larkwin@263109032/sdg-trace@1475136838',
  branch: 'main',
  existingProviderArn: app.node.tryGetContext('githubOidcProviderArn') as string | undefined,
})

Tags.of(app).add('project', 'sdg-trace')
