// Deterministic routing (design.md §5): the model collects the details, this code picks the agency.
// Pure function, no AWS calls. Contacts come only from api/src/data/*.json.
import type { AgencyRef, CaseLocation, CaseState, Council, RoutingResult, StateInfo } from "../shared/types.js";
import { councils, deliveryFor, getAgency, getDirEntry, officeFor, states } from "../data/index.js";

export type MissingField = "category" | "state" | "city" | "roadType";
export type RouteOutcome = RoutingResult | { missing: MissingField[] };

export const isMissing = (r: RouteOutcome): r is { missing: MissingField[] } => "missing" in r;

// ---------- text matching ----------

const ABBREV: Record<string, string> = {
  jln: "jalan", tmn: "taman", kg: "kampung", kpg: "kampung", bdr: "bandar", bdar: "bandar",
  sg: "sungai", sgai: "sungai", bkt: "bukit", sek: "seksyen", sect: "section", lrg: "lorong",
};

export function normalize(text: string | undefined): string {
  if (!text) return "";
  let t = text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  t = t.replace(/\b(ss|usj|pju|pjs|seksyen|section)\s+(\d+[a-z]?)\b/g, (_, a, n) =>
    a === "seksyen" || a === "section" ? `${a} ${n}` : `${a}${n}`);
  return t.split(/\s+/).map((w) => ABBREV[w] ?? w).join(" ");
}

/** Whole-phrase match for Latin aliases, substring match for CJK/Tamil aliases. */
export function contains(text: string, alias: string): boolean {
  if (!text || !alias) return false;
  if (/^[\x00-\x7f]+$/.test(alias)) return ` ${text} `.includes(` ${alias} `);
  return text.includes(alias);
}

// ---------- step 1 + 2: state and council ----------

export function resolveStateByName(name: string | undefined): StateInfo | undefined {
  const n = normalize(name);
  if (!n) return undefined;
  return (
    states.find((s) => s.code.toLowerCase() === n || normalize(s.name) === n || s.aliases.some((a) => normalize(a) === n)) ??
    states.find((s) => [s.name, ...s.aliases].some((a) => a.length > 3 && contains(n, normalize(a))))
  );
}

const DIRECT_COUNCIL: Partial<Record<StateInfo["code"], string>> = { KUL: "dbkl", PJY: "ppj", LBN: "pl" };

// More specific fields count for more; aliases shared between councils ("Section 14") count for 1.
const FIELD_WEIGHTS: [keyof CaseLocation, number][] = [["area", 3], ["street", 3], ["city", 2], ["landmark", 1]];

function matchCouncil(loc: CaseLocation, pool: Council[]): Council | undefined {
  let best: { c: Council; score: number; len: number } | undefined;
  for (const c of pool) {
    let score = 0, len = 0;
    for (const [field, w] of FIELD_WEIGHTS) {
      const text = normalize(loc[field]);
      if (!text) continue;
      let fieldScore = 0;
      for (const a of c.aliases) if (contains(text, normalize(a))) { fieldScore = w; len = Math.max(len, a.length); }
      if (!fieldScore) for (const a of c.weakAliases ?? []) if (contains(text, normalize(a))) { fieldScore = 1; len = Math.max(len, a.length); }
      score += fieldScore;
    }
    if (score > 0 && (!best || score > best.score || (score === best.score && len > best.len))) best = { c, score, len };
  }
  return best?.c;
}

function matchCouncilGuess(guess: string | undefined, pool: Council[]): Council | undefined {
  const g = normalize(guess);
  if (!g) return undefined;
  return pool.find((c) => {
    const names = [c.name, c.shortName ?? "", c.name.replace(/\s*\(.*\)$/, "")].map(normalize).filter(Boolean);
    return names.some((n) => n === g || contains(g, n) || (g.length > 5 && contains(n, g)));
  });
}

export interface ResolvedLocation { state?: StateInfo; council?: Council }

export function resolveLocation(loc: CaseLocation = {}, councilGuess?: string): ResolvedLocation {
  let state = resolveStateByName(loc.stateCode) ?? resolveStateByName(loc.state);
  const pool = state ? councils.filter((c) => c.state === state!.code) : councils;
  let council = state && DIRECT_COUNCIL[state.code]
    ? councils.find((c) => c.id === DIRECT_COUNCIL[state!.code])
    : matchCouncil(loc, pool) ?? matchCouncilGuess(councilGuess, pool);
  if (!state && council) state = states.find((s) => s.code === council!.state);
  if (!state) {
    // "Kuala Lumpur" / "Penang" given as the city or area
    state = resolveStateByName(loc.city) ?? resolveStateByName(loc.area);
    if (state && DIRECT_COUNCIL[state.code]) council = councils.find((c) => c.id === DIRECT_COUNCIL[state!.code]);
  }
  return { state, council };
}

// ---------- step 3: category rules ----------

const agencyRef = (id: string): AgencyRef => {
  const a = getAgency(id);
  const delivery = deliveryFor(a.dirId);
  return { id: a.id, name: a.name, level: a.level, contacts: a.contacts, ...(delivery ? { delivery } : {}), ...officeFor(a.dirId) };
};
// delivery is display/submission data only: no routing decision reads it.
const councilRef = (c: Council): AgencyRef => {
  const delivery = deliveryFor(c.dirId);
  return { id: c.id, name: c.name, level: "local", contacts: c.contacts, ...(c.website ? { website: c.website } : {}), ...(delivery ? { delivery } : {}), ...officeFor(c.dirId) };
};
// SWCorp has no national directory row, so its card took no logo or map. Melaka and Perlis rows list a
// full office address, so they give the map. Elsewhere the map searches "SWCorp <state capital>":
// the long official name plus the state finds nothing on Google Maps (blank embed), the city does.
const SWCORP_OFFICE: Record<string, string> = { MLK: "MLK-026", PLS: "PLS-023" };
const SWCORP_CITY: Record<string, string> = { JHR: "Johor Bahru", KDH: "Alor Setar", PHG: "Kuantan", NSN: "Seremban", KUL: "Kuala Lumpur", PJY: "Putrajaya" };
const SWCORP_LOGO = "https://www.google.com/s2/favicons?sz=128&domain=www.swcorp.gov.my";
export const swcorpRef = (state?: StateInfo): AgencyRef => {
  const ref: AgencyRef = { ...agencyRef("swcorp"), logoUrl: SWCORP_LOGO };
  const e = state ? getDirEntry(SWCORP_OFFICE[state.code] ?? "") : undefined;
  if (e) return { ...ref, ...officeFor(e.id) };
  const q = encodeURIComponent(`SWCorp ${(state && SWCORP_CITY[state.code]) ?? state?.name ?? "Malaysia"}`);
  return { ...ref, mapsUrl: `https://www.google.com/maps/search/?api=1&query=${q}`, mapsEmbedUrl: `https://maps.google.com/maps?q=${q}&output=embed` };
};
/** Who takes a missed-collection report for a schedule: SWCorp's state office or the council. */
export const collectorRef = (agencyId: string, state?: StateInfo): AgencyRef | undefined => {
  if (agencyId === "swcorp") return swcorpRef(state);
  const c = councils.find((x) => x.id === agencyId);
  return c ? councilRef(c) : undefined;
};
const isVerified = (ref: AgencyRef): boolean => {
  if (!ref.id) return false;
  const c = councils.find((x) => x.id === ref.id);
  return c ? c.verified : getAgency(ref.id).verified;
};

export function route(cs: CaseState): RouteOutcome {
  const cat = cs.category;
  if (!cat) return { missing: ["category"] };
  const loc = cs.location ?? {};
  const { state, council } = resolveLocation(loc, cs.councilGuess);
  const place = loc.area ?? loc.city ?? state?.name ?? "your area";

  /** The local council, or a suggested one when the town isn't in councils.json. */
  const localCouncil = (): { ref: AgencyRef; known: boolean } | { missing: MissingField[] } => {
    if (council) return { ref: councilRef(council), known: true };
    const town = loc.city ?? loc.area;
    if (!town && !cs.councilGuess) return { missing: state ? ["city"] : ["state", "city"] };
    return { ref: { name: cs.councilGuess ?? `The local council for ${town}`, level: "local", contacts: [] }, known: false };
  };

  const result = (primary: AgencyRef, reason: string, secondary: AgencyRef[] = [], extra: Partial<RoutingResult> = {}): RoutingResult => {
    const confidence = isVerified(primary) ? "verified" : "suggested";
    // Name-only agencies have no verified contacts: BPA (SISPAA) forwards complaints to them.
    if (primary.contacts.length === 0 && !secondary.some((s) => s.id === "bpa") && primary.id !== "bpa") secondary = [...secondary, agencyRef("bpa")];
    return { primary, secondary, confidence, reason, ...extra };
  };

  const viaCouncil = (what: string, secondary: AgencyRef[] = []): RouteOutcome => {
    const lc = localCouncil();
    if ("missing" in lc) return lc;
    const why = lc.known ? `${what} in ${place} → ${lc.ref.name}` : `${what} in ${place} → most likely ${lc.ref.name}`;
    return result(lc.ref, why, secondary);
  };

  switch (cat) {
    case "road_damage": {
      if (!cs.roadType) return { missing: ["roadType"] };
      if (cs.roadType === "federal" || cs.roadType === "state")
        return result(agencyRef("jkr"), `Damage on a ${cs.roadType} road → JKR`);
      if (cs.roadType === "toll")
        return result(agencyRef("llm"), "Damage on a tolled highway → the highway concessionaire, regulated by LLM");
      if (cs.roadType === "unknown") return viaCouncil("Road damage", [agencyRef("jkr")]);
      return viaCouncil("Damage on a town or residential road");
    }
    case "traffic_light":
      if (state?.code === "KUL") return result(agencyRef("klccc"), "Faulty traffic light in Kuala Lumpur → DBKL's KLCCC", council ? [councilRef(council)] : []);
      return viaCouncil("Faulty traffic light");
    case "streetlight": {
      if (!state) return { missing: ["state"] };
      if (state.region === "peninsular")
        return result(agencyRef("tnb"), `Streetlight in Peninsular Malaysia (${state.name}) → TNB`, council ? [councilRef(council)] : []);
      return viaCouncil("Streetlight");
    }
    case "council_public_nuisance":
    case "stray_animals":
    case "abandoned_vehicle":
      return viaCouncil(cat === "stray_animals" ? "Stray animals" : cat === "abandoned_vehicle" ? "Abandoned vehicle" : "Council matter");
    case "rubbish_dumping": {
      if (!state) return { missing: ["state"] };
      if (state.wasteBy === "swcorp") {
        const note = state.code === "KUL" ? " (collected by its contractor Alam Flora)" : "";
        return result(swcorpRef(state), `Rubbish in ${state.name} is managed by SWCorp${note}`);
      }
      return viaCouncil(`Rubbish (${state.name} councils collect their own)`);
    }
    case "power_outage": {
      if (!state) return { missing: ["state"] };
      const a = agencyRef(state.electricityId);
      return result(a, `Electricity in ${state.name} → ${getAgency(state.electricityId).shortName}`);
    }
    case "water_supply": {
      if (!state) return { missing: ["state"] };
      return result(agencyRef(state.waterOperatorId), `Water supply in ${state.name} → ${getAgency(state.waterOperatorId).shortName}`);
    }
    case "sewage": {
      if (!state) return { missing: ["state"] };
      if (state.iwk) return result(agencyRef("iwk"), `Public sewerage in ${state.name} → IWK`);
      return viaCouncil(`Sewage (${state.name} is not served by IWK)`);
    }
    case "public_transport": {
      if (!state) return { missing: ["state"] };
      if (["KUL", "SGR", "PJY"].includes(state.code))
        return result(agencyRef("rapidkl"), "LRT, MRT, monorail and Rapid KL buses in the Klang Valley → Rapid KL", [agencyRef("apad")]);
      return result(agencyRef("apad"), `Public transport in ${state.name} → APAD (land public transport regulator)`);
    }
    case "pollution": return result(agencyRef("jas"), "Pollution → JAS (Department of Environment)");
    case "consumer": return result(agencyRef("kpdn"), "Consumer complaint → KPDN");
    case "telco_internet_courier":
      return result(agencyRef("mcmc"), "Telco, internet or courier → MCMC (complain to the provider first; MCMC needs its reference number)");
    case "jpj": return result(agencyRef("jpj"), "Licence, road tax or vehicle registration → JPJ");
    case "lost_mykad": return result(agencyRef("jpn"), "Lost MyKad → JPN (a police report is needed)", [agencyRef(state?.code === "KUL" ? "pdrm-kl" : "pdrm")]);
    case "online_scam": return result(agencyRef("nsrc"), "Money lost to a scam → call NSRC at 997 now, then make a police report", [agencyRef(state?.code === "KUL" ? "pdrm-kl" : "pdrm")]);
    case "event_road_closure": {
      const police = state?.code === "KUL" ? agencyRef("jspt-kl") : agencyRef("pdrm");
      const r = viaCouncil("Road closure permit for an event", [police]);
      if (!isMissing(r) && state?.code === "KUL") r.reason += " (DBKL's temporary permit covers closures of up to 3 days; JSPT KL manages traffic on the day)";
      return r;
    }
    case "police_non_emergency":
    case "lost_items":
      if (state?.code === "KUL") return result(agencyRef("pdrm-kl"), cat === "lost_items" ? "Lost item in Kuala Lumpur → police report (KL e-Reporting)" : "Non-emergency police matter in Kuala Lumpur → PDRM KL");
      return result(agencyRef("pdrm"), cat === "lost_items" ? "Lost item → police report at the nearest police station" : "Non-emergency police matter → the nearest police station");
    case "flooding":
      if (cs.floodSource === "river") return result(agencyRef("jps"), "River overflow and flood mitigation → JPS");
      if (cs.floodSource === "town_drain") return viaCouncil("Flash flood from blocked town drains");
      return viaCouncil("Flooding", [agencyRef("jps")]);
    case "taxi_ehailing_bus": return result(agencyRef("apad"), "Taxi, e-hailing or express bus → APAD (complain to the operator first)");
    case "no_action_escalation": return result(agencyRef("bpa"), "No action after an earlier complaint → BPA via SISPAA");
    case "family_personal":
      return result(agencyRef("legal-aid"), "Family and personal matters are not accepted by government complaint channels (SISPAA); Legal Aid and JKM can help", [agencyRef("jkm")], { notSubmittable: true });
    case "other": {
      const name = cs.councilGuess ?? cs.subtype ?? "The responsible agency";
      return result({ name, level: "federal", contacts: [] }, `Suggested agency: ${name}. BPA (SISPAA) forwards complaints to the right agency`);
    }
  }
  return result({ name: "The responsible agency", level: "federal", contacts: [] }, "BPA (SISPAA) forwards complaints to the right agency");
}
