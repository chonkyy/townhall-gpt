import { existsSync, readFileSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from "aws-cdk-lib";
import { Construct } from "constructs";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as s3deploy from "aws-cdk-lib/aws-s3-deployment";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { NodejsFunction, OutputFormat } from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import * as iam from "aws-cdk-lib/aws-iam";
import * as apigw from "aws-cdk-lib/aws-apigatewayv2";
import { HttpLambdaIntegration } from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");

// .env.deploy (git-ignored): KEY=VALUE lines for the case email loop. See api/src/envFile.ts.
const deployEnv: Record<string, string> = {};
const envPath = path.join(root, ".env.deploy");
if (existsSync(envPath))
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) deployEnv[m[1]] = m[2];
  }
const pick = (env: Record<string, string>, keys: string[]) =>
  Object.fromEntries(keys.filter((k) => env[k]).map((k) => [k, env[k]]));

export class TownhallGptStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // ---- Data ----
    const table = new dynamodb.Table(this, "Cases", {
      partitionKey: { name: "ref", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    table.addGlobalSecondaryIndex({
      indexName: "byAgency",
      partitionKey: { name: "agencyId", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "createdAt", type: dynamodb.AttributeType.STRING },
    });

    const photos = new s3.Bucket(this, "PhotoBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
      lifecycleRules: [{ expiration: Duration.days(30) }],
      cors: [{ allowedMethods: [s3.HttpMethods.PUT, s3.HttpMethods.GET], allowedOrigins: ["*"], allowedHeaders: ["*"] }],
    });

    // ---- API ----
    const fn = new NodejsFunction(this, "ApiFn", {
      entry: path.join(root, "api", "src", "handler.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 1024,
      timeout: Duration.seconds(29),
      logGroup: new logs.LogGroup(this, "ApiFnLogs", { retention: logs.RetentionDays.ONE_WEEK, removalPolicy: RemovalPolicy.DESTROY }),
      bundling: { format: OutputFormat.ESM, target: "node22", minify: true, sourceMap: true,
        banner: "import { createRequire } from 'module';const require = createRequire(import.meta.url);" },
      environment: {
        TABLE_NAME: table.tableName,
        PHOTO_BUCKET: photos.bucketName,
        BEDROCK_MODEL_ID: "global.anthropic.claude-haiku-4-5-20251001-v1:0",
        BEDROCK_FALLBACK_MODEL_ID: "apac.amazon.nova-pro-v1:0",
        APP_VERSION: new Date().toISOString(),
        NODE_OPTIONS: "--enable-source-maps",
        // Case email loop (.env.deploy, git-ignored). Missing values switch the email off; submission still works.
        ...pick(deployEnv, ["SES_FROM", "DEMO_AGENCY_INBOX", "SES_REGION", "APP_URL", "RESPOND_SECRET"]),
      },
    });
    table.grantReadWriteData(fn);
    // SES sandbox: both the sender and the demo inbox are verified identities in SES_REGION.
    fn.addToRolePolicy(new iam.PolicyStatement({
      actions: ["ses:SendEmail"],
      resources: [`arn:aws:ses:${deployEnv.SES_REGION || "ap-southeast-1"}:${this.account}:identity/*`],
    }));
    photos.grantReadWrite(fn);
    // Cross-region / global inference profiles need both the profile and the foundation-model ARNs (design.md §6.1).
    fn.addToRolePolicy(new iam.PolicyStatement({
      actions: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"],
      resources: [
        "arn:aws:bedrock:*::foundation-model/*",
        `arn:aws:bedrock:*:${this.account}:inference-profile/*`,
      ],
    }));

    const httpApi = new apigw.HttpApi(this, "HttpApi", {
      defaultIntegration: new HttpLambdaIntegration("ApiInt", fn),
    });
    const stage = httpApi.defaultStage!.node.defaultChild as apigw.CfnStage;
    stage.defaultRouteSettings = { throttlingRateLimit: 10, throttlingBurstLimit: 20 };

    // ---- Web ----
    const web = new s3.Bucket(this, "WebBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });
    const apiDomain = `${httpApi.apiId}.execute-api.${this.region}.amazonaws.com`;
    // SPA routes (e.g. /track/TH-...) serve index.html. Done with a viewer-request function on the web
    // behavior only: distribution-wide error responses would also turn API 404s into 200 HTML.
    const spaRewrite = new cloudfront.Function(this, "SpaRewrite", {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(
        "function handler(event) { var r = event.request; if (r.uri.indexOf('.') === -1) r.uri = '/index.html'; return r; }"),
    });
    const dist = new cloudfront.Distribution(this, "Distribution", {
      defaultRootObject: "index.html",
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(web),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        functionAssociations: [{ function: spaRewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      additionalBehaviors: {
        "/api/*": {
          origin: new origins.HttpOrigin(apiDomain),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
      },
    });

    new s3deploy.BucketDeployment(this, "DeployWeb", {
      sources: [s3deploy.Source.asset(path.join(root, "web", "dist"))],
      destinationBucket: web,
      distribution: dist,
      distributionPaths: ["/*"],
    });

    new CfnOutput(this, "AppUrl", { value: `https://${dist.distributionDomainName}` });
    new CfnOutput(this, "ApiUrl", { value: httpApi.apiEndpoint });
    new CfnOutput(this, "PhotoBucketName", { value: photos.bucketName });
  }
}
