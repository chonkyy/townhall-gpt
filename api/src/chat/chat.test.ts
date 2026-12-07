import { describe, expect, it } from "vitest";
import { toConverseMessages, validate, BadRequest } from "./chat.js";

describe("validate", () => {
  it("accepts a minimal request and fills defaults", () => {
    const r = validate({ messages: [{ role: "user", text: "hi" }] });
    expect(r.preferredLanguage).toBe("auto");
    expect(r.caseState.stage).toBe("collecting");
  });
  it("rejects long messages, too many messages and assistant-last", () => {
    expect(() => validate({ messages: [{ role: "user", text: "x".repeat(2001) }] })).toThrow(BadRequest);
    expect(() => validate({ messages: Array(41).fill({ role: "user", text: "a" }) })).toThrow(BadRequest);
    expect(() => validate({ messages: [{ role: "assistant", text: "a" }] })).toThrow(BadRequest);
  });
});

describe("toConverseMessages", () => {
  it("drops a leading assistant greeting and merges same-role turns", () => {
    const m = toConverseMessages([
      { role: "assistant", text: "Hello!" },
      { role: "user", text: "a" },
      { role: "user", text: "b" },
      { role: "assistant", text: "c" },
      { role: "user", text: "d" },
    ]);
    expect(m.map((x) => x.role)).toEqual(["user", "assistant", "user"]);
    expect(m[0].content![0].text).toBe("a\n\nb");
  });
});


// ---------- tool loop (Bedrock mocked: no AWS calls) ----------
import { vi, beforeEach } from "vitest";
import type { ConverseCommandOutput } from "@aws-sdk/client-bedrock-runtime";
import { converse } from "./bedrock.js";
import { chat, redactMessages } from "./chat.js";
import { emptyCaseState } from "../shared/types.js";

vi.mock("./bedrock.js", () => ({ converse: vi.fn() }));
const mocked = vi.mocked(converse);

const toolTurn = (...calls: [name: string, input: unknown][]) => ({
  modelId: "test-model",
  out: {
    stopReason: "tool_use",
    output: { message: { role: "assistant", content: calls.map(([name, input], i) => ({ toolUse: { toolUseId: `t${i}`, name, input } })) } },
  } as unknown as ConverseCommandOutput,
});
const textTurn = (text: string) => ({
  modelId: "test-model",
  out: { stopReason: "end_turn", output: { message: { role: "assistant", content: [{ text }] } } } as unknown as ConverseCommandOutput,
});
const req = (text: string) => ({ messages: [{ role: "user" as const, text }], caseState: emptyCaseState(), preferredLanguage: "auto" as const });

describe("chat tool loop", () => {
  beforeEach(() => mocked.mockReset());

  it("runs tools, feeds results back and returns reply + blocks + caseState", async () => {
    mocked
      .mockResolvedValueOnce(toolTurn(["update_case", { lang: "en", category: "road_damage", roadType: "municipal", location: { street: "Jalan SS2/24", city: "Petaling Jaya" } }]))
      .mockResolvedValueOnce(textTurn("That's handled by MBPJ. Roughly how big is it?"));
    const res = await chat(req("Huge pothole on Jalan SS2/24 PJ"));
    expect(res.reply).toContain("MBPJ");
    expect(res.blocks.map((b) => b.type)).toEqual(["agency_card"]);
    expect(res.caseState.routing?.primary.id).toBe("mbpj");
    expect(res.toolCalls).toEqual(["update_case"]);
    // second call carries the assistant toolUse and a user toolResult
    const msgs = mocked.mock.calls[1][0].messages!;
    expect(msgs.at(-1)!.content![0].toolResult?.status).toBe("success");
    expect(mocked.mock.calls[0][0].toolConfig?.tools?.length).toBe(4);
  });

  it("returns malformed calls to the model as errors and lets it recover", async () => {
    mocked
      .mockResolvedValueOnce(toolTurn(["update_case", { category: "pothole" }]))
      .mockResolvedValueOnce(toolTurn(["update_case", { category: "consumer" }]))
      .mockResolvedValueOnce(textTurn("KPDN handles this."));
    const res = await chat(req("overcharged at a shop"));
    expect(res.toolCalls).toEqual(["update_case!", "update_case"]);
    expect(res.caseState.routing?.primary.id).toBe("kpdn");
    // messages: user, assistant(toolUse), user(error result), assistant(toolUse), user(success result)
    expect(mocked.mock.calls[1][0].messages![2].content![0].toolResult?.status).toBe("error");
  });

  it("stops after 4 iterations and falls back to a short reply when blocks exist", async () => {
    mocked.mockResolvedValue(toolTurn(["update_case", { lang: "ms", category: "consumer" }]));
    const res = await chat(req("kedai caj lebih"));
    expect(mocked).toHaveBeenCalledTimes(4);
    expect(res.reply).toBe("Sila semak kad di bawah.");
    expect(res.blocks).toHaveLength(1);
  });

  it("keeps only the last block of each type", async () => {
    mocked
      .mockResolvedValueOnce(toolTurn(
        ["update_case", { category: "rubbish_dumping", location: { state: "Kuala Lumpur" } }],
        ["update_case", { location: { state: "Selangor", city: "Petaling Jaya" } }],
      ))
      .mockResolvedValueOnce(textTurn("ok"));
    const res = await chat(req("rubbish"));
    expect(res.blocks).toHaveLength(1);
    expect(res.blocks[0].type === "agency_card" && res.blocks[0].routing.primary.id).toBe("mbpj");
  });

  it("redacts IC numbers before the model sees them and adds the notice", async () => {
    mocked.mockResolvedValueOnce(textTurn("Please don't share your IC here."));
    await chat(req("my IC is 900101-14-5678"));
    const input = mocked.mock.calls[0][0];
    expect(JSON.stringify(input.messages)).not.toContain("900101");
    expect(input.systemDynamic).toContain("REDACTION NOTICE");
    expect(redactMessages([{ role: "user", text: "900101-14-5678" }, { role: "user", text: "hi" }]).redacted).toBe(false);
  });
});

describe("forced ready_to_confirm", () => {
  beforeEach(() => mocked.mockReset());
  const routed = () => ({
    messages: [{ role: "user" as const, text: "no photos, that's all" }],
    caseState: { ...emptyCaseState(), category: "road_damage" as const, roadType: "municipal" as const, location: { state: "Selangor", city: "Petaling Jaya", area: "SS2" } },
    preferredLanguage: "auto" as const,
  });

  it("forces the tool when the reply asks to tap Submit but no card was made", async () => {
    mocked
      .mockResolvedValueOnce(toolTurn(["update_case", { lang: "en", summary: "Pothole" }]))
      .mockResolvedValueOnce(textTurn("Here's a summary:\n- Pothole\nPlease check the card and tap Submit."))
      .mockResolvedValueOnce(toolTurn(["ready_to_confirm", { summary: "- Pothole on Jalan SS2/24", details: { Size: "3 inches" } }]));
    const res = await chat(routed());
    expect(mocked).toHaveBeenCalledTimes(3);
    expect(mocked.mock.calls[2][0].toolConfig?.toolChoice).toEqual({ tool: { name: "ready_to_confirm" } });
    expect(res.caseState.stage).toBe("confirming");
    expect(res.blocks.map((b) => b.type)).toContain("confirm_card");
    expect(res.reply).toBe("Please check the card below and tap Submit, or tell me what to change.");
  });

  it("does not force it for an ordinary follow-up question", async () => {
    mocked
      .mockResolvedValueOnce(toolTurn(["update_case", { lang: "en" }]))
      .mockResolvedValueOnce(textTurn("How long has it been there?"));
    const res = await chat(routed());
    expect(mocked).toHaveBeenCalledTimes(2);
    expect(res.caseState.stage).toBe("collecting");
  });
});
