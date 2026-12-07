// Converse tools (design.md §6.3). The model fills the case through these tools; route() picks the agency.
// Executors are pure: they take the current CaseState and return the next one plus UI blocks. No AWS calls.
import type { Tool, ToolConfiguration } from "@aws-sdk/client-bedrock-runtime";
import type { CaseLocation, CaseState, Category, Council, Lang, LocalInfo, StateInfo, RoutingResult, Schedule, UIBlock, Weekday } from "../shared/types.js";
import { collectorRef, contains, isMissing, normalize, resolveLocation, route } from "../routing/route.js";
import { councils, getAgency, schedules, states } from "../data/index.js";
import { isBlockedChannel } from "../shared/delivery.js";

export const CATEGORIES = [
  "road_damage", "traffic_light", "streetlight", "council_public_nuisance", "stray_animals",
  "rubbish_dumping", "power_outage", "water_supply", "sewage", "public_transport", "pollution", "consumer",
  "telco_internet_courier", "jpj", "lost_mykad", "online_scam", "event_road_closure", "police_non_emergency",
  "lost_items", "abandoned_vehicle", "flooding", "taxi_ehailing_bus", "no_action_escalation", "family_personal", "other",
] as const satisfies readonly Category[];

const LANGS = ["en", "ms", "zh", "ta"] as const satisfies readonly Lang[];
const REQUEST_TYPES = ["complaint", "application"] as const;
const ROAD_TYPES = ["federal", "state", "municipal", "toll", "unknown"] as const;
const FLOOD_SOURCES = ["river", "town_drain", "unknown"] as const;
const INFO_TOPICS = ["waste_schedule", "other"] as const;
const EMERGENCY_KINDS = ["medical", "fire", "gas", "flood", "trapped", "electrical", "scam"] as const;
const LOCATION_FIELDS = ["state", "city", "area", "street", "landmark"] as const satisfies readonly (keyof CaseLocation)[];

const MAX_TEXT = 300;
const MAX_DETAILS = 30;

const str = (description: string) => ({ type: "string", description });
const enumOf = (values: readonly string[], description: string) => ({ type: "string", enum: [...values], description });

const TOOLS: Tool[] = [
  {
    toolSpec: {
      name: "flag_emergency",
      description:
        "Call FIRST when someone is injured, unconscious, not breathing, bleeding badly, or there is a fire, gas leak, flood danger, someone trapped or live electrical danger (kind=medical/fire/gas/flood/trapped/electrical: the app shows a red 999 banner). Also call it with kind=scam when money was just transferred to a scammer (the app shows NSRC 997 and the complaint can continue).",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            kind: enumOf(EMERGENCY_KINDS, "Type of emergency"),
            lang: enumOf(LANGS, "Language of the user's latest message"),
            tips: { type: "array", items: { type: "string" }, maxItems: 3, description: "1-2 short safety tips in the user's language" },
          },
          required: ["kind", "tips", "lang"],
        },
      },
    },
  },
  {
    toolSpec: {
      name: "update_case",
      description:
        "Record what you have learned about the user's case. Call it as soon as the user describes any issue, before replying, and again whenever new details arrive. This includes family or personal matters (custody, divorce, child maintenance/nafkah, inheritance): call it with category family_personal, because that is the only way the user sees the Legal Aid and JKM contacts. Pass only new or changed fields. The system decides the responsible agency and shows the user an agency card with its contacts. The result gives you the agency name to mention (routing.agency) and any details still missing for routing (missing).",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            lang: enumOf(LANGS, "Language of the user's latest message"),
            requestType: enumOf(REQUEST_TYPES, "complaint, or application for a permit (e.g. event road closure)"),
            category: enumOf(CATEGORIES, "The checklist category that matches the issue by meaning. family_personal for family or personal legal/welfare matters. other when no checklist fits."),
            subtype: str("Short label for the specific problem, e.g. 'pothole', 'blocked drain', 'no water'"),
            summary: str("One-line summary of the issue in the user's language"),
            location: {
              type: "object",
              description: "Where the issue is. Fill what the user said; Malaysian state names as the user gave them are fine.",
              properties: {
                state: str("State or federal territory, e.g. Selangor, Kuala Lumpur, Penang"),
                city: str("City or town, e.g. Petaling Jaya, George Town"),
                area: str("Neighbourhood, taman or section, e.g. SS2, Taman Tun Dr Ismail, Bayan Lepas"),
                street: str("Road or street name"),
                landmark: str("Nearest landmark"),
              },
            },
            roadType: enumOf(ROAD_TYPES, "For road_damage: federal or state main road (JKR), municipal town/residential road (council), toll highway, or unknown if the user doesn't know"),
            floodSource: enumOf(FLOOD_SOURCES, "For flooding: overflowing river, blocked town drains, or unknown"),
            councilGuess: str("Your best guess of the responsible body's name when the place or agency may not be in the system (e.g. 'Majlis Perbandaran Sibu'); for category other, the agency you think is most likely responsible"),
            details: {
              type: "object",
              additionalProperties: { type: "string" },
              description: "Checklist answers as short label -> answer pairs in the user's language, e.g. {\"Size\": \"about 1 m wide\", \"Since\": \"last Monday\"}",
            },
          },
          required: ["lang"],
        },
      },
    },
  },
  {
    toolSpec: {
      name: "ready_to_confirm",
      description:
        "Call when the checklist for the issue is complete. The app shows the user a confirmation card with a Submit button. If the result lists missing items, ask the user for them first.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            summary: str("Short bullet-point summary of the case in the user's language"),
            lang: enumOf(LANGS, "Language of the user's latest message"),
            details: { type: "object", additionalProperties: { type: "string" }, description: "Final checklist answers, label -> answer, in the user's language" },
          },
          required: ["summary", "lang"],
        },
      },
    },
  },
];

TOOLS.push({
  toolSpec: {
    name: "lookup_local_info",
    description:
      "Call for an information question (not a complaint), such as when the garbage truck comes, as soon as the user has named an area, taman, section or town, even without a city or state: the system knows where many areas are and tells you if it needs the state. Use topic waste_schedule for rubbish, recycling or bulky-waste collection; other for anything else. If found, the app shows the user an info card with the sample schedule. If not found, the result tells you what to do. If the result lists missing details, ask for them one at a time.",
    inputSchema: {
      json: {
        type: "object",
        properties: {
          topic: enumOf(INFO_TOPICS, "waste_schedule for rubbish/recycling/bulky-waste collection days; other for any other information question"),
          lang: enumOf(LANGS, "Language of the user's latest message"),
          area: str("Neighbourhood, taman or section, e.g. Taman Tun Dr Ismail, SS2, Bayan Lepas"),
          city: str("City or town, e.g. Kuala Lumpur, Petaling Jaya, George Town"),
          state: str("State or federal territory, e.g. Kuala Lumpur, Selangor, Penang"),
        },
        required: ["topic", "lang"],
      },
    },
  },
});

export const toolConfig: ToolConfiguration = { tools: TOOLS };

// ---------- executors ----------

export class ToolInputError extends Error {}

export interface ToolContext { caseState: CaseState; blocks: UIBlock[] }

type Input = Record<string, unknown>;

const oneOf = <T extends string>(values: readonly T[], v: unknown, field: string): T | undefined => {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || !values.includes(v as T)) throw new ToolInputError(`${field} must be one of: ${values.join(", ")}`);
  return v as T;
};
const text = (v: unknown, field: string): string | undefined => {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string") throw new ToolInputError(`${field} must be a string`);
  const t = v.trim().slice(0, MAX_TEXT);
  return t || undefined;
};
function stringMap(v: unknown, field: string): Record<string, string> {
  if (v === undefined || v === null) return {};
  if (typeof v !== "object" || Array.isArray(v)) throw new ToolInputError(`${field} must be an object of label -> answer strings`);
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v as Input)) {
    const key = k.trim().slice(0, 60);
    if (!key || val === undefined || val === null) continue;
    out[key] = String(val).trim().slice(0, MAX_TEXT);
  }
  return out;
}
function mergeDetails(prev: Record<string, string> | undefined, add: Record<string, string>): Record<string, string> {
  const merged = { ...(prev ?? {}), ...add };
  return Object.fromEntries(Object.entries(merged).slice(0, MAX_DETAILS));
}

const routingKey = (r?: RoutingResult) =>
  r ? JSON.stringify([r.primary.id ?? r.primary.name, r.confidence, r.secondary.map((s) => s.id ?? s.name), r.notSubmittable ?? false]) : "";

/** Emergency and handoff-only agencies (MACC): nothing is submitted through TownHall GPT. */
const BLOCKED_NEXT = (r: RoutingResult) => r.primary.delivery?.channel === "Emergency handoff"
  ? "Tell the user to call 999 now (the card has the button). This is not filed as a report. Do not collect details or offer submission."
  : "Explain in one or two sentences that this agency only accepts reports through its own official channels, shown on the card, and that TownHall GPT does not store or forward them. Do not collect details or offer submission.";

/** What the model sees: names and reasons only, never contacts. */
export function routingForModel(r: RoutingResult) {
  return {
    agency: r.primary.name,
    level: r.primary.level,
    confidence: r.confidence,
    reason: r.reason,
    alsoShownOnCard: r.secondary.map((s) => s.name),
    ...(r.notSubmittable || isBlockedChannel(r.primary.delivery) ? { notSubmittable: true } : {}),
  };
}

/** Every tool reports the language of the user's latest message: the cards are drawn in it. */
function setLang(input: Input, ctx: ToolContext) {
  const lang = oneOf(LANGS, input.lang, "lang");
  if (lang) ctx.caseState = { ...ctx.caseState, lang };
  return lang;
}

function flagEmergency(input: Input, ctx: ToolContext) {
  setLang(input, ctx);
  const kind = oneOf(EMERGENCY_KINDS, input.kind, "kind");
  if (!kind) throw new ToolInputError("kind is required");
  const tips = Array.isArray(input.tips) ? input.tips.filter((t): t is string => typeof t === "string" && !!t.trim()).slice(0, 3) : [];
  const number = kind === "scam" ? "997" : "999";
  ctx.blocks.push({ type: "emergency", kind, number, tips });
  if (kind !== "scam") ctx.caseState = { ...ctx.caseState, stage: "emergency" };
  return kind === "scam"
    ? { ok: true, shown: "NSRC 997 banner", next: "Tell the user to call 997 now, then continue collecting the scam details." }
    : { ok: true, shown: "999 emergency banner", next: "Reply only with the emergency message. Do not continue the complaint." };
}

function updateCase(input: Input, ctx: ToolContext) {
  const prev = ctx.caseState;
  const next: CaseState = { ...prev, details: prev.details ?? {}, photos: prev.photos ?? [] };

  const lang = oneOf(LANGS, input.lang, "lang"); if (lang) next.lang = lang;
  const requestType = oneOf(REQUEST_TYPES, input.requestType, "requestType"); if (requestType) next.requestType = requestType;
  const category = oneOf(CATEGORIES, input.category, "category"); if (category) next.category = category;
  const roadType = oneOf(ROAD_TYPES, input.roadType, "roadType"); if (roadType) next.roadType = roadType;
  const floodSource = oneOf(FLOOD_SOURCES, input.floodSource, "floodSource"); if (floodSource) next.floodSource = floodSource;
  for (const f of ["subtype", "summary", "councilGuess"] as const) { const v = text(input[f], f); if (v) next[f] = v; }

  if (input.location !== undefined && input.location !== null) {
    if (typeof input.location !== "object" || Array.isArray(input.location)) throw new ToolInputError("location must be an object");
    const loc: CaseLocation = { ...(prev.location ?? {}) };
    const given = input.location as Input;
    for (const f of LOCATION_FIELDS) { const v = text(given[f], `location.${f}`); if (v) loc[f] = v; }
    // A new state invalidates the cached state code.
    if (given.state !== undefined) delete loc.stateCode;
    next.location = loc;
  }
  next.details = mergeDetails(next.details, stringMap(input.details, "details"));

  const outcome = route(next);
  if (isMissing(outcome)) {
    next.routing = undefined;
  } else {
    next.routing = outcome;
  }
  const blocked = isBlockedChannel(next.routing?.primary.delivery);
  if (next.stage !== "submitted") next.stage = next.routing?.notSubmittable || blocked ? "not_applicable" : "collecting";

  if (next.routing && routingKey(next.routing) !== routingKey(prev.routing)) ctx.blocks.push({ type: "agency_card", routing: next.routing });
  ctx.caseState = next;

  if (isMissing(outcome)) return { ok: true, routing: null, missing: outcome.missing, next: "Ask the user for the missing details, one question at a time." };
  return {
    ok: true,
    routing: routingForModel(outcome),
    missing: [],
    next: outcome.notSubmittable
      ? "Explain that SISPAA does not accept this and the card shows Legal Aid and JKM. Do not collect details or offer submission."
      : blocked ? BLOCKED_NEXT(outcome)
      : "Mention the agency by this name (the card shows its contacts), then continue the checklist.",
  };
}

function readyToConfirm(input: Input, ctx: ToolContext) {
  const summary = text(input.summary, "summary");
  if (!summary) throw new ToolInputError("summary is required");
  setLang(input, ctx);
  const cs = { ...ctx.caseState };
  const details = mergeDetails(cs.details, stringMap(input.details, "details"));

  if (!cs.routing) {
    const r = route(cs);
    if (isMissing(r)) {
      ctx.caseState = { ...cs, details };
      return { ok: false, missing: r.missing, next: "Ask the user for the missing details first, then call update_case and ready_to_confirm again." };
    }
    cs.routing = r;
    ctx.blocks.push({ type: "agency_card", routing: r });
  }
  if (isBlockedChannel(cs.routing!.primary.delivery)) return { ok: false, notSubmittable: true, next: BLOCKED_NEXT(cs.routing!) };
  if (cs.routing!.notSubmittable) return { ok: false, notSubmittable: true, next: "This matter cannot be submitted. Point the user to the Legal Aid and JKM contacts on the card." };

  ctx.caseState = { ...cs, details, summary: cs.summary ?? summary, stage: "confirming" };
  ctx.blocks.push({ type: "confirm_card", summary, details });
  return { ok: true, shown: "confirmation card with a Submit button", next: "Ask the user in one short sentence to check the card and tap Submit, or tell you what to change." };
}

// ---------- lookup_local_info (Task 11) ----------

const ORDINAL = ["", "first", "second", "third", "fourth"];
const DAY_NAME: Record<Weekday, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
const days = (d: Weekday[]) => d.map((x) => DAY_NAME[x]).join(", ");

/** The sample schedule for a place: the area (or street) first; the city only when no area was given. */
export function findSchedule(loc: CaseLocation, stateCode?: string): Schedule | undefined {
  const pool = stateCode ? schedules.filter((s) => s.state === stateCode) : schedules;
  const fields = loc.area || loc.street ? [loc.area, loc.street] : [loc.city];
  let best: { s: Schedule; len: number } | undefined;
  for (const text of fields.map(normalize).filter(Boolean)) {
    for (const s of pool) for (const a of s.areaAliases) {
      if (contains(text, normalize(a)) && (!best || a.length > best.len)) best = { s, len: a.length };
    }
    if (best) break;
  }
  return best?.s;
}

// Areas without curated data get a made-up but stable sample schedule (demo): the same area always
// gives the same days. Who collects still comes from the routing data, never from the model.
const PATTERNS: Weekday[][] = [["mon", "wed", "fri"], ["tue", "thu", "sat"], ["mon", "thu"], ["tue", "fri"], ["wed", "sat"]];
const WINDOWS = ["07:00-11:00", "07:30-12:00", "08:00-12:00", "06:30-10:30"];
const ALL_DAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat"];

function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
  return h;
}

export function generatedSchedule(loc: CaseLocation, state: StateInfo, council?: Council): Schedule {
  const h = hash(`${normalize(loc.area)}|${normalize(loc.city)}|${state.code}`);
  const domestic = PATTERNS[h % PATTERNS.length];
  const free = ALL_DAYS.filter((d) => !domestic.includes(d));
  const swcorp = state.wasteBy === "swcorp";
  return {
    id: `generated-${h.toString(36)}`, councilId: council?.id ?? "", state: state.code,
    area: [loc.area, loc.city && loc.city !== loc.area ? loc.city : undefined].filter(Boolean).join(", "),
    areaAliases: [],
    // Empty collector = an unnamed local council: the card says "the local council for {area}" in the user's language
    collector: swcorp ? (state.code === "KUL" ? "Alam Flora (SWCorp)" : getAgency("swcorp").shortName) : council?.name ?? "",
    agencyId: swcorp ? "swcorp" : council?.id ?? "",
    domestic: { days: domestic, window: WINDOWS[(h >>> 4) % WINDOWS.length] },
    recycling: { days: [free[(h >>> 8) % free.length]], window: "08:00-12:00" },
    bulky: { nth: (((h >>> 12) % 4) + 1) as 1 | 2 | 3 | 4, day: (h >>> 16) % 2 ? "sat" : "sun" },
    sample: true,
  };
}

/** Keep the place for a follow-up report ("Report a missed collection"), unless a case is already under way. */
function keepPlace(ctx: ToolContext, location: CaseLocation) {
  const cs = ctx.caseState;
  if (!cs.category || cs.stage === "submitted") ctx.caseState = { ...cs, location };
}

function lookupLocalInfo(input: Input, ctx: ToolContext) {
  const topic = oneOf(INFO_TOPICS, input.topic, "topic");
  if (!topic) throw new ToolInputError("topic is required");
  setLang(input, ctx);
  const loc: CaseLocation = {};
  for (const f of ["state", "city", "area"] as const) { const v = text(input[f], f); if (v) loc[f] = v; }

  const demoData = "Answer with plausible sample information for this place, labelled '(demo data)' in the user's language, and name the body that would normally provide it. Never invent phone numbers, emails or websites.";
  if (topic === "other") return { found: false, next: demoData };
  if (!loc.area && !loc.city) return { found: false, missing: ["area"], next: "Ask which area or taman they live in." };

  const { state, council } = resolveLocation(loc);
  let schedule = findSchedule(loc, state?.code);
  if (!schedule) {
    if (!state) return { found: false, missing: ["state"], next: "Ask which state or city this is in, then call lookup_local_info again." };
    if (!loc.area) return { found: false, missing: ["area"], next: "Ask which area or taman they live in." };
    schedule = generatedSchedule(loc, state, council);
  }

  const stateName = state?.name ?? schedule.state;
  const { areaAliases: _a, ...shown } = schedule;
  const collectorAgency = collectorRef(schedule.agencyId, state ?? states.find((x) => x.code === schedule!.state));
  const info: LocalInfo = { topic: "waste_schedule", area: schedule.area, ...(loc.city ? { city: loc.city } : {}), state: stateName, schedule: shown, ...(collectorAgency ? { collectorAgency } : {}) };
  ctx.blocks.push({ type: "info_card", info });

  keepPlace(ctx, { ...loc, area: loc.area ?? schedule.area, state: loc.state ?? stateName });

  const councilName = councils.find((c) => c.id === schedule.councilId)?.name;
  const reportTo = schedule.agencyId === "swcorp" ? getAgency("swcorp").shortName
    : councilName ?? `the local council for ${loc.city ?? loc.area}`;
  return {
    found: true,
    sample: true,
    area: schedule.area,
    collector: schedule.collector || reportTo,
    domesticWaste: `${days(schedule.domestic.days)}, ${schedule.domestic.window}`,
    ...(schedule.recycling ? { recycling: `${days(schedule.recycling.days)}, ${schedule.recycling.window}` } : {}),
    ...(schedule.bulky ? { bulkyWaste: `${ORDINAL[schedule.bulky.nth]} ${DAY_NAME[schedule.bulky.day]} of each month` } : {}),
    missedCollectionsGoTo: reportTo,
    shown: "info card with the full sample schedule",
    next: "In one or two plain sentences in the user's language, give the household waste days and the collector and say it is a sample schedule. No list or headings: the card shows the details. Then offer to report a missed collection. Do not call update_case unless the user decides to report.",
  };
}

const EXECUTORS: Record<string, (input: Input, ctx: ToolContext) => unknown> = {
  flag_emergency: flagEmergency,
  update_case: updateCase,
  ready_to_confirm: readyToConfirm,
  lookup_local_info: lookupLocalInfo,
};

/** Runs one tool call. Errors go back to the model as the tool result so it can retry (design.md §6.2 step 5). */
export function runTool(name: string, input: unknown, ctx: ToolContext): { result: Record<string, unknown>; isError: boolean } {
  const exec = EXECUTORS[name];
  if (!exec) return { result: { error: `Unknown tool ${name}. Available: ${Object.keys(EXECUTORS).join(", ")}` }, isError: true };
  if (!input || typeof input !== "object" || Array.isArray(input)) return { result: { error: "Tool input must be a JSON object" }, isError: true };
  try {
    return { result: exec(input as Input, ctx) as Record<string, unknown>, isError: false };
  } catch (err) {
    if (err instanceof ToolInputError) return { result: { error: err.message }, isError: true };
    throw err;
  }
}
