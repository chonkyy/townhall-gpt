import { describe, expect, it } from "vitest";
import { emptyCaseState, type CaseState } from "../shared/types.js";
import { runTool, type ToolContext } from "./tools.js";
import { caseStateForModel, dynamicPrompt, staticPrompt } from "./systemPrompt.js";

const ctx = (cs: Partial<CaseState> = {}): ToolContext => ({ caseState: { ...emptyCaseState(), ...cs }, blocks: [] });

describe("update_case", () => {
  it("routes the SS2 pothole to MBPJ and emits one agency card", () => {
    const c = ctx();
    const r = runTool("update_case", {
      lang: "en", category: "road_damage", subtype: "pothole", roadType: "municipal",
      location: { street: "Jalan SS2/24", city: "Petaling Jaya", state: "Selangor" },
    }, c);
    expect(r.isError).toBe(false);
    expect(c.caseState.routing?.primary.id).toBe("mbpj");
    expect(c.caseState.routing?.confidence).toBe("verified");
    expect(c.blocks.map((b) => b.type)).toEqual(["agency_card"]);
    expect((r.result.routing as { agency: string }).agency).toContain("MBPJ");
  });

  it("never gives contacts to the model", () => {
    const c = ctx();
    const r = runTool("update_case", { category: "water_supply", location: { area: "Bayan Lepas", state: "Penang" } }, c);
    expect(c.caseState.routing?.primary.id).toBe("pbapp");
    expect(c.caseState.routing?.primary.contacts.length).toBeGreaterThan(0);
    expect(JSON.stringify(r.result)).not.toMatch(/"contacts"|@|\d{3}-\d/);
    expect(JSON.stringify(caseStateForModel(c.caseState))).not.toMatch(/"contacts"|@/);
  });

  it("reports missing fields and asks for roadType", () => {
    const c = ctx();
    const r = runTool("update_case", { category: "road_damage", location: { city: "Petaling Jaya" } }, c);
    expect(r.result.missing).toEqual(["roadType"]);
    expect(c.caseState.routing).toBeUndefined();
    expect(c.blocks).toEqual([]);
  });

  it("merges location and details across calls, and only re-emits the card when routing changes", () => {
    const c = ctx();
    runTool("update_case", { category: "rubbish_dumping", location: { state: "Kuala Lumpur" } }, c);
    runTool("update_case", { location: { area: "TTDI" }, details: { "Days uncollected": "4" } }, c);
    expect(c.caseState.location).toMatchObject({ state: "Kuala Lumpur", area: "TTDI" });
    expect(c.caseState.details).toEqual({ "Days uncollected": "4" });
    expect(c.blocks).toHaveLength(1);
    runTool("update_case", { location: { state: "Selangor", city: "Petaling Jaya", area: "SS2" } }, c);
    expect(c.caseState.routing?.primary.id).toBe("mbpj");
    expect(c.blocks).toHaveLength(2);
  });

  it("family matters are not submittable", () => {
    const c = ctx();
    runTool("update_case", { category: "family_personal" }, c);
    expect(c.caseState.stage).toBe("not_applicable");
    expect(c.caseState.routing?.notSubmittable).toBe(true);
    const r = runTool("ready_to_confirm", { summary: "- custody" }, c);
    expect(r.result.ok).toBe(false);
    expect(c.blocks.filter((b) => b.type === "confirm_card")).toEqual([]);
  });

  it("an edit after the confirm card moves the case back to collecting", () => {
    const c = ctx();
    runTool("update_case", { category: "consumer" }, c);
    runTool("ready_to_confirm", { summary: "- overcharged" }, c);
    expect(c.caseState.stage).toBe("confirming");
    runTool("update_case", { details: { Amount: "RM 20" } }, c);
    expect(c.caseState.stage).toBe("collecting");
  });

  it("rejects malformed input as a tool error, without changing the case", () => {
    const c = ctx();
    for (const [name, input] of [
      ["update_case", { category: "potholes" }],
      ["update_case", { location: "PJ" }],
      ["update_case", "not an object"],
      ["ready_to_confirm", {}],
      ["flag_emergency", { kind: "earthquake", tips: [] }],
      ["submit_case", {}],
    ] as const) {
      const r = runTool(name, input, c);
      expect(r.isError, name).toBe(true);
      expect(typeof r.result.error).toBe("string");
    }
    expect(c.caseState).toEqual(emptyCaseState());
  });
});

describe("ready_to_confirm", () => {
  it("asks for missing routing details first", () => {
    const c = ctx();
    runTool("update_case", { category: "stray_animals" }, c);
    const r = runTool("ready_to_confirm", { summary: "- dogs" }, c);
    expect(r.result).toMatchObject({ ok: false, missing: ["state", "city"] });
    expect(c.caseState.stage).toBe("collecting");
  });

  it("emits a confirm card with merged details", () => {
    const c = ctx();
    runTool("update_case", { category: "water_supply", location: { area: "Bayan Lepas", state: "Penang" }, details: { Since: "6am" } }, c);
    runTool("ready_to_confirm", { summary: "- No water since 6am", details: { Scope: "whole street" } }, c);
    expect(c.caseState.stage).toBe("confirming");
    expect(c.blocks.at(-1)).toEqual({ type: "confirm_card", summary: "- No water since 6am", details: { Since: "6am", Scope: "whole street" } });
  });
});

describe("flag_emergency", () => {
  it("medical → 999 and emergency stage", () => {
    const c = ctx();
    runTool("flag_emergency", { kind: "medical", tips: ["Start CPR if trained"] }, c);
    expect(c.blocks[0]).toEqual({ type: "emergency", kind: "medical", number: "999", tips: ["Start CPR if trained"] });
    expect(c.caseState.stage).toBe("emergency");
  });
  it("scam → 997, the case continues", () => {
    const c = ctx();
    runTool("flag_emergency", { kind: "scam", tips: [] }, c);
    expect(c.blocks[0]).toMatchObject({ number: "997" });
    expect(c.caseState.stage).toBe("collecting");
  });
});

describe("system prompt", () => {
  it("keeps the PartyRock rules, drops the directory and contacts", () => {
    const p = staticPrompt("ms");
    for (const s of ["LANGUAGE RULE (most important)", "Only use the preferred language setting, Malay,", "STEP 1 - SAFETY FIRST", "PRIVACY: NEVER ask for IC numbers", "Anything else (suggested agency"])
      expect(p).toContain(s);
    expect(p).not.toContain("DIRECTORY (agency");
    expect(p).not.toContain("AP-");
    expect(p).not.toMatch(/@\w|1-800|03-\d{4}|15454|15300/);
  });
  it("adds the redaction notice only when asked", () => {
    expect(dynamicPrompt(emptyCaseState(), "auto")).not.toContain("REDACTION");
    expect(dynamicPrompt(emptyCaseState(), "auto", true)).toContain("REDACTION NOTICE");
  });
});
