import { describe, expect, it } from "vitest";
import { toConverseMessages, validate, BadRequest } from "./chat.js";
import { staticPrompt } from "./systemPrompt.js";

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

describe("systemPrompt", () => {
  it("keeps the PartyRock language rule and fills the preferred language", () => {
    const p = staticPrompt("ms");
    expect(p).toContain("LANGUAGE RULE (most important)");
    expect(p).toContain("Only use the preferred language setting, Malay,");
    expect(p).not.toContain("[Preferred Language]");
  });
});
