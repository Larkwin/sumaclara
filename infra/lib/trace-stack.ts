// Everything the live app needs, on one domain:
//
//   https://<site>/            the web build, from a private S3 bucket through CloudFront
//   https://<site>/t/<id>      share links: any path without a file extension serves the app
//   https://<site>/about       the one-page site (site/index.html in the build)
//   https://<site>/api/*       the sync API: API Gateway (HTTP) → Lambda → DynamoDB
//
// The web build calls /api on its own origin, so it needs no CORS. The native
// apps call the full URL and are allowed by origin (capacitor://localhost,
// https://localhost). The sync function answers CORS itself: API Gateway's CORS
// settings refuse the capacitor:// scheme.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Annotations, CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib'
import { HttpApi, HttpMethod, HttpStage } from 'aws-cdk-lib/aws-apigatewayv2'
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations'
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront'
import { HttpOrigin, S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins'
import { AttributeType, Billing, TableV2 } from 'aws-cdk-lib/aws-dynamodb'
import { Architecture, Runtime } from 'aws-cdk-lib/aws-lambda'
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs'
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs'
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3'
import { BucketDeployment, CacheControl, Source } from 'aws-cdk-lib/aws-s3-deployment'
import type { Construct } from 'constructs'

export interface TraceStackProps extends StackProps {
  /** The built web app (npm run build). Skipped with a warning if missing. */
  siteDir?: string
  /** Extra origins allowed to call the API directly, such as a dev server. */
  extraOrigins?: string[]
}

// The origins Capacitor serves the native apps from.
const NATIVE_ORIGINS = ['capacitor://localhost', 'https://localhost']

// Files whose names never change: uploaded uncached, and invalidated on each deploy.
// The app, the one-page site, and the catalogue of traces.
const ENTRY_POINTS = ['index.html', 'site/index.html', 'bundles/index.json']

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
    new HttpStage(this, 'ApiStage', {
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

    // /about is the one-page site. Other paths without a file extension (/, /t/<id>)
    // are app routes: serve index.html.
    const spaRoutes = new cloudfront.Function(this, 'SpaRoutes', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`
function handler(event) {
  var request = event.request;
  if (request.uri === '/about' || request.uri === '/about/') {
    request.uri = '/site/index.html';
    return request;
  }
  var last = request.uri.split('/').pop();
  if (last.indexOf('.') === -1) request.uri = '/index.html';
  return request;
}`),
    })

    const apiDomain = `${api.apiId}.execute-api.${this.region}.${this.urlSuffix}`
    const distribution = new cloudfront.Distribution(this, 'Cdn', {
      comment: 'Trace: web app and sync API',
      defaultRootObject: 'index.html',
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      // A TLS minimum only applies with a custom domain's certificate; the
      // default *.cloudfront.net certificate ignores it. Set it with the domain.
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
      const entryPoints = new BucketDeployment(this, 'DeployEntryPoints', {
        sources: ENTRY_POINTS.map(entry),
        destinationBucket: bucket,
        prune: false,
        cacheControl: [CacheControl.fromString('no-cache')],
        distribution,
        distributionPaths: ENTRY_POINTS.map((file) => `/${file}`),
        memoryLimit: 512,
      })
      // Entry points go up after the files they point to.
      entryPoints.node.addDependency(longLived)
    } else {
      Annotations.of(this).addWarningV2('trace:no-site', 'No web build found: run npm run build first. The site will not be updated.')
    }

    new CfnOutput(this, 'SiteUrl', { value: `https://${distribution.distributionDomainName}` })
    new CfnOutput(this, 'SyncUrl', {
      value: `https://${distribution.distributionDomainName}/api`,
      description: 'VITE_SYNC_URL for the native builds',
    })
    new CfnOutput(this, 'DistributionId', { value: distribution.distributionId })
    new CfnOutput(this, 'TableName', { value: table.tableName })
  }
}
