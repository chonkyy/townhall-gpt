import { describe, expect, it } from "vitest";
import { emptyCaseState, type CaseState, type RoutingResult } from "../shared/types.js";
import { getDirEntry } from "../data/index.js";
import { buildCase } from "./cases.js";
import { RECEIVED_AFTER_MS, withLazyStatus } from "./status.js";
import { runTool, type ToolContext } from "../chat/tools.js";

// Air Selangor takes complaints only via its app / 15300: a handoff channel.
const waterSelangor: CaseState = {
  lang: "en", requestType: "complaint", category: "water_supply", summary: "No water since morning",
  location: { state: "Selangor", city: "Petaling Jaya", area: "SS2" }, details: { Since: "6am" }, photos: [], stage: "confirming",
};
const now = new Date("2026-12-07T02:00:00Z");

describe("delivery channels in cases", () => {
  it("a handoff case is still created, with a handoff note and no simulated intake", () => {
    const c = buildCase({ caseState: waterSelangor }, now, "TH-20261207-0001");
    expect(c.routing.primary.id).toBe("air-selangor");
    expect(c.routing.primary.delivery?.channel).toBe("App / hotline handoff");
    expect(c.events.at(-1)?.note).toMatch(/^Prepared for the citizen to send to/);
    expect(withLazyStatus(c, new Date(now.getTime() + RECEIVED_AFTER_MS * 3)).status).toBe("ROUTED");
  });

  it("an email case is unchanged", () => {
    const c = buildCase({ caseState: { ...waterSelangor, category: "road_damage", roadType: "municipal" } }, now, "TH-20261207-0002");
    expect(c.routing.primary.delivery?.channel).toBe("Email");
    expect(c.events.at(-1)?.note).toBe(`Sent to ${c.routing.primary.name} (simulated)`);
  });
});

describe("blocked channels never get a confirm card", () => {
  const blocked = (dirId: string): RoutingResult => ({
    primary: { id: "x", name: "Test agency", level: "federal", contacts: [], delivery: getDirEntry(dirId)!.delivery },
    secondary: [], confidence: "verified", reason: "test",
  });
  for (const dirId of ["PNG-012", "PNG-020"]) {
    it(dirId, () => {
      const c: ToolContext = { caseState: { ...emptyCaseState(), category: "other", routing: blocked(dirId) }, blocks: [] };
      const r = runTool("ready_to_confirm", { summary: "x" }, c);
      expect(r.result).toMatchObject({ ok: false, notSubmittable: true });
      expect(c.blocks.some((b) => b.type === "confirm_card")).toBe(false);
      expect(JSON.stringify(r.result)).not.toMatch(/sprm|999@|portaladuan/);
    });
  }
});
