// Turns data/agency-directory.csv (the "Directory" sheet) into DirectoryEntry records.
// Used by scripts/import-directory.ts (writes directory.json) and by the tests (checks the JSON is in sync).
import type { Delivery, DeliveryChannel, DirectoryEntry, HubSystem } from "../shared/types.js";

export const CHANNELS: DeliveryChannel[] = [
  "Email", "Portal handoff", "App handoff", "App / hotline handoff", "WhatsApp handoff",
  "Phone handoff", "Emergency handoff", "Handoff only - do not auto-send",
];
const HUBS: HubSystem[] = ["SISPAA", "Talikhidmat", "i-Adu", "Adu@KL", "Own system", "None"];
const LEVELS = ["Local", "Utility", "State", "Federal-branch", "HQ"] as const;

/** RFC 4180 CSV: quoted fields, "" escapes, newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const value = (v: string | undefined) => {
  const t = (v ?? "").trim();
  return t && t.toUpperCase() !== "NOT FOUND" ? t : undefined;
};

const URL_RE = /https?:\/\/[^\s,;)]+/i;
const PHONE_RE = /\+?\d[\d -]{3,}\d/;
const digits = (s: string) => s.replace(/[^\d+]/g, "");
/** wa.me wants the international number without + or the trunk 0: 013-856 0755 → 60138560755. */
const waNumber = (s: string) => {
  const d = digits(s).replace(/^\+/, "");
  return d.startsWith("60") ? d : d.startsWith("0") ? `6${d}` : d;
};

/** Links for the "Send it yourself" step. Email channels need none. */
export function deriveHandoff(channel: DeliveryChannel, address: string, fallbackUrl?: string): Delivery["handoff"] {
  if (channel === "Email") return undefined;
  if (channel === "Emergency handoff") return { tel: "999" };
  const url = address.match(URL_RE)?.[0] ?? (channel !== "Phone handoff" && channel !== "WhatsApp handoff" ? fallbackUrl : undefined);
  const phone = URL_RE.test(address) ? undefined : address.match(PHONE_RE)?.[0];
  const out: NonNullable<Delivery["handoff"]> = {};
  if (url) out.url = url;
  if (channel === "WhatsApp handoff" && phone) out.whatsapp = waNumber(phone);
  else if (phone && channel !== "Handoff only - do not auto-send") out.tel = digits(phone);
  return Object.keys(out).length ? out : undefined;
}

export const LOGO_PREFIX = "https://www.google.com/s2/favicons?";
export const MAPS_PREFIX = "https://www.google.com/maps/";
export const EMBED_PREFIX = "https://maps.google.com/maps?";
const safeUrl = (v: string | undefined, prefix: string, must = "") =>
  v && v.startsWith(prefix) && v.includes(must) && !/[\s"'<>]/.test(v) ? v : undefined;

export function toDirectory(csvText: string): DirectoryEntry[] {
  const [header, ...rows] = parseCsv(csvText);
  const col = (name: string) => {
    const i = header.findIndex((h) => h.trim() === name);
    if (i < 0) throw new Error(`Missing column: ${name}`);
    return i;
  };
  const C = {
    id: col("ID"), state: col("State"), ms: col("Agency Name (Malay)"), en: col("Agency Name (English)"), level: col("Level"),
    categories: col("Complaint Categories"), phone1: col("Phone 1"), phone2: col("Phone 2"), hotline: col("Hotline / Toll-free"),
    whatsapp: col("WhatsApp"), email1: col("Email 1"), email2: col("Email 2"), website: col("Website"),
    portal: col("Complaint Portal / App"), address: col("Address"), hours: col("Operating Hours"), source: col("Source URL"),
    notes: col("Notes"), channel: col("Delivery Channel"), hub: col("Hub System"), hubSource: col("Hub Source"),
    dAddress: col("Delivery Address"), dNotes: col("Delivery Notes"), dCheck: col("Delivery Check"),
    logoDomain: col("Logo Domain"), logoSource: col("Logo Source"), logoUrl: col("Logo URL"),
    mapsUrl: col("Google Maps URL"), mapsEmbed: col("Maps Embed URL"), mapsBasis: col("Maps Query Basis"),
  };

  return rows.map((r) => {
    const get = (i: number) => value(r[i]);
    const id = get(C.id);
    if (!id) throw new Error(`Row without ID: ${r.join(",").slice(0, 80)}`);
    const channel = (r[C.channel] ?? "").trim() as DeliveryChannel;
    if (!CHANNELS.includes(channel)) throw new Error(`${id}: unknown delivery channel "${channel}"`);
    const hub = ((r[C.hub] ?? "").trim() || "None") as HubSystem;
    if (!HUBS.includes(hub)) throw new Error(`${id}: unknown hub "${hub}"`);
    const level = (r[C.level] ?? "").trim() as DirectoryEntry["level"];
    if (!LEVELS.includes(level)) throw new Error(`${id}: unknown level "${level}"`);

    const address = get(C.dAddress) ?? "";
    const check = get(C.dCheck);
    const website = get(C.website);
    const portal = get(C.portal);
    const fallbackUrl = [portal, website].map((v) => v?.match(URL_RE)?.[0]).find(Boolean);
    const handoff = deriveHandoff(channel, address, fallbackUrl);
    const delivery: Delivery = {
      dirId: id, channel, hub, address,
      ...(get(C.dNotes) ? { notes: get(C.dNotes) } : {}),
      needsCheck: /^needs manual check/i.test(check ?? ""),
      ...(handoff ? { handoff } : {}),
    };

    const entry: DirectoryEntry = {
      id, state: get(C.state) ?? "", nameMs: get(C.ms) ?? "", nameEn: get(C.en) ?? "", level, delivery,
    };
    const optional: [keyof DirectoryEntry, number][] = [
      ["categories", C.categories], ["phone1", C.phone1], ["phone2", C.phone2], ["hotline", C.hotline], ["whatsapp", C.whatsapp],
      ["email1", C.email1], ["email2", C.email2], ["website", C.website], ["portal", C.portal], ["address", C.address],
      ["hours", C.hours], ["sourceUrl", C.source], ["notes", C.notes], ["hubSource", C.hubSource], ["deliveryCheck", C.dCheck],
    ];
    for (const [k, i] of optional) { const v = get(i); if (v) (entry as unknown as Record<string, string>)[k] = v; }
    // Logo and map URLs end up in <img src> / <iframe src>: keep only the expected Google URLs.
    const logoDomain = get(C.logoDomain), logoSource = get(C.logoSource), mapsBasis = get(C.mapsBasis);
    const logoUrl = safeUrl(get(C.logoUrl), LOGO_PREFIX);
    const mapsUrl = safeUrl(get(C.mapsUrl), MAPS_PREFIX);
    const mapsEmbedUrl = safeUrl(get(C.mapsEmbed), EMBED_PREFIX, "output=embed");
    Object.assign(entry,
      logoDomain ? { logoDomain } : {}, logoSource ? { logoSource } : {}, logoUrl ? { logoUrl } : {},
      mapsUrl ? { mapsUrl } : {}, mapsEmbedUrl ? { mapsEmbedUrl } : {}, mapsBasis ? { mapsQueryBasis: mapsBasis } : {});
    return entry;
  });
}
