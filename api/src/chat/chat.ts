import type { Message } from "@aws-sdk/client-bedrock-runtime";
import { LIMITS, emptyCaseState, type ChatRequest, type ChatResponse, type PreferredLanguage } from "../shared/types.js";
import { converse } from "./bedrock.js";
import { dynamicPrompt, staticPrompt } from "./systemPrompt.js";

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

export async function chat(req: ChatRequest): Promise<ChatResponse & { model: string }> {
  const { out, modelId } = await converse({
    systemStatic: staticPrompt(req.preferredLanguage),
    systemDynamic: dynamicPrompt(req.caseState, req.preferredLanguage),
    messages: toConverseMessages(req.messages),
    inferenceConfig: { temperature: 0.3, maxTokens: 700 },
  });
  const reply = (out.output?.message?.content ?? []).map((c) => c.text ?? "").join("").trim();
  return { reply, blocks: [], caseState: req.caseState, model: modelId };
}
