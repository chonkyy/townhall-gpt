import type { ContentBlock, Message } from "@aws-sdk/client-bedrock-runtime";
import type { DocumentType } from "@smithy/types";
import { LIMITS, emptyCaseState, type ChatRequest, type ChatResponse, type PreferredLanguage, type UIBlock } from "../shared/types.js";
import { converse } from "./bedrock.js";
import { redact } from "./redact.js";
import { dynamicPrompt, staticPrompt } from "./systemPrompt.js";
import { runTool, toolConfig, type ToolContext } from "./tools.js";

export class BadRequest extends Error {}

const LANGS: PreferredLanguage[] = ["auto", "en", "ms", "zh", "ta"];

export function validate(body: unknown): ChatRequest {
  const b = body as Partial<ChatRequest> | null;
  if (!b || !Array.isArray(b.messages) || b.messages.length === 0) throw new BadRequest("messages is required");
  if (b.messages.length > LIMITS.maxMessages) throw new BadRequest(`at most ${LIMITS.maxMessages} messages`);
  for (const m of b.messages) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.text !== "string") throw new BadRequest("invalid message");
    if (m.text.length > LIMITS.maxMessageChars) throw new BadRequest(`message longer than ${LIMITS.maxMessageChars} characters`);
  }
  if (b.messages[b.messages.length - 1].role !== "user") throw new BadRequest("last message must be from the user");
  return {
    messages: b.messages,
    caseState: b.caseState && typeof b.caseState === "object" ? b.caseState : emptyCaseState(),
    preferredLanguage: LANGS.includes(b.preferredLanguage as PreferredLanguage) ? (b.preferredLanguage as PreferredLanguage) : "auto",
  };
}

/** Converse needs: starts with user, roles alternate, no empty text. */
export function toConverseMessages(messages: ChatRequest["messages"]): Message[] {
  const out: Message[] = [];
  for (const m of messages) {
    const text = m.text.trim();
    if (!text) continue;
    if (out.length === 0 && m.role !== "user") continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content![0].text += "\n\n" + text;
    else out.push({ role: m.role, content: [{ text }] });
  }
  return out;
}

const MAX_ITERATIONS = 4;

const FALLBACK_REPLY: Record<string, string> = {
  en: "Please check the card below.",
  ms: "Sila semak kad di bawah.",
  zh: "请查看下方的卡片。",
  ta: "கீழே உள்ள அட்டையைப் பார்க்கவும்.",
};

/** Keeps only the last block of each type (the model may update the case several times in one turn). */
export function dedupeBlocks(blocks: UIBlock[]): UIBlock[] {
  const last = new Map<string, number>();
  blocks.forEach((b, i) => last.set(b.type, i));
  return blocks.filter((b, i) => last.get(b.type) === i);
}

/** Masks IC and card numbers in every user message; reports whether the latest one was masked. */
export function redactMessages(messages: ChatRequest["messages"]): { messages: ChatRequest["messages"]; redacted: boolean } {
  let redacted = false;
  const out = messages.map((m, i) => {
    if (m.role !== "user") return m;
    const r = redact(m.text);
    if (i === messages.length - 1) redacted = r.redacted;
    return { ...m, text: r.text };
  });
  return { messages: out, redacted };
}

export async function chat(req: ChatRequest): Promise<ChatResponse & { model: string; toolCalls: string[] }> {
  const { messages: clean, redacted } = redactMessages(req.messages);
  const messages = toConverseMessages(clean);
  const ctx: ToolContext = {
    caseState: { ...req.caseState, details: req.caseState.details ?? {}, photos: req.caseState.photos ?? [] },
    blocks: [],
  };
  const toolCalls: string[] = [];
  let reply = "";
  let model = "";

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const { out, modelId } = await converse({
      systemStatic: staticPrompt(req.preferredLanguage),
      systemDynamic: dynamicPrompt(ctx.caseState, req.preferredLanguage, redacted),
      messages,
      toolConfig,
      inferenceConfig: { temperature: 0.3, maxTokens: 700 },
    });
    model = modelId;
    const message = out.output?.message;
    const content = message?.content ?? [];
    const text = content.map((c) => c.text ?? "").join("").trim();
    if (text) reply = text;
    if (out.stopReason !== "tool_use" || !message) break;

    messages.push(message);
    const results: ContentBlock[] = [];
    for (const c of content) {
      if (!c.toolUse) continue;
      const { toolUseId, name = "", input } = c.toolUse;
      const { result, isError } = runTool(name, input, ctx);
      toolCalls.push(isError ? `${name}!` : name);
      results.push({ toolResult: { toolUseId, content: [{ json: result as DocumentType }], status: isError ? "error" : "success" } });
    }
    messages.push({ role: "user", content: results });
  }

  const blocks = dedupeBlocks(ctx.blocks);
  if (!reply) {
    if (!blocks.length) throw new Error("Model returned no reply");
    reply = FALLBACK_REPLY[ctx.caseState.lang ?? "en"];
  }
  return { reply, blocks, caseState: ctx.caseState, model, toolCalls };
}
