import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { agencies, councils, directory, getDirEntry } from "./index.js";
import { CHANNELS, toDirectory } from "./directoryImport.js";
import { route } from "../routing/route.js";
import type { RoutingResult } from "../shared/types.js";

const csv = readFileSync(new URL("../../../data/agency-directory.csv", import.meta.url), "utf8");

describe("agency directory import", () => {
  const imported = toDirectory(csv);

  it("yields 432 agencies, each with a delivery channel", () => {
    expect(imported).toHaveLength(432);
    expect(new Set(imported.map((e) => e.id)).size).toBe(432);
    for (const e of imported) expect(CHANNELS, e.id).toContain(e.delivery.channel);
  });

  it("directory.json is in sync with the CSV (re-run scripts/import-directory.ts)", () => {
    expect(directory).toEqual(imported);
  });

  it("spot checks", () => {
    const d = (id: string) => getDirEntry(id)!.delivery;
    expect(d("SWK-005")).toMatchObject({ channel: "Email", address: "555999@sarawak.gov.my", hub: "Talikhidmat" });
    expect(getDirEntry("SGR-032")!.nameMs).toContain("Air Selangor");
    expect(d("SGR-032").channel).toBe("App / hotline handoff");
    expect(d("SGR-032").handoff?.tel).toBe("15300");
    expect(d("PNG-012")).toMatchObject({ channel: "Emergency handoff", handoff: { tel: "999" } });
    expect(d("PNG-020").channel).toBe("Handoff only - do not auto-send");
    expect(d("LBN-018").handoff?.whatsapp).toBe("60138560755");
  });

  it("needsCheck follows the Delivery Check column", () => {
    for (const e of imported) expect(e.delivery.needsCheck, e.id).toBe(/^Needs manual check/i.test(e.deliveryCheck ?? ""));
    expect(imported.some((e) => e.delivery.needsCheck)).toBe(true);
  });

  it("every dirId points at a directory row in the same state", () => {
    for (const e of [...agencies, ...councils]) {
      if (!e.dirId) continue;
      expect(getDirEntry(e.dirId), e.id).toBeDefined();
      if ("state" in e) expect(e.dirId.slice(0, 3), e.id).toBe(e.state);
    }
  });

  it("routing carries the delivery of the chosen agency", () => {
    const r = route({
      category: "road_damage", roadType: "municipal",
      location: { state: "Selangor", city: "Petaling Jaya", area: "SS2" }, details: {}, photos: [], stage: "collecting",
    }) as RoutingResult;
    expect(r.primary.id).toBe("mbpj");
    expect(r.primary.delivery).toMatchObject({ dirId: "SGR-002", channel: "Email", address: "aduan@mbpj.gov.my", hub: "SISPAA" });
  });
});
