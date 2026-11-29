// Everything the live app needs, behind one CloudFront distribution:
//
//   https://<site>/            the web build, from a private S3 bucket through CloudFront
//   https://<site>/t/<id>      share links: any path without a file extension serves the app
//   https://<site>/about       the site's home page (site/index.html in the build)
//   https://<site>/details     its long version (site/details.html)
//   https://<site>/privacy     its privacy policy (site/privacy.html)
//   https://<site>/api/*       the API: saves (API Gateway → Lambda → DynamoDB),
//                              photo matching (API Gateway → Lambda → Claude), and
//                              requests for traces we don't have (→ Lambda → DynamoDB),
//                              and the pitch remote until the hackathon is over
//
// With a domain (sumaclara.org), the same distribution also answers the domain:
// the site at its root, the app at app.<domain>, www redirected to the root.
// lib/routing.ts has the rules; the CloudFront address keeps working as above.
//
// The web build calls /api on its own origin, so it needs no CORS. The native
// apps call the full URL and are allowed by origin (capacitor://localhost,
// https://localhost). The sync function answers CORS itself: API Gateway's CORS
// settings refuse the capacitor:// scheme.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Annotations, CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib'
import { Certificate, CertificateValidation } from 'aws-cdk-lib/aws-certificatemanager'
import { CfnStage, HttpApi, HttpMethod, HttpStage } from 'aws-cdk-lib/aws-apigatewayv2'
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations'
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront'
import { HttpOrigin, S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins'
import { AttributeType, Billing, TableV2 } from 'aws-cdk-lib/aws-dynamodb'
import { PolicyStatement } from 'aws-cdk-lib/aws-iam'
import { Architecture, Runtime } from 'aws-cdk-lib/aws-lambda'
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs'
import { AaaaRecord, ARecord, HostedZone, RecordTarget } from 'aws-cdk-lib/aws-route53'
import { CloudFrontTarget } from 'aws-cdk-lib/aws-route53-targets'
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs'
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3'
import { BucketDeployment, CacheControl, Source } from 'aws-cdk-lib/aws-s3-deployment'
import { Secret } from 'aws-cdk-lib/aws-secretsmanager'
import type { Construct } from 'constructs'
import { routingCode } from './routing.ts'

export interface TraceStackProps extends StackProps {
  /** The built web app (npm run build). Skipped with a warning if missing. */
  siteDir?: string
  /** Extra origins allowed to call the API directly, such as a dev server. */
  extraOrigins?: string[]
  /**
   * The product's domain, in a Route 53 hosted zone of this account. Adds a
   * certificate (validated through the zone), the domain, www and app host names
   * on the distribution, and their alias records. Without it, only the
   * CloudFront address serves.
   */
  domain?: { name: string; hostedZoneId: string }
}

// Files that change in place with every build: uploaded uncached, after the rest,
// and invalidated on each deploy. The app, the site's four pages, the catalogue
// of traces, and the product list photos are matched against.
const ENTRY_POINTS = ['index.html', 'site/index.html', 'site/details.html', 'site/privacy.html', 'site/pitch.html', 'bundles/index.json', 'bundles/match.json']

// The origins Capacitor serves the native apps from.
const NATIVE_ORIGINS = ['capacitor://localhost', 'https://localhost']

// Photo matching: Claude on the Anthropic API first, then on Bedrock. Moving to
// Bedrock only is a matter of these ids (Haiku 5.5 is allowed there already).
const MATCH_ANTHROPIC_MODEL = 'claude-haiku-5-5'
const MATCH_BEDROCK_PROFILE = 'us.anthropic.claude-haiku-4-5-20251001-v1:0'
const BEDROCK_MODELS = ['anthropic.claude-haiku-4-5-20251001-v1:0', 'anthropic.claude-haiku-5-5']
// A us. inference profile routes to any of these regions.
const BEDROCK_US_REGIONS = ['us-east-1', 'us-east-2', 'us-west-2']

export class TraceStack extends Stack {
  constructor(scope: Construct, id: string, props: TraceStackProps = {}) {
    super(scope, id, props)

    // Saves: one row per save id. No personal data.
    const table = new TableV2(this, 'Saves', {
      partitionKey: { name: 'id', type: AttributeType.STRING },
      billing: Billing.onDemand(),
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      removalPolicy: RemovalPolicy.RETAIN,
      globalSecondaryIndexes: [
        {
          indexName: 'byDevice',
          partitionKey: { name: 'deviceId', type: AttributeType.STRING },
          sortKey: { name: 'savedAt', type: AttributeType.STRING },
        },
      ],
    })

    const syncFn = new NodejsFunction(this, 'Sync', {
      entry: fileURLToPath(new URL('../lambda/sync.ts', import.meta.url)),
      handler: 'handler',
      runtime: Runtime.NODEJS_22_X,
      architecture: Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(5),
      environment: {
        TABLE_NAME: table.tableName,
        // The function answers CORS: API Gateway's CORS refuses capacitor://localhost.
        ALLOWED_ORIGINS: [...NATIVE_ORIGINS, ...(props.extraOrigins ?? [])].join(','),
      },
      logGroup: new LogGroup(this, 'SyncLogs', {
        retention: RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      bundling: {
        format: OutputFormat.ESM,
        minify: true,
        sourceMap: true,
        target: 'node22',
        // The Lambda runtime provides the AWS SDK.
        externalModules: ['@aws-sdk/*'],
      },
    })
    // Least privilege: read one save, write one save.
    table.grant(syncFn, 'dynamodb:GetItem', 'dynamodb:PutItem')

    const api = new HttpApi(this, 'Api', {
      description: 'Trace sync API',
      createDefaultStage: false,
    })
    const stage = new HttpStage(this, 'ApiStage', {
      httpApi: api,
      stageName: '$default',
      autoDeploy: true,
      // A small app: generous for people, tight for anything scripted.
      throttle: { rateLimit: 20, burstLimit: 40 },
    })
    const integration = new HttpLambdaIntegration('SyncIntegration', syncFn)
    api.addRoutes({ path: '/api/saves', methods: [HttpMethod.POST, HttpMethod.OPTIONS], integration })
    api.addRoutes({ path: '/api/saves/{id}', methods: [HttpMethod.GET, HttpMethod.OPTIONS], integration })

    // The web build: private bucket, served only through CloudFront.
    const bucket = new Bucket(this, 'Site', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    })

    // Photo matching. The Anthropic key lives only here, in Secrets Manager. It
    // is created holding a random value, which the function treats as no key
    // (Bedrock answers); store the real one with put-secret-value. The function
    // reads it again after a 401, so a new key needs no redeploy.
    const anthropicKey = new Secret(this, 'AnthropicKey', {
      secretName: 'sdg-trace/anthropic-api-key',
      description: 'Anthropic API key for photo matching (/api/match). Anything that is not an Anthropic key means Bedrock only.',
      removalPolicy: RemovalPolicy.DESTROY,
    })
    const matchFn = new NodejsFunction(this, 'Match', {
      entry: fileURLToPath(new URL('../lambda/match.ts', import.meta.url)),
      handler: 'handler',
      runtime: Runtime.NODEJS_22_X,
      architecture: Architecture.ARM_64,
      memorySize: 512,
      // Under API Gateway's 30 s: about 8 s for the Anthropic API, 12 s for Bedrock.
      timeout: Duration.seconds(25),
      environment: {
        ANTHROPIC_MODEL: MATCH_ANTHROPIC_MODEL,
        KEY_SECRET_ID: anthropicKey.secretArn,
        BEDROCK_MODEL: MATCH_BEDROCK_PROFILE,
        SITE_BUCKET: bucket.bucketName,
        ALLOWED_ORIGINS: [...NATIVE_ORIGINS, ...(props.extraOrigins ?? [])].join(','),
      },
      logGroup: new LogGroup(this, 'MatchLogs', {
        retention: RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      bundling: {
        format: OutputFormat.ESM,
        minify: true,
        sourceMap: true,
        target: 'node22',
        // The Lambda runtime provides the AWS SDK; the Anthropic SDK is bundled.
        externalModules: ['@aws-sdk/*'],
      },
    })
    anthropicKey.grantRead(matchFn)
    // The product list the photo is matched against, and nothing else in the bucket.
    bucket.grantRead(matchFn, 'bundles/match.json')
    matchFn.addToRolePolicy(
      new PolicyStatement({
        actions: ['bedrock:InvokeModel'],
        resources: [
          ...BEDROCK_MODELS.map((m) => `arn:aws:bedrock:${this.region}:${this.account}:inference-profile/us.${m}`),
          ...BEDROCK_MODELS.flatMap((m) => BEDROCK_US_REGIONS.map((r) => `arn:aws:bedrock:${r}::foundation-model/${m}`)),
        ],
      }),
    )
    const matchRoutes = api.addRoutes({
      path: '/api/match',
      methods: [HttpMethod.POST, HttpMethod.OPTIONS],
      integration: new HttpLambdaIntegration('MatchIntegration', matchFn),
    })
    // Each match calls a paid model: a much tighter limit than the rest of the API.
    const cfnStage = stage.node.defaultChild as CfnStage
    cfnStage.routeSettings = { 'POST /api/match': { ThrottlingRateLimit: 2, ThrottlingBurstLimit: 5 } }
    for (const route of matchRoutes) cfnStage.node.addDependency(route)

    // Requests for traces we don't have: one row per product name, with a count.
    // Nothing about who asked (lambda/requests.ts). A row goes two years after
    // the name was last asked for, as the privacy policy says.
    const requestsTable = new TableV2(this, 'Requests', {
      partitionKey: { name: 'name', type: AttributeType.STRING },
      billing: Billing.onDemand(),
      timeToLiveAttribute: 'expires',
      removalPolicy: RemovalPolicy.RETAIN,
    })
    const requestsFn = new NodejsFunction(this, 'TraceRequests', {
      entry: fileURLToPath(new URL('../lambda/requests.ts', import.meta.url)),
      handler: 'handler',
      runtime: Runtime.NODEJS_22_X,
      architecture: Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(5),
      environment: {
        TABLE_NAME: requestsTable.tableName,
        ALLOWED_ORIGINS: [...NATIVE_ORIGINS, ...(props.extraOrigins ?? [])].join(','),
      },
      logGroup: new LogGroup(this, 'RequestsLogs', {
        retention: RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      bundling: { format: OutputFormat.ESM, minify: true, sourceMap: true, target: 'node22', externalModules: ['@aws-sdk/*'] },
    })
    // Add one to a count, and nothing else: it can't read or list what others asked.
    requestsTable.grant(requestsFn, 'dynamodb:UpdateItem')
    const requestRoutes = api.addRoutes({
      path: '/api/requests',
      methods: [HttpMethod.POST, HttpMethod.OPTIONS],
      integration: new HttpLambdaIntegration('RequestsIntegration', requestsFn),
    })
    // A person asks now and then; anything faster is scripted.
    cfnStage.routeSettings = { ...cfnStage.routeSettings, 'POST /api/requests': { ThrottlingRateLimit: 1, ThrottlingBurstLimit: 3 } }
    for (const route of requestRoutes) cfnStage.node.addDependency(route)

    // The pitch remote (lambda/pitch.ts): the presenter's phone sets the slide the
    // big screen at /pitch#present shows. One row, and a generated key that
    // scripts/pitch-link.ts reads to build the presenter's link. Temporary:
    // removed after the hackathon, so everything here goes with the stack.
    const pitchTable = new TableV2(this, 'Pitch', {
      partitionKey: { name: 'id', type: AttributeType.STRING },
      billing: Billing.onDemand(),
      removalPolicy: RemovalPolicy.DESTROY,
    })
    const pitchKey = new Secret(this, 'PitchKey', {
      secretName: 'sdg-trace/pitch-remote-key',
      description: "The presenter's key for the pitch remote (/api/pitch). Read by scripts/pitch-link.ts.",
      generateSecretString: { passwordLength: 32, excludePunctuation: true, includeSpace: false },
      removalPolicy: RemovalPolicy.DESTROY,
    })
    const pitchFn = new NodejsFunction(this, 'PitchRemote', {
      entry: fileURLToPath(new URL('../lambda/pitch.ts', import.meta.url)),
      handler: 'handler',
      runtime: Runtime.NODEJS_22_X,
      architecture: Architecture.ARM_64,
      memorySize: 128,
      timeout: Duration.seconds(5),
      environment: { TABLE_NAME: pitchTable.tableName, KEY_SECRET_ID: pitchKey.secretArn },
      logGroup: new LogGroup(this, 'PitchRemoteLogs', {
        retention: RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.DESTROY,
      }),
      bundling: { format: OutputFormat.ESM, minify: true, sourceMap: true, target: 'node22', externalModules: ['@aws-sdk/*'] },
    })
    // Read and write the one row; read the key.
    pitchTable.grant(pitchFn, 'dynamodb:GetItem', 'dynamodb:PutItem')
    pitchKey.grantRead(pitchFn)
    const pitchRoutes = api.addRoutes({
      path: '/api/pitch',
      methods: [HttpMethod.GET, HttpMethod.POST],
      integration: new HttpLambdaIntegration('PitchIntegration', pitchFn),
    })
    // The big screen polls about three times a second; the phone posts on each tap.
    // Limits are shared by every caller, so there is room for a few stray pollers.
    cfnStage.routeSettings = {
      ...cfnStage.routeSettings,
      'GET /api/pitch': { ThrottlingRateLimit: 50, ThrottlingBurstLimit: 100 },
      'POST /api/pitch': { ThrottlingRateLimit: 10, ThrottlingBurstLimit: 20 },
    }
    for (const route of pitchRoutes) cfnStage.node.addDependency(route)

    // Which page each address serves, by host and path: lib/routing.ts.
    const spaRoutes = new cloudfront.Function(this, 'SpaRoutes', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(routingCode(props.domain?.name)),
    })

    // The domain: the root for the site, www (redirected to the root) and app.
    const domain = props.domain
    const zone = domain && HostedZone.fromHostedZoneAttributes(this, 'Zone', { hostedZoneId: domain.hostedZoneId, zoneName: domain.name })
    const hostNames = domain ? [domain.name, `www.${domain.name}`, `app.${domain.name}`] : []
    const certificate =
      domain &&
      new Certificate(this, 'Certificate', {
        domainName: domain.name,
        subjectAlternativeNames: hostNames.slice(1),
        validation: CertificateValidation.fromDns(zone),
      })

    const apiDomain = `${api.apiId}.execute-api.${this.region}.${this.urlSuffix}`
    const distribution = new cloudfront.Distribution(this, 'Cdn', {
      comment: 'Sumaclara: site, web app and sync API',
      defaultRootObject: 'index.html',
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      // The TLS minimum applies to the domain's certificate; the default
      // *.cloudfront.net certificate ignores it.
      ...(certificate && {
        domainNames: hostNames,
        certificate,
        minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      }),
      defaultBehavior: {
        origin: S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
        compress: true,
        functionAssociations: [{ function: spaRoutes, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      additionalBehaviors: {
        '/api/*': {
          origin: new HttpOrigin(apiDomain, { protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY }),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
          responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
        },
      },
    })

    // Upload the build: hashed files cache for a year, the entry points never.
    // Old files are kept (no pruning), so a share link to an earlier version of
    // a trace still finds that version's bundle.
    if (props.siteDir && existsSync(props.siteDir)) {
      const longLived = new BucketDeployment(this, 'DeployAssets', {
        sources: [Source.asset(props.siteDir, { exclude: ENTRY_POINTS })],
        destinationBucket: bucket,
        prune: false,
        cacheControl: [CacheControl.fromString('public, max-age=31536000, immutable')],
        memoryLimit: 512,
      })
      const entry = (file: string) => Source.data(file, readFileSync(join(props.siteDir!, file), 'utf8'))
      const entries = ENTRY_POINTS.filter((f) => existsSync(join(props.siteDir!, f)))
      const entryPoints = new BucketDeployment(this, 'DeployEntryPoints', {
        sources: entries.map(entry),
        destinationBucket: bucket,
        prune: false,
        cacheControl: [CacheControl.fromString('no-cache')],
        distribution,
        distributionPaths: entries.map((f) => `/${f}`),
        memoryLimit: 512,
      })
      // Entry points go up after the files they point to.
      entryPoints.node.addDependency(longLived)
    } else {
      Annotations.of(this).addWarningV2('trace:no-site', 'No web build found: run npm run build first. The site will not be updated.')
    }

    // Each host name points at the distribution, for IPv4 and IPv6.
    if (zone) {
      const target = RecordTarget.fromAlias(new CloudFrontTarget(distribution))
      hostNames.forEach((name, i) => {
        new ARecord(this, `Alias${i}`, { zone, recordName: name, target })
        new AaaaRecord(this, `AliasV6${i}`, { zone, recordName: name, target })
      })
      new CfnOutput(this, 'DomainUrl', { value: `https://${domain!.name}`, description: 'The site' })
      new CfnOutput(this, 'AppUrl', {
        value: `https://app.${domain!.name}`,
        description: 'The web app; VITE_SHARE_URL for the native builds, and VITE_SYNC_URL with /api',
      })
    }

    new CfnOutput(this, 'SiteUrl', { value: `https://${distribution.distributionDomainName}` })
    new CfnOutput(this, 'SyncUrl', {
      value: `https://${distribution.distributionDomainName}/api`,
      description: 'VITE_SYNC_URL for the native builds',
    })
    new CfnOutput(this, 'DistributionId', { value: distribution.distributionId })
    new CfnOutput(this, 'TableName', { value: table.tableName })
    new CfnOutput(this, 'RequestsTableName', { value: requestsTable.tableName, description: 'Counts of traces people asked for: npm run requests' })
  }
}
