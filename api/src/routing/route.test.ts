import { describe, expect, it } from "vitest";
import type { CaseState, Category, CaseLocation } from "../shared/types.js";
import { collectorRef, isMissing, normalize, resolveLocation, resolveStateByName, route, type MissingField } from "./route.js";

const cs = (category: Category, location: CaseLocation = {}, extra: Partial<CaseState> = {}): CaseState =>
  ({ category, location, details: {}, photos: [], stage: "collecting", ...extra });

type Row = [name: string, state: CaseState, primary: string | undefined, confidence?: "verified" | "suggested", secondary?: string[]];

// primary = expected agency/council id (undefined = suggested name without an id)
const TABLE: Row[] = [
  // road_damage
  ["pothole on Jalan SS2/24 PJ → MBPJ", cs("road_damage", { street: "Jalan SS2/24", city: "Petaling Jaya", state: "Selangor" }, { roadType: "municipal" }), "mbpj", "verified"],
  ["pothole on a federal road → JKR", cs("road_damage", { street: "Federal Highway", state: "Selangor" }, { roadType: "federal" }), "jkr", "verified"],
  ["state road in Kedah → JKR", cs("road_damage", { city: "Alor Setar", state: "Kedah" }, { roadType: "state" }), "jkr", "verified"],
  ["toll highway → LLM (suggested) + BPA", cs("road_damage", { street: "PLUS North-South Expressway" }, { roadType: "toll" }), "llm", "suggested", ["bpa"]],
  ["unknown road type in KL → DBKL + JKR", cs("road_damage", { street: "Jalan Ampang", city: "Kuala Lumpur" }, { roadType: "unknown" }), "dbkl", "verified", ["jkr"]],
  ["Shah Alam Section 14 → MBSA, not MBPJ", cs("road_damage", { area: "Seksyen 14", city: "Shah Alam", state: "Selangor" }, { roadType: "municipal" }), "mbsa", "suggested"],
  ["PJ Section 14 → MBPJ", cs("road_damage", { area: "Section 14", city: "Petaling Jaya" }, { roadType: "municipal" }), "mbpj", "verified"],
  // traffic_light
  ["KL traffic light → KLCCC (+DBKL)", cs("traffic_light", { street: "Jalan Tun Razak", state: "KL" }), "klccc", "verified", ["dbkl"]],
  ["Penang traffic light → MBPP", cs("traffic_light", { area: "Gelugor", state: "Penang" }), "mbpp", "verified"],
  // streetlight
  ["PJ streetlight → TNB (+MBPJ)", cs("streetlight", { area: "Damansara Utama", state: "Selangor" }), "tnb", "verified", ["mbpj"]],
  ["Kota Kinabalu streetlight → DBKK", cs("streetlight", { city: "Kota Kinabalu", state: "Sabah" }), "dbkk", "suggested"],
  // council matters
  ["blocked drain in Kelana Jaya → MBPJ", cs("council_public_nuisance", { area: "Kelana Jaya" }), "mbpj", "verified"],
  ["stray dogs in Bangsar → DBKL", cs("stray_animals", { area: "Bangsar", city: "Kuala Lumpur" }), "dbkl", "verified"],
  ["stray dogs in Butterworth, written in Tamil → MBSP", cs("stray_animals", { city: "பட்டர்வொர்த்", state: "Penang" }), "mbsp", "suggested"],
  ["abandoned car in Johor Bahru → MBJB", cs("abandoned_vehicle", { city: "Johor Bahru", state: "Johor" }), "mbjb", "suggested"],
  ["unknown town → suggested council + BPA", cs("council_public_nuisance", { city: "Kampung Contoh", state: "Perak" }), undefined, "suggested", ["bpa"]],
  // rubbish
  ["PJ rubbish → MBPJ", cs("rubbish_dumping", { area: "SS2", city: "Petaling Jaya", state: "Selangor" }), "mbpj", "verified"],
  ["KL rubbish → SWCorp", cs("rubbish_dumping", { area: "TTDI", state: "Kuala Lumpur" }), "swcorp", "verified"],
  ["Johor rubbish → SWCorp", cs("rubbish_dumping", { city: "Batu Pahat", state: "Johor" }), "swcorp", "verified"],
  ["George Town rubbish → MBPP", cs("rubbish_dumping", { area: "George Town" }), "mbpp", "verified"],
  // power
  ["Kuching power → Sarawak Energy (suggested)", cs("power_outage", { city: "Kuching", state: "Sarawak" }), "sarawak-energy", "suggested", ["bpa"]],
  ["Sabah power → SESB", cs("power_outage", { city: "Sandakan" }), "sesb", "suggested"],
  ["Labuan power → SESB", cs("power_outage", { state: "Labuan" }), "sesb", "suggested"],
  ["Penang power → TNB", cs("power_outage", { area: "Bayan Lepas" }), "tnb", "verified"],
  // water
  ["Bayan Lepas water (no state given) → PBAPP", cs("water_supply", { area: "Bayan Lepas" }), "pbapp", "verified"],
  ["Putrajaya water → Air Selangor", cs("water_supply", { state: "Putrajaya" }), "air-selangor", "verified"],
  ["Johor water → Ranhill SAJ (suggested)", cs("water_supply", { city: "Johor Bahru" }), "ranhill-saj", "suggested", ["bpa"]],
  ["Terengganu water → SATU", cs("water_supply", { city: "Kuala Terengganu" }), "satu", "suggested"],
  // sewage
  ["Selangor sewage → IWK", cs("sewage", { area: "USJ 4", state: "Selangor" }), "iwk", "verified"],
  ["Kelantan sewage → council (no IWK)", cs("sewage", { city: "Kota Bharu", state: "Kelantan" }), "mpkb", "suggested"],
  // transport
  ["KL LRT → Rapid KL + APAD", cs("public_transport", { area: "KLCC", state: "KL" }), "rapidkl", "verified", ["apad"]],
  ["Perak bus → APAD", cs("public_transport", { city: "Ipoh", state: "Perak" }), "apad", "verified"],
  ["Grab driver → APAD", cs("taxi_ehailing_bus"), "apad", "verified"],
  // federal, no location needed
  ["open burning → JAS", cs("pollution", { city: "Klang" }), "jas", "verified"],
  ["overpricing → KPDN", cs("consumer"), "kpdn", "verified"],
  ["fibre internet → MCMC", cs("telco_internet_courier"), "mcmc", "verified"],
  ["road tax → JPJ", cs("jpj"), "jpj", "verified"],
  ["lost MyKad in KL → JPN + PDRM KL", cs("lost_mykad", { state: "Kuala Lumpur" }), "jpn", "verified", ["pdrm-kl"]],
  ["online scam → NSRC + PDRM", cs("online_scam"), "nsrc", "verified", ["pdrm"]],
  ["no action → BPA", cs("no_action_escalation"), "bpa", "verified"],
  // events and police
  ["KL marathon road closure → DBKL + JSPT KL", cs("event_road_closure", { city: "Kuala Lumpur" }), "dbkl", "verified", ["jspt-kl"]],
  ["Penang event road closure → MBPP + PDRM", cs("event_road_closure", { area: "George Town", state: "Pulau Pinang" }), "mbpp", "verified", ["pdrm"]],
  ["noisy neighbours in KL → PDRM KL", cs("police_non_emergency", { area: "Cheras", state: "KL" }), "pdrm-kl", "verified"],
  ["lost wallet in Johor → PDRM", cs("lost_items", { city: "Muar", state: "Johor" }), "pdrm", "verified"],
  // flooding
  ["river overflow → JPS", cs("flooding", { city: "Kota Bharu" }, { floodSource: "river" }), "jps", "verified"],
  ["flash flood from town drain in PJ → MBPJ", cs("flooding", { area: "SS2" }, { floodSource: "town_drain" }), "mbpj", "verified"],
  ["unknown flood source → council + JPS", cs("flooding", { area: "George Town" }, { floodSource: "unknown" }), "mbpp", "verified", ["jps"]],
  // family / other
  ["family matter → Legal Aid + JKM", cs("family_personal"), "legal-aid", "verified", ["jkm"]],
  ["other → suggested name + BPA", cs("other", {}, { councilGuess: "Jabatan Perhutanan" }), undefined, "suggested", ["bpa"]],
];

describe("route(): table", () => {
  it.each(TABLE)("%s", (_name, state, primary, confidence, secondary) => {
    const r = route(state);
    if (isMissing(r)) throw new Error(`missing ${r.missing.join(",")}`);
    expect(r.primary.id).toBe(primary);
    if (confidence) expect(r.confidence).toBe(confidence);
    for (const s of secondary ?? []) expect(r.secondary.map((x) => x.id)).toContain(s);
    expect(r.reason).toBeTruthy();
  });

  it("covers every category", () => {
    const cats = new Set(TABLE.map(([, s]) => s.category));
    expect(cats.size).toBe(25);
  });
});

describe("route(): missing details", () => {
  const cases: [string, CaseState, MissingField[]][] = [
    ["no category", { details: {}, photos: [], stage: "collecting" }, ["category"]],
    ["water with no place", cs("water_supply"), ["state"]],
    ["pothole with no road type", cs("road_damage", { area: "SS2" }), ["roadType"]],
    ["council matter, state only", cs("stray_animals", { state: "Perak" }), ["city"]],
    ["council matter, nothing", cs("stray_animals"), ["state", "city"]],
  ];
  it.each(cases)("%s", (_n, state, missing) => {
    const r = route(state);
    expect(isMissing(r) ? r.missing : r).toEqual(missing);
  });
});

describe("route(): flags and contacts", () => {
  it("marks family matters not submittable", () => {
    const r = route(cs("family_personal"));
    expect(!isMissing(r) && r.notSubmittable).toBe(true);
  });
  it("uses the model's council guess as a suggestion with no contacts", () => {
    const r = route(cs("stray_animals", { city: "Gua Musang", state: "Kelantan" }, { councilGuess: "Majlis Daerah Gua Musang" }));
    if (isMissing(r)) throw new Error("missing");
    expect(r.primary).toMatchObject({ name: "Majlis Daerah Gua Musang", contacts: [] });
    expect(r.confidence).toBe("suggested");
  });
  it("only ever returns contacts from the data files", () => {
    for (const [, s] of TABLE) {
      const r = route(s);
      if (isMissing(r)) continue;
      for (const a of [r.primary, ...r.secondary]) if (!a.id) expect(a.contacts).toEqual([]);
    }
  });
});

describe("location helpers", () => {
  it("normalises abbreviations and SS numbers", () => {
    expect(normalize("Jln SS 2/24, Tmn Megah")).toBe("jalan ss2 24 taman megah");
  });
  it("resolves state from a council alias and from Chinese names", () => {
    expect(resolveLocation({ area: "Tanjung Bungah" }).state?.code).toBe("PNG");
    expect(resolveLocation({ city: "八打灵再也" }).council?.id).toBe("mbpj");
    expect(resolveLocation({ state: "槟城", area: "峇六拜" }).council?.id).toBe("mbpp");
  });
  it("KL, Putrajaya and Labuan resolve straight to their councils", () => {
    expect(resolveLocation({ state: "WP Kuala Lumpur", area: "anywhere" }).council?.id).toBe("dbkl");
    expect(resolveLocation({ state: "Putrajaya" }).council?.id).toBe("ppj");
    expect(resolveLocation({ state: "Labuan" }).council?.id).toBe("pl");
  });
});

describe("SWCorp card", () => {
  it("rubbish routes to SWCorp with a logo and a map (office row in Melaka, a city search elsewhere)", () => {
    const jhr = route(cs("rubbish_dumping", { city: "Batu Pahat", state: "Johor" }));
    if (isMissing(jhr)) throw new Error("missing");
    expect(jhr.primary.logoUrl).toMatch(/^https:\/\/www\.google\.com\/s2\/favicons/);
    expect(jhr.primary.mapsUrl).toMatch(/^https:\/\/www\.google\.com\/maps/);
    expect(jhr.primary.mapsEmbedUrl).toMatch(/output=embed/);
    expect(jhr.primary.mapsEmbedUrl).toContain("SWCorp%20Johor%20Bahru");
    const mlk = collectorRef("swcorp", resolveStateByName("Melaka"));
    expect(mlk?.officeAddress).toMatch(/Melaka/);
    expect(mlk?.mapsEmbedUrl).toMatch(/output=embed/);
    const kdh = collectorRef("swcorp", resolveStateByName("Kedah"));
    expect(kdh?.logoUrl).toBeTruthy();
    expect(kdh?.mapsEmbedUrl).toContain("SWCorp%20Alor%20Setar");
    expect(kdh?.contacts.length).toBeGreaterThan(0);
  });
  it("a council collector gets the council's own card", () => {
    expect(collectorRef("mbpj")?.name).toMatch(/Petaling Jaya/);
    expect(collectorRef("nope")).toBeUndefined();
  });
});
