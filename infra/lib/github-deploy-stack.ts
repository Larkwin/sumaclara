// The role GitHub Actions assumes to deploy, through OpenID Connect: no AWS
// keys stored in GitHub. Only workflows on this repository's main branch can
// assume it, and it can only hand off to the CDK bootstrap roles.
// Deploy once, by hand, with admin credentials: npm run deploy:github-role
import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib'
import * as iam from 'aws-cdk-lib/aws-iam'
import type { Construct } from 'constructs'

export interface GithubDeployStackProps extends StackProps {
  /** owner/name */
  repository: string
  /**
   * How GitHub names the repository in its OIDC tokens: `sub_claim_prefix` from
   * `gh api repos/<owner>/<name>/actions/oidc/customization/sub`. With immutable
   * subjects on, it carries the owner and repository IDs
   * (`repo:<owner>@<owner id>/<name>@<repo id>`); without, `repo:<owner>/<name>`.
   */
  subjectPrefix: string
  branch: string
  /** An account can hold one GitHub OIDC provider; pass its ARN if it already exists. */
  existingProviderArn?: string
}

export class GithubDeployStack extends Stack {
  constructor(scope: Construct, id: string, props: GithubDeployStackProps) {
    super(scope, id, props)

    const provider = props.existingProviderArn
      ? iam.OpenIdConnectProvider.fromOpenIdConnectProviderArn(this, 'GitHub', props.existingProviderArn)
      : new iam.OpenIdConnectProvider(this, 'GitHub', {
          url: 'https://token.actions.githubusercontent.com',
          clientIds: ['sts.amazonaws.com'],
        })

    const role = new iam.Role(this, 'DeployRole', {
      roleName: 'sdg-trace-github-deploy',
      description: `Deploys Trace from ${props.repository}@${props.branch}`,
      maxSessionDuration: Duration.hours(1),
      assumedBy: new iam.WebIdentityPrincipal(provider.openIdConnectProviderArn, {
        StringEquals: {
          'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
          'token.actions.githubusercontent.com:sub': `${props.subjectPrefix}:ref:refs/heads/${props.branch}`,
        },
      }),
    })

    // CDK deploys through its bootstrap roles; this role may only assume those.
    role.addToPolicy(
      new iam.PolicyStatement({
        actions: ['sts:AssumeRole'],
        resources: [`arn:${this.partition}:iam::${this.account}:role/cdk-hnb659fds-*-${this.account}-${this.region}`],
      }),
    )

    new CfnOutput(this, 'DeployRoleArn', {
      value: role.roleArn,
      description: 'Set as the AWS_DEPLOY_ROLE_ARN variable in GitHub',
    })
  }
}
