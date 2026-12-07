import { describe, expect, it } from "vitest";
import { agencies, councils, states, getAgency } from "./index.js";

const CODES = ["JHR","KDH","KTN","MLK","NSN","PHG","PRK","PLS","PNG","SBH","SWK","SGR","TRG","KUL","LBN","PJY"];

describe("directory data", () => {
  it("has all 16 states once", () => {
    expect(states.map((s) => s.code).sort()).toEqual([...CODES].sort());
  });
  it("states point at existing agencies", () => {
    for (const s of states) {
      expect(() => getAgency(s.waterOperatorId)).not.toThrow();
      expect(() => getAgency(s.electricityId)).not.toThrow();
    }
  });
  it("ids are unique", () => {
    const ids = [...agencies.map((a) => a.id), ...councils.map((c) => c.id)];
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("only verified entries carry contacts, and every verified entry has a source", () => {
    for (const e of [...agencies, ...councils]) {
      if (e.verified) expect(e.source, e.id).toBeTruthy();
      else expect(e.contacts, e.id).toEqual([]);
    }
  });
  it("demo councils are verified; every state has at least one council", () => {
    for (const id of ["dbkl", "mbpj", "mbpp"]) expect(councils.find((c) => c.id === id)?.verified).toBe(true);
    for (const code of CODES) expect(councils.some((c) => c.state === code), code).toBe(true);
  });
  it("no strong alias points at two councils", () => {
    const seen = new Map<string, string>();
    for (const c of councils) for (const a of c.aliases) {
      expect(seen.get(a), `${a}: ${seen.get(a)} vs ${c.id}`).toBeUndefined();
      seen.set(a, c.id);
    }
  });
});

describe("sample schedules", async () => {
  const { schedules } = await import("./index.js");
  it("cover the 8 demo areas, all marked sample, pointing at real councils and agencies", () => {
    expect(schedules).toHaveLength(8);
    for (const s of schedules) {
      expect(s.sample, s.id).toBe(true);
      expect(councils.find((c) => c.id === s.councilId)?.state, s.id).toBe(s.state);
      expect(s.agencyId === "swcorp" || s.agencyId === s.councilId, s.id).toBe(true);
      expect(s.domestic.days.length, s.id).toBeGreaterThan(0);
      expect(s.domestic.window, s.id).toMatch(/^\d{2}:\d{2}-\d{2}:\d{2}$/);
    }
  });
});
