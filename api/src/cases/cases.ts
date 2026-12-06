// POST /api/cases and GET /api/cases/{ref} (design.md §3–4, Task 10).
// Routing is recomputed here from the case details, so contacts always come from api/src/data.
import type { Case, CaseState, Lang } from "../shared/types.js";
import { isMissing, route } from "../routing/route.js";
import { isBlockedChannel, isHandoffChannel } from "../shared/delivery.js";
import { makeRef, normalizeRef, REF_RE } from "./ref.js";
import { getStore, type CaseStore } from "./store.js";
import { withLazyStatus } from "./status.js";
import { checkToken, isRespondStatus } from "../notify/token.js";

export class CaseError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export interface CreateCaseRequest {
  caseState: CaseState;
  contact?: { name?: string; phone?: string; email?: string };
}

const LANGS: Lang[] = ["en", "ms", "zh", "ta"];
const clip = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : undefined) || undefined;

function cleanContact(c: unknown): Case["contact"] {
  if (!c || typeof c !== "object") return undefined;
  const o = c as Record<string, unknown>;
  const out = { name: clip(o.name, 120), phone: clip(o.phone, 40), email: clip(o.email, 120) };
  return out.name || out.phone || out.email ? out : undefined;
}

function cleanDetails(d: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!d || typeof d !== "object") return out;
  for (const [k, v] of Object.entries(d as Record<string, unknown>).slice(0, 30)) {
    const val = clip(String(v ?? ""), 500);
    if (k && val) out[k.slice(0, 80)] = val;
  }
  return out;
}

export function buildCase(body: unknown, now: Date, ref: string): Case {
  const b = body as Partial<CreateCaseRequest> | null;
  const cs = b?.caseState;
  if (!cs || typeof cs !== "object") throw new CaseError(400, "bad_request", "caseState is required");
  const routing = route({ ...cs, details: cs.details ?? {}, photos: cs.photos ?? [] });
  if (isMissing(routing)) throw new CaseError(400, "not_routable", `Missing details: ${routing.missing.join(", ")}`);
  if (routing.notSubmittable) throw new CaseError(400, "not_submittable", "This matter can't be submitted as a report");
  // Emergencies (call 999) and handoff-only agencies (MACC): never stored or forwarded.
  if (isBlockedChannel(routing.primary.delivery)) throw new CaseError(400, "not_submittable", "This agency only takes reports through its own channels");

  const at = now.toISOString();
  return {
    ref,
    createdAt: at,
    lang: LANGS.includes(cs.lang as Lang) ? (cs.lang as Lang) : "en",
    requestType: cs.requestType === "application" ? "application" : "complaint",
    category: cs.category!,
    subtype: clip(cs.subtype, 120),
    summary: clip(cs.summary, 500) ?? cs.category!,
    location: cs.location ?? {},
    details: cleanDetails(cs.details),
    photos: Array.isArray(cs.photos) ? cs.photos.filter((p) => typeof p === "string").slice(0, 3) : [],
    routing,
    agencyId: routing.primary.id ?? "bpa",
    contact: cleanContact(b?.contact),
    status: "ROUTED",
    events: [
      { status: "SUBMITTED", at, by: "system" },
      { status: "ROUTED", at, by: "system", note: isHandoffChannel(routing.primary.delivery)
        ? `Prepared for the citizen to send to ${routing.primary.name} (${routing.primary.delivery!.channel})`
        : `Sent to ${routing.primary.name} (simulated)` },
    ],
  };
}

export async function createCase(body: unknown, store: CaseStore = getStore(), now = new Date()): Promise<Case> {
  for (let i = 0; i < 5; i++) {
    const c = buildCase(body, now, makeRef(now));
    if (await store.putNew(c)) return c;
  }
  throw new CaseError(503, "ref_collision", "Could not allocate a reference number. Please try again.");
}

export async function getCase(rawRef: string, store: CaseStore = getStore(), now = new Date()): Promise<Case> {
  const ref = normalizeRef(decodeURIComponent(rawRef));
  if (!REF_RE.test(ref)) throw new CaseError(404, "not_found", "No case with that reference number");
  const c = await store.get(ref);
  if (!c) throw new CaseError(404, "not_found", "No case with that reference number");
  return withLazyStatus(c, now);
}

export const NOTE_MAX = 500;
const DEFAULT_NOTE: Record<string, string> = { REJECTED: "Not our jurisdiction" };

/** Checks a /respond link. Bad or expired tokens are 403s with their own codes so the page can explain. */
export async function getForRespond(rawRef: string, status: unknown, token: unknown, store: CaseStore = getStore(), now = new Date()): Promise<Case> {
  const c = await getCase(rawRef, store, now);
  const check = checkToken(c.ref, String(status ?? ""), token, now);
  if (check === "expired") throw new CaseError(403, "expired_token", "This link has expired. Links in the case email are valid for 7 days.");
  if (check !== "ok") throw new CaseError(403, "bad_token", "This link is not valid.");
  return c;
}

/** Agency update from the email buttons: { status, note?, t }. Adds an agency event; closed cases are final. */
export async function addAgencyEvent(rawRef: string, body: unknown, store: CaseStore = getStore(), now = new Date()): Promise<Case> {
  const b = (body ?? {}) as { status?: unknown; note?: unknown; t?: unknown };
  if (!isRespondStatus(b.status)) throw new CaseError(400, "bad_status", "status must be IN_PROGRESS, RESOLVED or REJECTED");
  // getForRespond applies the lazy RECEIVED, so it is written for real here.
  const c = await getForRespond(rawRef, b.status, b.t, store, now);
  if (c.status === "RESOLVED" || c.status === "REJECTED") throw new CaseError(409, "closed", "This case is already closed.");
  const note = clip(typeof b.note === "string" ? b.note : undefined, NOTE_MAX) ?? DEFAULT_NOTE[b.status];
  const next: Case = {
    ...c,
    status: b.status,
    events: [...c.events, { status: b.status, at: now.toISOString(), by: "agency", ...(note ? { note } : {}) }],
  };
  await store.put(next);
  return next;
}
