import { describe, expect, it } from "vitest";
import type { CaseState } from "../shared/types.js";
import { makeRef, mytDate, REF_RE } from "./ref.js";
import { RECEIVED_AFTER_MS, withLazyStatus } from "./status.js";
import { buildCase, CaseError, createCase, getCase } from "./cases.js";
import { memoryStore } from "./store.js";

const pothole: CaseState = {
  lang: "en", requestType: "complaint", category: "road_damage", subtype: "pothole",
  summary: "Large pothole on Jalan SS2/24 near the morning market",
  location: { state: "Selangor", city: "Petaling Jaya", area: "SS2", street: "Jalan SS2/24" },
  roadType: "municipal", details: { Size: "about 1 m" }, photos: [], stage: "confirming",
};

describe("ref", () => {
  it("uses the MYT date and 4 digits", () => {
    expect(makeRef(new Date("2026-12-06T15:59:59Z"), () => 0.0421)).toBe("TH-20261206-0421");
    // 16:00 UTC is midnight in Malaysia
    expect(makeRef(new Date("2026-12-06T16:00:00Z"), () => 0.9999)).toBe("TH-20261207-9999");
    expect(makeRef(new Date(), () => 0)).toMatch(REF_RE);
    expect(mytDate(new Date("2026-12-31T20:00:00Z"))).toBe("20270101");
  });
});

describe("lazy status", () => {
  const now = new Date("2026-12-06T10:00:00Z");
  const c = buildCase({ caseState: pothole }, now, "TH-20261206-0001");

  it("records SUBMITTED and ROUTED on creation", () => {
    expect(c.status).toBe("ROUTED");
    expect(c.events.map((e) => e.status)).toEqual(["SUBMITTED", "ROUTED"]);
  });
  it("stays ROUTED for 2 minutes", () => {
    expect(withLazyStatus(c, new Date(now.getTime() + RECEIVED_AFTER_MS - 1)).status).toBe("ROUTED");
  });
  it("reads as RECEIVED after 2 minutes, with a synthetic system event", () => {
    const r = withLazyStatus(c, new Date(now.getTime() + RECEIVED_AFTER_MS + 5000));
    expect(r.status).toBe("RECEIVED");
    expect(r.events.at(-1)).toMatchObject({ status: "RECEIVED", by: "system", at: new Date(now.getTime() + RECEIVED_AFTER_MS).toISOString() });
    expect(c.events).toHaveLength(2); // not mutated
  });
  it("leaves agency-updated cases alone", () => {
    const later = new Date(now.getTime() + 10 * RECEIVED_AFTER_MS);
    expect(withLazyStatus({ ...c, status: "IN_PROGRESS" }, later).status).toBe("IN_PROGRESS");
  });
});

describe("cases", () => {
  it("routes on the server: SS2 PJ pothole goes to MBPJ", () => {
    const tampered = { ...pothole, routing: { primary: { name: "Fake", level: "local", contacts: [{ kind: "phone", value: "123" }] }, secondary: [], confidence: "verified", reason: "x" } };
    const c = buildCase({ caseState: tampered, contact: { name: " Ali ", phone: "", email: 5 } }, new Date(), "TH-20261206-0002");
    expect(c.agencyId).toBe("mbpj");
    expect(c.routing.primary.name).not.toBe("Fake");
    expect(c.contact).toEqual({ name: "Ali" });
  });
  it("rejects unroutable and family cases", () => {
    expect(() => buildCase({ caseState: { ...pothole, roadType: undefined } }, new Date(), "x")).toThrow(CaseError);
    expect(() => buildCase({ caseState: { ...pothole, category: "family_personal" } }, new Date(), "x")).toThrow(/submitted/);
    expect(() => buildCase({}, new Date(), "x")).toThrow(/caseState/);
  });
  it("retries on a ref collision and reads the case back", async () => {
    const store = memoryStore();
    const now = new Date("2026-12-06T10:00:00Z");
    const a = await createCase({ caseState: pothole }, store, now);
    expect(a.ref).toMatch(REF_RE);
    let calls = 0;
    const colliding = { ...store, putNew: async (c: Parameters<typeof store.putNew>[0]) => (calls++ === 0 ? false : store.putNew(c)) };
    const b = await createCase({ caseState: pothole }, colliding, now);
    expect(calls).toBe(2);
    expect((await getCase(a.ref.toLowerCase(), store, now)).ref).toBe(a.ref);
    expect((await getCase(b.ref, store, new Date(now.getTime() + 3 * 60_000))).status).toBe("RECEIVED");
  });
  it("returns not_found for unknown or malformed refs", async () => {
    const store = memoryStore();
    await expect(getCase("TH-20261206-9999", store)).rejects.toMatchObject({ status: 404, code: "not_found" });
    await expect(getCase("nonsense", store)).rejects.toMatchObject({ status: 404 });
  });
});
