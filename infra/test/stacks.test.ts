import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { App } from 'aws-cdk-lib'
import { Annotations, Match, Template } from 'aws-cdk-lib/assertions'
import { describe, expect, it } from 'vitest'
import { GithubDeployStack } from '../lib/github-deploy-stack.ts'
import { TraceStack } from '../lib/trace-stack.ts'

function fakeSite(): string {
  const dir = mkdtempSync(join(tmpdir(), 'site-'))
  mkdirSync(join(dir, 'assets'))
  mkdirSync(join(dir, 'bundles'))
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Trace</title>')
  writeFileSync(join(dir, 'assets', 'index-abc123.js'), 'console.log(1)')
  writeFileSync(join(dir, 'bundles', 'index.json'), '[]')
  writeFileSync(join(dir, 'bundles', 'match.json'), '{"products":[],"categories":[]}')
  writeFileSync(join(dir, 'bundles', 'bateria-marca-aa.6cde69bc7c61.json'), '{}')
  return dir
}

const env = { account: '123456789012', region: 'us-east-1' }
const app = new App()
const stack = new TraceStack(app, 'TraceStack', { env, siteDir: fakeSite() })
const template = Template.fromStack(stack)

describe('saves table', () => {
  it('is on demand, with point-in-time recovery, kept if the stack is deleted', () => {
    template.hasResource('AWS::DynamoDB::GlobalTable', {
      DeletionPolicy: 'Retain',
      Properties: Match.objectLike({
        BillingMode: 'PAY_PER_REQUEST',
        KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }],
        Replicas: [Match.objectLike({ PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true } })],
      }),
    })
  })
})

describe('sync function', () => {
  it('runs on Node 22, arm64, with the table name', () => {
    template.hasResourceProperties('AWS::Lambda::Function', {
      Runtime: 'nodejs22.x',
      Architectures: ['arm64'],
      Environment: { Variables: { TABLE_NAME: Match.anyValue() } },
    })
  })

  it('may only read and write single saves', () => {
    const policies = template.findResources('AWS::IAM::Policy')
    const actions = Object.values(policies).flatMap((p) =>
      (p.Properties.PolicyDocument.Statement as { Action: string | string[] }[]).flatMap((s) => s.Action),
    )
    const dynamo = actions.filter((a) => a.startsWith('dynamodb:'))
    expect(dynamo.sort()).toEqual(['dynamodb:GetItem', 'dynamodb:PutItem'])
  })
})

describe('sync API', () => {
  it('has exactly the three routes the app calls, and their CORS preflights', () => {
    const keys = Object.values(template.findResources('AWS::ApiGatewayV2::Route')).map((r) => r.Properties.RouteKey)
    expect(keys.sort()).toEqual([
      'GET /api/saves/{id}',
      'OPTIONS /api/match',
      'OPTIONS /api/saves',
      'OPTIONS /api/saves/{id}',
      'POST /api/match',
      'POST /api/saves',
    ])
  })

  it('is throttled', () => {
    template.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      StageName: '$default',
      DefaultRouteSettings: { ThrottlingRateLimit: 20, ThrottlingBurstLimit: 40 },
    })
  })

  // API Gateway's own CORS refuses capacitor://localhost ("Invalid format for
  // origin"), so the function answers CORS and the API has none of its own.
  it('allows the native apps by origin, in the function', () => {
    const apis = Object.values(template.findResources('AWS::ApiGatewayV2::Api'))
    expect(apis.every((a) => a.Properties.CorsConfiguration === undefined)).toBe(true)
    template.hasResourceProperties('AWS::Lambda::Function', {
      Environment: { Variables: Match.objectLike({ ALLOWED_ORIGINS: 'capacitor://localhost,https://localhost' }) },
    })
  })
})

describe('photo matching', () => {
  it('throttles the match route far below the rest of the API', () => {
    template.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      RouteSettings: { 'POST /api/match': { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 } },
    })
  })

  it('keeps the Anthropic key in Secrets Manager, never in the template', () => {
    const secrets = Object.values(template.findResources('AWS::SecretsManager::Secret')).map((r) => r.Properties)
    expect(secrets).toHaveLength(1)
    expect(secrets[0].Name).toBe('sdg-trace/anthropic-api-key')
    expect(secrets[0].SecretString).toBeUndefined()
    expect(JSON.stringify(template.toJSON())).not.toMatch(/sk-ant-/)
    template.hasResourceProperties('AWS::Lambda::Function', {
      Environment: { Variables: Match.objectLike({ ANTHROPIC_MODEL: 'claude-haiku-5-5', KEY_SECRET_ID: Match.anyValue(), BEDROCK_MODEL: 'us.anthropic.claude-haiku-4-5-20251001-v1:0' }) },
    })
  })

  it('may call Claude Haiku 4.5 and 5.5 on Bedrock through the US profile, and nothing else there', () => {
    const statements = Object.values(template.findResources('AWS::IAM::Policy')).flatMap(
      (p) => p.Properties.PolicyDocument.Statement as { Action: string | string[]; Resource: unknown }[],
    )
    const bedrock = statements.filter((s) => [s.Action].flat().some((a) => a.startsWith('bedrock:')))
    expect(bedrock).toHaveLength(1)
    expect(bedrock[0].Action).toBe('bedrock:InvokeModel')
    const resources = JSON.stringify(bedrock[0].Resource)
    for (const m of ['anthropic.claude-haiku-4-5-20251001-v1:0', 'anthropic.claude-haiku-5-5']) {
      expect(resources).toContain(`inference-profile/us.${m}`)
      for (const r of ['us-east-1', 'us-east-2', 'us-west-2']) expect(resources).toContain(`arn:aws:bedrock:${r}::foundation-model/${m}`)
    }
    expect(resources).not.toContain('*')
  })

  it('may read only the product list from the site bucket', () => {
    const statements = Object.values(template.findResources('AWS::IAM::Policy')).flatMap(
      (p) => p.Properties.PolicyDocument.Statement as { Action: string | string[]; Resource: unknown }[],
    )
    const s3 = statements.filter((s) => [s.Action].flat().some((a) => a.startsWith('s3:Get')) && JSON.stringify(s.Resource).includes('match.json'))
    expect(s3).toHaveLength(1)
  })
})

describe('web hosting', () => {
  it('keeps the bucket private and HTTPS-only', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    })
    template.hasResourceProperties('AWS::S3::BucketPolicy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({ Effect: 'Deny', Condition: { Bool: { 'aws:SecureTransport': 'false' } } }),
        ]),
      },
    })
  })

  it('serves /api/* uncached from the API, and app routes through the SPA function', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultRootObject: 'index.html',
        DefaultCacheBehavior: Match.objectLike({
          ViewerProtocolPolicy: 'redirect-to-https',
          FunctionAssociations: [Match.objectLike({ EventType: 'viewer-request' })],
        }),
        CacheBehaviors: [
          Match.objectLike({
            PathPattern: '/api/*',
            // Managed policy: CachingDisabled.
            CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
            AllowedMethods: Match.arrayWith(['GET', 'POST']),
          }),
        ],
      }),
    })
  })

  it('sends app routes such as /t/<id> to index.html, and leaves files alone', () => {
    const fn = Object.values(template.findResources('AWS::CloudFront::Function'))[0]
    const code = fn.Properties.FunctionCode as string
    const handler = new Function(`${code}; return handler`)() as (e: { request: { uri: string } }) => { uri: string }
    expect(handler({ request: { uri: '/t/5d2c1b0a-9f8e-4d7c-b6a5-443322110099' } }).uri).toBe('/index.html')
    expect(handler({ request: { uri: '/' } }).uri).toBe('/index.html')
    expect(handler({ request: { uri: '/bundles/index.json' } }).uri).toBe('/bundles/index.json')
  })

  it('uploads hashed files for a year and entry points uncached, keeping old versions', () => {
    const deployments = Object.values(template.findResources('Custom::CDKBucketDeployment')).map((d) => d.Properties)
    expect(deployments).toHaveLength(2)
    expect(deployments.map((d) => d.SystemMetadata['cache-control']).sort()).toEqual([
      'no-cache',
      'public, max-age=31536000, immutable',
    ])
    expect(deployments.every((d) => d.Prune === false)).toBe(true)
    const entry = deployments.find((d) => d.SystemMetadata['cache-control'] === 'no-cache')!
    expect(entry.DistributionPaths).toEqual(['/index.html', '/bundles/index.json', '/bundles/match.json'])
  })

  it('warns and skips the upload when there is no web build', () => {
    const bare = new TraceStack(new App(), 'Bare', { env, siteDir: '/nowhere' })
    Annotations.fromStack(bare).hasWarning('*', Match.stringLikeRegexp('No web build found'))
    expect(Object.keys(Template.fromStack(bare).findResources('Custom::CDKBucketDeployment'))).toHaveLength(0)
  })
})

describe('GitHub deploy role', () => {
  const gh = Template.fromStack(
    new GithubDeployStack(new App(), 'Gh', {
      env,
      repository: 'Larkwin/sdg-trace',
      subjectPrefix: 'repo:Larkwin@263109032/sdg-trace@1475136838',
      branch: 'main',
    }),
  )

  // The repository uses GitHub's immutable OIDC subjects (owner and repository
  // IDs), so a renamed or recreated repository with the same name can't match.
  it('trusts only this repository main branch, through OIDC', () => {
    gh.hasResourceProperties('AWS::IAM::Role', {
      AssumeRolePolicyDocument: {
        Statement: [
          Match.objectLike({
            Action: 'sts:AssumeRoleWithWebIdentity',
            Condition: {
              StringEquals: {
                'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
                'token.actions.githubusercontent.com:sub': 'repo:Larkwin@263109032/sdg-trace@1475136838:ref:refs/heads/main',
              },
            },
          }),
        ],
      },
    })
  })

  it('can only hand off to the CDK bootstrap roles', () => {
    const policies = Object.values(gh.findResources('AWS::IAM::Policy'))
    expect(policies).toHaveLength(1)
    const statements = policies[0].Properties.PolicyDocument.Statement as { Action: string; Resource: unknown }[]
    expect(statements).toHaveLength(1)
    expect(statements[0].Action).toBe('sts:AssumeRole')
    expect(JSON.stringify(statements[0].Resource)).toContain(':iam::123456789012:role/cdk-hnb659fds-*-123456789012-us-east-1')
  })

  it('reuses an existing OIDC provider when given one', () => {
    const reuse = Template.fromStack(
      new GithubDeployStack(new App(), 'Gh2', {
        env,
        repository: 'Larkwin/sdg-trace',
        subjectPrefix: 'repo:Larkwin@263109032/sdg-trace@1475136838',
        branch: 'main',
        existingProviderArn: 'arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com',
      }),
    )
    expect(Object.keys(reuse.findResources('Custom::AWSCDKOpenIdConnectProvider'))).toHaveLength(0)
  })
})
