#!/usr/bin/env bash
# Checks that the AWS sandbox is usable for TownHall GPT.
# Usage: AWS_PROFILE=thgpt ./scripts/check-aws.sh
# Prints no secrets. The Bedrock test call costs a fraction of a cent.
set -uo pipefail
export AWS_PROFILE="${AWS_PROFILE:-thgpt}"
REGION="${REGION:-ap-southeast-5}"
ok()   { printf '  \033[32mOK\033[0m   %s\n' "$*"; }
bad()  { printf '  \033[31mFAIL\033[0m %s\n' "$*"; }

echo "== Identity (profile: $AWS_PROFILE, region: $REGION)"
if aws sts get-caller-identity --query '{Account:Account,Arn:Arn}' --output table; then ok "logged in"; else bad "not logged in: run 'aws sso login --profile $AWS_PROFILE'"; exit 1; fi

echo "== Bedrock foundation models in $REGION (Anthropic + Amazon)"
aws bedrock list-foundation-models --region "$REGION" \
  --query "modelSummaries[?providerName=='Anthropic' || providerName=='Amazon'].[modelId,inferenceTypesSupported[0]]" \
  --output text 2>&1 | sort | sed 's/^/  /'

echo "== Inference profiles in $REGION (Claude / Nova)"
aws bedrock list-inference-profiles --region "$REGION" \
  --query "inferenceProfileSummaries[?contains(inferenceProfileId,'claude') || contains(inferenceProfileId,'nova')].[inferenceProfileId,status]" \
  --output text 2>&1 | sort | sed 's/^/  /'

echo "== Test Converse call (set MODEL_ID to override)"
MODEL_ID="${MODEL_ID:-global.anthropic.claude-haiku-4-5-20251001-v1:0}"
if [ -n "$MODEL_ID" ]; then
  echo "  model: $MODEL_ID"
  if aws bedrock-runtime converse --region "$REGION" --model-id "$MODEL_ID" \
      --messages '[{"role":"user","content":[{"text":"Reply with exactly: Selamat datang"}]}]' \
      --inference-config '{"maxTokens":20}' \
      --query 'output.message.content[0].text' --output text; then ok "Bedrock invoke works"; else bad "Bedrock invoke failed (model access / IAM / quota)"; fi
else
  bad "no Claude Haiku inference profile found; pick one from the list above and rerun with MODEL_ID=..."
fi

echo "== Service access needed for deploy"
aws dynamodb list-tables --region "$REGION" --max-items 1 >/dev/null 2>&1 && ok "DynamoDB" || bad "DynamoDB"
aws lambda list-functions --region "$REGION" --max-items 1 >/dev/null 2>&1 && ok "Lambda" || bad "Lambda"
aws apigatewayv2 get-apis --region "$REGION" >/dev/null 2>&1 && ok "API Gateway (HTTP APIs)" || bad "API Gateway"
aws s3api list-buckets --max-items 1 >/dev/null 2>&1 && ok "S3" || bad "S3"
aws cloudfront list-distributions --max-items 1 >/dev/null 2>&1 && ok "CloudFront" || bad "CloudFront"
aws cloudformation list-stacks --region "$REGION" --max-items 1 >/dev/null 2>&1 && ok "CloudFormation" || bad "CloudFormation"
aws iam list-roles --max-items 1 >/dev/null 2>&1 && ok "IAM (read)" || bad "IAM read (CDK bootstrap may still work)"
aws cloudformation describe-stacks --region "$REGION" --stack-name CDKToolkit >/dev/null 2>&1 && ok "CDK already bootstrapped" || echo "  --   CDK not bootstrapped yet (Task 1.3 does this)"
