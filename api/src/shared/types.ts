// Shared contract between web/ and api/ (design.md §3–4). Imported by web via the @shared path alias.

export type Lang = "en" | "ms" | "zh" | "ta";
export type PreferredLanguage = "auto" | Lang;
export type Level = "federal" | "state" | "local" | "utility" | "emergency";
export type Contact = { kind: "phone" | "whatsapp" | "email" | "web" | "app"; value: string; label?: string };

export type Category =
  | "road_damage" | "traffic_light" | "streetlight" | "council_public_nuisance" | "stray_animals"
  | "rubbish_dumping" | "power_outage" | "water_supply" | "sewage" | "public_transport" | "pollution" | "consumer"
  | "telco_internet_courier" | "jpj" | "lost_mykad" | "online_scam" | "event_road_closure" | "police_non_emergency"
  | "lost_items" | "abandoned_vehicle" | "flooding" | "taxi_ehailing_bus" | "no_action_escalation" | "family_personal" | "other";

export type AgencyRef = {
  id?: string; name: string; level: Level; contacts: Contact[]; website?: string; delivery?: Delivery;
} & Partial<OfficeInfo>;
/** Logo and office map for an agency card (data/agency-directory.csv logo/maps columns). */
export interface OfficeInfo {
  logoUrl: string;             // Google favicon service URL for the agency's site
  mapsUrl: string;             // "Open in Google Maps"
  mapsEmbedUrl: string;        // only when the map query used the full address
  officeAddress: string;
}

// How a case reaches the agency (data/agency-directory.csv, "Delivery" columns).
export type DeliveryChannel =
  | "Email" | "Portal handoff" | "App handoff" | "App / hotline handoff" | "WhatsApp handoff"
  | "Phone handoff" | "Emergency handoff" | "Handoff only - do not auto-send";
export type HubSystem = "SISPAA" | "Talikhidmat" | "i-Adu" | "Adu@KL" | "Own system" | "None";
export interface Delivery {
  dirId: string;               // directory row, e.g. "SGR-002"
  channel: DeliveryChannel;
  hub: HubSystem;
  address: string;             // email, URL, phone or app name as listed. Never sent to automatically.
  notes?: string;
  needsCheck: boolean;         // "Delivery Check" starts with "Needs manual check"
  /** Links for the "Send it yourself" step, derived from address. */
  handoff?: { url?: string; tel?: string; whatsapp?: string };
}

export interface RoutingResult {
  primary: AgencyRef;
  secondary: AgencyRef[];
  confidence: "verified" | "suggested";
  reason: string;
  notSubmittable?: boolean;   // family/personal matters: show contacts, no Submit
}

export interface CaseLocation {
  state?: string; stateCode?: string; city?: string; area?: string; street?: string; landmark?: string;
}

export interface CaseState {
  lang?: Lang;
  requestType?: "complaint" | "application";
  category?: Category;
  subtype?: string;
  summary?: string;
  location?: CaseLocation;
  roadType?: "federal" | "state" | "municipal" | "toll" | "unknown";
  floodSource?: "river" | "town_drain" | "unknown";
  councilGuess?: string;
  details: Record<string, string>;
  photos: string[];
  routing?: RoutingResult;
  stage: "collecting" | "confirming" | "submitted" | "emergency" | "not_applicable";
  ref?: string;
}

export const emptyCaseState = (): CaseState => ({ details: {}, photos: [], stage: "collecting" });

export type ChatMessage = { role: "user" | "assistant"; text: string };

export interface ChatRequest {
  messages: ChatMessage[];
  caseState: CaseState;
  preferredLanguage: PreferredLanguage;
}

// UI blocks emitted by tools (Task 8). Day 1 returns none.
export type UIBlock =
  | { type: "emergency"; kind: string; number: string; tips: string[] }
  | { type: "agency_card"; routing: RoutingResult }
  | { type: "confirm_card"; summary: string; details: Record<string, string> }
  | { type: "info_card"; info: LocalInfo };

// Sample garbage schedules for the demo areas (api/src/data/schedules.json). Not real timetables.
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export interface Schedule {
  id: string; councilId: string; state: StateCode;
  area: string;                // display name
  areaAliases: string[];       // matched against location.area / street / city
  collector: string;           // e.g. "Alam Flora (SWCorp)"
  agencyId: string;            // who takes a missed-collection report (swcorp or the council)
  domestic: { days: Weekday[]; window: string };
  recycling?: { days: Weekday[]; window: string };
  bulky?: { nth: 1 | 2 | 3 | 4; day: Weekday };   // e.g. first Saturday of the month
  sample: true;
}

/** Info card payload (lookup_local_info). Areas without curated data get a generated sample schedule. */
export interface LocalInfo {
  topic: "waste_schedule";
  area: string; city?: string; state: string;
  schedule: Omit<Schedule, "areaAliases">;   // collector "" = an unnamed local council
  /** Who collects / takes missed-collection reports: logo, contacts and office map (from the data files). */
  collectorAgency?: AgencyRef;
}

export interface ChatResponse {
  reply: string;
  blocks: UIBlock[];
  caseState: CaseState;
}

export type Status = "SUBMITTED" | "ROUTED" | "RECEIVED" | "IN_PROGRESS" | "RESOLVED" | "REJECTED";

export interface CaseEvent { status: Status; at: string; by: "system" | "agency"; note?: string }

export interface Case {
  ref: string;
  createdAt: string;
  lang: Lang;
  requestType: "complaint" | "application";
  category: Category;
  subtype?: string;
  summary: string;
  location: CaseLocation;
  details: Record<string, string>;
  photos: string[];
  routing: RoutingResult;
  agencyId: string;
  contact?: { name?: string; phone?: string; email?: string };
  status: Status;
  events: CaseEvent[];
  /** Response only (GET /api/cases/{ref}): short-lived presigned GETs, same order as photos. Never stored. */
  photoUrls?: string[];
}

export interface UploadResponse { key: string; putUrl: string }
export const PHOTO_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

export interface ApiError { error: { code: string; message: string } }

export const LIMITS = { maxMessageChars: 2000, maxMessages: 40, maxPhotos: 3, maxPhotoBytes: 5 * 1024 * 1024 } as const;

// Directory data (api/src/data/*.json, design.md §4). Contacts only from verified sources.
export type StateCode =
  | "JHR" | "KDH" | "KTN" | "MLK" | "NSN" | "PHG" | "PRK" | "PLS" | "PNG" | "SBH" | "SWK" | "SGR" | "TRG" | "KUL" | "LBN" | "PJY";

export interface Agency {
  id: string; dirId?: string; name: string; shortName: string; level: Level;
  handles: string;
  contacts: Contact[];
  verified: boolean; source?: string; verifiedAt?: string;
}

export interface StateInfo {
  code: StateCode; name: string; aliases: string[];
  region: "peninsular" | "sabah" | "sarawak";
  waterOperatorId: string;
  electricityId: "tnb" | "sesb" | "sarawak-energy";
  wasteBy: "swcorp" | "council";
  iwk: boolean;
}

export interface Council {
  id: string; dirId?: string; name: string; shortName?: string; state: StateCode;
  aliases: string[];           // towns / areas / roads that clearly belong to this council
  weakAliases?: string[];      // names shared with other councils (e.g. "Section 14"): count for less
  contacts: Contact[];
  website?: string; verified: boolean; source?: string; verifiedAt?: string;
}

/** One row of data/agency-directory.csv (columns A–R plus the delivery columns). Missing values are omitted. */
export interface DirectoryEntry {
  id: string; state: string; nameMs: string; nameEn: string;
  level: "Local" | "Utility" | "State" | "Federal-branch" | "HQ";
  categories?: string; phone1?: string; phone2?: string; hotline?: string; whatsapp?: string;
  email1?: string; email2?: string; website?: string; portal?: string; address?: string; hours?: string;
  sourceUrl?: string; notes?: string;
  delivery: Delivery;
  hubSource?: string; deliveryCheck?: string;
  logoDomain?: string; logoSource?: string; logoUrl?: string;
  mapsUrl?: string; mapsEmbedUrl?: string; mapsQueryBasis?: string;
}
