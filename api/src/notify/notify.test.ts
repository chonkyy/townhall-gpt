import { describe, expect, it, vi } from "vitest";
import type { SESv2Client } from "@aws-sdk/client-sesv2";
import type { CaseState } from "../shared/types.js";
import { buildCase, addAgencyEvent, getForRespond } from "../cases/cases.js";
import { memoryStore } from "../cases/store.js";
import { RECEIVED_AFTER_MS } from "../cases/status.js";
import { checkToken, makeToken, TOKEN_TTL_MS } from "./token.js";
import { caseEmail, emailConfig, notifyAgency } from "./email.js";

const SECRET = "test-secret-0123456789abcdef";
process.env.RESPOND_SECRET = SECRET;
const cfg = { from: "sender@example.test", demoInbox: "demo-inbox@example.test", appUrl: "https://app.example.test", region: "ap-southeast-1", secret: SECRET };
const now = new Date("2026-12-07T02:00:00Z");

const pothole: CaseState = {
  lang: "en", requestType: "complaint", category: "road_damage", subtype: "pothole", summary: "Large pothole on Jalan SS2/24",
  location: { state: "Selangor", city: "Petaling Jaya", area: "SS2", street: "Jalan SS2/24" },
  roadType: "municipal", details: { Size: "about 1 m" }, photos: [], stage: "confirming",
};
const water: CaseState = { ...pothole, category: "water_supply", summary: "No water" };

describe("respond tokens", () => {
  it("accepts its own token for 7 days and rejects tampering", () => {
    const t = makeToken("TH-20261207-0001", "IN_PROGRESS", now);
    expect(checkToken("TH-20261207-0001", "IN_PROGRESS", t, now)).toBe("ok");
    expect(checkToken("TH-20261207-0001", "IN_PROGRESS", t, new Date(now.getTime() + TOKEN_TTL_MS + 1))).toBe("expired");
    expect(checkToken("TH-20261207-0001", "RESOLVED", t, now)).toBe("bad");
    expect(checkToken("TH-20261207-0002", "IN_PROGRESS", t, now)).toBe("bad");
    const [exp, sig] = t.split(".");
    expect(checkToken("TH-20261207-0001", "IN_PROGRESS", `${Number(exp) + 1000}.${sig}`, now)).toBe("bad");
    expect(checkToken("TH-20261207-0001", "IN_PROGRESS", "nonsense", now)).toBe("bad");
    expect(checkToken("TH-20261207-0001", "SUBMITTED", t, now)).toBe("bad");
  });
});

describe("case email", () => {
  const c = buildCase({ caseState: pothole }, now, "TH-20261207-0001");

  it("has the case, a map link, three signed buttons and the demo labels", () => {
    const { subject, html, text } = caseEmail(c, cfg, now);
    expect(subject).toContain("TH-20261207-0001");
    for (const s of [html, text]) {
      expect(s).toContain("Jalan SS2/24");
      expect(s).toContain("google.com/maps");
      expect(s).toContain("Would be delivered to: aduan@mbpj.gov.my");
      expect(s).toContain("Demo – not sent to the agency");
      for (const st of ["IN_PROGRESS", "RESOLVED", "REJECTED"]) expect(s).toContain(`/respond/TH-20261207-0001?s=${st}&`);
    }
    expect(html).toContain("Not our jurisdiction");
  });

  it("always sends to the demo inbox, never the agency", async () => {
    const send = vi.fn().mockResolvedValue({});
    expect(await notifyAgency(c, cfg, { send } as unknown as SESv2Client)).toBe("sent");
    const input = send.mock.calls[0][0].input;
    expect(input.Destination).toEqual({ ToAddresses: ["demo-inbox@example.test"] });
    expect(JSON.stringify(input.Destination)).not.toContain("mbpj.gov.my");
    expect(input.FromEmailAddress).toBe("sender@example.test");
  });

  it("skips handoff agencies and missing config; a failed send never throws", async () => {
    const send = vi.fn().mockRejectedValue(new Error("SES down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const handoff = buildCase({ caseState: water }, now, "TH-20261207-0002");
    expect(await notifyAgency(handoff, cfg, { send } as unknown as SESv2Client)).toBe("skipped");
    expect(await notifyAgency(c, null, { send } as unknown as SESv2Client)).toBe("skipped");
    expect(await notifyAgency(c, cfg, { send } as unknown as SESv2Client)).toBe("failed");
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it("reads config from env only", () => {
    expect(emailConfig({})).toBeNull();
    expect(emailConfig({ SES_FROM: "a@x", DEMO_AGENCY_INBOX: "b@x", APP_URL: "https://u/", RESPOND_SECRET: SECRET })).toMatchObject({ appUrl: "https://u", region: "ap-southeast-1" });
  });
});

describe("agency events", () => {
  const setup = async () => {
    const store = memoryStore();
    const c = buildCase({ caseState: pothole }, now, "TH-20261207-0003");
    await store.putNew(c);
    return store;
  };
  const later = new Date(now.getTime() + RECEIVED_AFTER_MS + 60_000);

  it("adds the agency event, persists the lazy RECEIVED and shows on Track", async () => {
    const store = await setup();
    const t = makeToken("TH-20261207-0003", "IN_PROGRESS", now);
    const c = await addAgencyEvent("TH-20261207-0003", { status: "IN_PROGRESS", note: "Team scheduled for Thursday", t }, store, later);
    expect(c.status).toBe("IN_PROGRESS");
    expect(c.events.map((e) => e.status)).toEqual(["SUBMITTED", "ROUTED", "RECEIVED", "IN_PROGRESS"]);
    expect(c.events.at(-1)).toMatchObject({ by: "agency", note: "Team scheduled for Thursday" });
    expect((await store.get("TH-20261207-0003"))?.status).toBe("IN_PROGRESS");
  });

  it("rejects bad and expired tokens, and updates on closed cases", async () => {
    const store = await setup();
    const ip = makeToken("TH-20261207-0003", "IN_PROGRESS", now);
    await expect(addAgencyEvent("TH-20261207-0003", { status: "RESOLVED", t: ip }, store, later)).rejects.toMatchObject({ status: 403, code: "bad_token" });
    await expect(getForRespond("TH-20261207-0003", "IN_PROGRESS", ip, store, new Date(now.getTime() + TOKEN_TTL_MS + 1))).rejects.toMatchObject({ code: "expired_token" });
    const rj = makeToken("TH-20261207-0003", "REJECTED", now);
    const c = await addAgencyEvent("TH-20261207-0003", { status: "REJECTED", t: rj }, store, later);
    expect(c.events.at(-1)?.note).toBe("Not our jurisdiction");
    await expect(addAgencyEvent("TH-20261207-0003", { status: "IN_PROGRESS", t: ip }, store, later)).rejects.toMatchObject({ status: 409 });
  });
});
