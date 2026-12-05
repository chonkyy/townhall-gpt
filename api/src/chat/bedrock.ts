import {
  BedrockRuntimeClient,
  ConverseCommand,
  type ConverseCommandInput,
  type ConverseCommandOutput,
  type SystemContentBlock,
} from "@aws-sdk/client-bedrock-runtime";

const REGION = process.env.AWS_REGION ?? "ap-southeast-5";
export const PRIMARY_MODEL = process.env.BEDROCK_MODEL_ID ?? "global.anthropic.claude-haiku-4-5-20251001-v1:0";
export const FALLBACK_MODEL = process.env.BEDROCK_FALLBACK_MODEL_ID ?? "apac.amazon.nova-pro-v1:0";
const TIMEOUT_MS = 12_000;

const client = new BedrockRuntimeClient({ region: REGION, maxAttempts: 1 });

type Input = Omit<ConverseCommandInput, "modelId" | "system"> & { systemStatic: string; systemDynamic: string };

function isRetryable(err: unknown): boolean {
  const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
  const code = e?.$metadata?.httpStatusCode ?? 0;
  return (
    e?.name === "ThrottlingException" ||
    e?.name === "AbortError" ||
    e?.name === "ServiceUnavailableException" ||
    e?.name === "ModelNotReadyException" ||
    code >= 500
  );
}

async function call(modelId: string, input: Input): Promise<ConverseCommandOutput> {
  const system: SystemContentBlock[] = [{ text: input.systemStatic }];
  // Prompt caching on the static prompt (Claude only; skipped for the fallback to keep it simple).
  if (modelId.includes("anthropic")) system.push({ cachePoint: { type: "default" } });
  system.push({ text: input.systemDynamic });

  const { systemStatic: _s, systemDynamic: _d, ...rest } = input;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await client.send(new ConverseCommand({ ...rest, modelId, system }), { abortSignal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Converse with one retry on the primary model, then the fallback model. */
export async function converse(input: Input): Promise<{ out: ConverseCommandOutput; modelId: string }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return { out: await call(PRIMARY_MODEL, input), modelId: PRIMARY_MODEL };
    } catch (err) {
      console.warn(`primary model failed (attempt ${attempt + 1}):`, (err as Error).name, (err as Error).message);
      if (!isRetryable(err)) break;
    }
  }
  console.warn("using fallback model", FALLBACK_MODEL);
  return { out: await call(FALLBACK_MODEL, input), modelId: FALLBACK_MODEL };
}
