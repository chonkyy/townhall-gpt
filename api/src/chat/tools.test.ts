import { describe, expect, it } from "vitest";
import { emptyCaseState, type CaseState, type UIBlock } from "../shared/types.js";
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

describe("lookup_local_info", () => {
  it("TTDI (BM, KL) returns the sample schedule, an info card and keeps the place", () => {
    const c = ctx();
    const r = runTool("lookup_local_info", { topic: "waste_schedule", lang: "ms", area: "Taman Tun Dr Ismail", state: "Kuala Lumpur" }, c);
    expect(r.isError).toBe(false);
    expect(r.result.found).toBe(true);
    expect(r.result.collector).toBe("Alam Flora (SWCorp)");
    expect(r.result.missedCollectionsGoTo).toBe("SWCorp");
    expect(c.blocks.map((b) => b.type)).toEqual(["info_card"]);
    const b = c.blocks[0] as Extract<typeof c.blocks[0], { type: "info_card" }>;
    expect(b.info.schedule?.sample).toBe(true);
    expect(c.caseState.location).toMatchObject({ area: "Taman Tun Dr Ismail", state: "Kuala Lumpur" });
    expect(c.caseState.lang).toBe("ms");
    expect(c.caseState.category).toBeUndefined();
    expect(JSON.stringify(r.result)).not.toMatch(/@|\d{3}-\d/);
  });

  it("follow-up missed collection report routes by state: KL → SWCorp, PJ → MBPJ", () => {
    const kl = ctx();
    runTool("lookup_local_info", { topic: "waste_schedule", area: "TTDI", city: "Kuala Lumpur" }, kl);
    runTool("update_case", { category: "rubbish_dumping", subtype: "missed collection" }, kl);
    expect(kl.caseState.routing?.primary.id).toBe("swcorp");

    const pj = ctx();
    const r = runTool("lookup_local_info", { topic: "waste_schedule", area: "SS2", city: "Petaling Jaya" }, pj);
    expect(r.result.collector).toContain("KDEB");
    runTool("update_case", { category: "rubbish_dumping" }, pj);
    expect(pj.caseState.routing?.primary.id).toBe("mbpj");
  });

  it.each([
    [{ area: "Bangsar", state: "KL" }, "kul-bangsar"],
    [{ area: "Kepong" }, "kul-kepong"],
    [{ area: "Damansara Utama", state: "Selangor" }, "sgr-damansara-utama"],
    [{ area: "Kelana Jaya", city: "PJ" }, "sgr-kelana-jaya"],
    [{ city: "George Town", state: "Penang" }, "png-george-town"],
    [{ area: "Bayan Lepas", state: "Pulau Pinang" }, "png-bayan-lepas"],
  ])("%j → %s", (loc, id) => {
    const c = ctx();
    runTool("lookup_local_info", { topic: "waste_schedule", ...loc }, c);
    const b = c.blocks[0] as Extract<typeof c.blocks[0], { type: "info_card" }>;
    expect(b?.info.schedule?.id).toBe(id);
  });

  it("an area without curated data gets a made-up, stable sample schedule in the same card", () => {
    type Info = Extract<UIBlock, { type: "info_card" }>["info"];
    const card = (c: ToolContext) => (c.blocks[0] as Extract<UIBlock, { type: "info_card" }>).info as Info;
    const sibuInput = { topic: "waste_schedule", lang: "ms", area: "Taman Desa Jaya", city: "Sibu", state: "Sarawak" };

    const sibu = ctx();
    const r = runTool("lookup_local_info", sibuInput, sibu);
    expect(r.result.found).toBe(true);
    const sc = card(sibu).schedule;
    expect(sc.sample).toBe(true);
    expect(sc.area).toBe("Taman Desa Jaya, Sibu");
    expect(sc.collector).toMatch(/Sibu/);
    expect(sc.domestic.days.length).toBeGreaterThanOrEqual(2);
    expect(sc.recycling!.days.some((d) => sc.domestic.days.includes(d))).toBe(false);
    expect(sibu.caseState.location).toMatchObject({ area: "Taman Desa Jaya", city: "Sibu", state: "Sarawak" });
    // Same area, same schedule
    const again = ctx();
    runTool("lookup_local_info", sibuInput, again);
    expect(card(again).schedule).toEqual(sc);
    // The missed-collection report routes to the collector on the card
    runTool("update_case", { lang: "ms", category: "rubbish_dumping" }, sibu);
    expect(sibu.caseState.routing?.primary.name).toBe(sc.collector);

    const jb = ctx();
    expect(runTool("lookup_local_info", { topic: "waste_schedule", lang: "en", area: "Taman Molek", state: "Johor" }, jb).result.missedCollectionsGoTo).toBe("SWCorp");
    expect(card(jb).schedule.collector).toBe("SWCorp");

    // Another area in a demo city does not borrow the city's curated schedule
    const gt = ctx();
    runTool("lookup_local_info", { topic: "waste_schedule", lang: "en", area: "Taman Lain", city: "George Town", state: "Penang" }, gt);
    expect(card(gt).schedule.id).toMatch(/^generated-/);

    // Unknown town: empty collector (the card says "the local council" in the user's language), the model gets a name
    const unknown = ctx();
    const u = runTool("lookup_local_info", { topic: "waste_schedule", lang: "en", area: "Kampung Xyz", state: "Terengganu" }, unknown);
    expect(card(unknown).schedule.collector).toBe("");
    expect(u.result.collector).toContain("Kampung Xyz");
  });

  it("missing details or topic other: no card", () => {
    for (const input of [{ topic: "waste_schedule", lang: "en", state: "Selangor" }, { topic: "waste_schedule", lang: "en", area: "Taman Melati" }, { topic: "other", lang: "en", area: "TTDI" }]) {
      const c = ctx();
      runTool("lookup_local_info", input, c);
      expect(c.blocks).toEqual([]);
    }
  });

  it("asks for the area or state when missing; other topics use demo data", () => {
    expect(runTool("lookup_local_info", { topic: "waste_schedule", state: "Selangor" }, ctx()).result.missing).toEqual(["area"]);
    expect(runTool("lookup_local_info", { topic: "waste_schedule", area: "Taman Melati" }, ctx()).result.missing).toEqual(["state"]);
    expect(runTool("lookup_local_info", { topic: "other", area: "TTDI" }, ctx()).result.found).toBe(false);
    expect(runTool("lookup_local_info", { area: "TTDI", lang: "en" }, ctx()).isError).toBe(true);
  });

  it("does not move the location of a case already under way", () => {
    const c = ctx({ category: "water_supply", location: { area: "Bayan Lepas", state: "Penang" } });
    runTool("lookup_local_info", { topic: "waste_schedule", area: "TTDI", state: "Kuala Lumpur" }, c);
    expect(c.caseState.location?.area).toBe("Bayan Lepas");
  });
});

describe("card language", () => {
  it("every tool records the language of the user's latest message", () => {
    const c = ctx({ lang: "en" });
    runTool("flag_emergency", { kind: "scam", tips: [], lang: "zh" }, c);
    expect(c.caseState.lang).toBe("zh");
    runTool("update_case", { lang: "ta", category: "power_outage", location: { state: "Johor", city: "Johor Bahru" } }, c);
    expect(c.caseState.lang).toBe("ta");
    runTool("ready_to_confirm", { summary: "- கரண்ட் இல்லை", lang: "ms" }, c);
    expect(c.caseState.lang).toBe("ms");
    runTool("lookup_local_info", { topic: "waste_schedule", area: "Bangsar", state: "KL", lang: "en" }, c);
    expect(c.caseState.lang).toBe("en");
  });
});
