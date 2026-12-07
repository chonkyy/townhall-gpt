// Case email for Email-channel agencies (design.md §4 "Delivery channels", §10 demo script).
// SAFETY: every email goes to DEMO_AGENCY_INBOX. The agency's real address only appears in the body.
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import type { Case } from "../shared/types.js";
import { isEmailChannel } from "../shared/delivery.js";
import { makeToken, type RespondStatus } from "./token.js";

export interface EmailConfig { from: string; demoInbox: string; appUrl: string; region: string; secret: string }

/** Reads the email settings from env. Returns null (email off) when any is missing. */
export function emailConfig(env = process.env): EmailConfig | null {
  const { SES_FROM, DEMO_AGENCY_INBOX, APP_URL, RESPOND_SECRET } = env;
  if (!SES_FROM || !DEMO_AGENCY_INBOX || !APP_URL || !RESPOND_SECRET) return null;
  return { from: SES_FROM, demoInbox: DEMO_AGENCY_INBOX, appUrl: APP_URL.replace(/\/+$/, ""), region: env.SES_REGION || "ap-southeast-1", secret: RESPOND_SECRET };
}

const h = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const human = (k: string) => k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const mytTime = (iso: string) =>
  new Date(iso).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "medium", timeStyle: "short" }) + " MYT";

export const BUTTONS: { status: RespondStatus; label: string; color: string }[] = [
  { status: "IN_PROGRESS", label: "In progress", color: "#2F6FB0" },
  { status: "RESOLVED", label: "Resolved", color: "#2E7D4F" },
  { status: "REJECTED", label: "Not our jurisdiction", color: "#8A5A2B" },
];

export function respondUrl(c: Case, status: RespondStatus, cfg: Pick<EmailConfig, "appUrl" | "secret">, now = new Date()): string {
  const t = makeToken(c.ref, status, now, cfg.secret);
  return `${cfg.appUrl}/respond/${encodeURIComponent(c.ref)}?s=${status}&t=${encodeURIComponent(t)}`;
}

export function caseEmail(c: Case, cfg: Pick<EmailConfig, "appUrl" | "secret">, now = new Date()) {
  const p = c.routing.primary;
  const loc = c.location ?? {};
  const place = [loc.street, loc.area, loc.city, loc.state].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(", ");
  const map = place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place + (loc.landmark ? ` ${loc.landmark}` : ""))}` : "";
  const details = Object.entries(c.details ?? {});
  const category = human(c.category) + (c.subtype ? ` (${c.subtype})` : "");
  const realAddress = p.delivery?.address ?? "";
  const links = BUTTONS.map((b) => ({ ...b, url: respondUrl(c, b.status, cfg, now) }));
  const subject = `[Demo] New complaint ${c.ref}: ${category}${place ? ` – ${place}` : ""}`.slice(0, 180);

  const row = (k: string, v: string) =>
    `<tr><td style="padding:6px 12px 6px 0;color:#666;vertical-align:top;white-space:nowrap">${h(k)}</td><td style="padding:6px 0;vertical-align:top">${v}</td></tr>`;
  const html = `<!DOCTYPE html><html><body style="margin:0;background:#f4f4f2;font-family:Arial,Helvetica,sans-serif;color:#222">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:10px;border:1px solid #e3e3e0">
<tr><td style="padding:14px 24px;background:#fff4d6;border-radius:10px 10px 0 0;font-size:13px;color:#7a5b00"><strong>DEMO</strong> – sent by TownHall GPT to a demo inbox, not to the agency.</td></tr>
<tr><td style="padding:20px 24px 4px">
  <div style="font-size:13px;color:#666">New complaint for ${h(p.name)}</div>
  <h1 style="font-size:20px;margin:6px 0 4px">${h(c.summary)}</h1>
  <div style="font-size:15px;font-family:Consolas,Menlo,monospace;letter-spacing:.5px">${h(c.ref)}</div>
</td></tr>
<tr><td style="padding:12px 24px"><table role="presentation" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.45">
  ${row("Reference no.", `<strong>${h(c.ref)}</strong>`)}
  ${row("Category", h(category))}
  ${place ? row("Location", `${h(place)}${loc.landmark ? ` (${h(loc.landmark)})` : ""}<br><a href="${h(map)}" style="color:#2F6FB0">Open in Google Maps</a>`) : ""}
  ${details.map(([k, v]) => row(k, h(v))).join("")}
  ${c.photos?.length ? row("Photos", `${c.photos.length} attached (open an update link below to view)`) : ""}
  ${row("Submitted", h(mytTime(c.createdAt)))}
  ${c.contact && Object.keys(c.contact).length ? row("Complainant", h(Object.values(c.contact).join(" · "))) : ""}
</table></td></tr>
<tr><td style="padding:8px 24px 4px;font-size:14px"><strong>Update the citizen</strong> (one tap, then add a note):</td></tr>
<tr><td style="padding:6px 24px 18px">
  ${links.map((b) => `<a href="${h(b.url)}" style="display:inline-block;margin:4px 6px 4px 0;padding:11px 16px;background:${b.color};color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:bold">${h(b.label)}</a>`).join("")}
</td></tr>
<tr><td style="padding:12px 24px 18px;border-top:1px solid #eee;font-size:12px;color:#777;line-height:1.5">
  Would be delivered to: ${h(realAddress)}${p.delivery?.hub && p.delivery.hub !== "None" && p.delivery.hub !== "Own system" ? ` (tracked in ${h(p.delivery.hub)})` : ""}<br>
  Collected and routed by TownHall GPT. Links expire in 7 days.<br>
  <strong>Demo – not sent to the agency.</strong>
</td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    "DEMO – sent by TownHall GPT to a demo inbox, not to the agency.",
    "",
    `New complaint for ${p.name}`,
    c.summary,
    "",
    `Reference no.: ${c.ref}`,
    `Category: ${category}`,
    place ? `Location: ${place}${loc.landmark ? ` (${loc.landmark})` : ""}` : "",
    map ? `Map: ${map}` : "",
    ...details.map(([k, v]) => `${k}: ${v}`),
    c.photos?.length ? `Photos: ${c.photos.length} attached (open an update link to view)` : "",
    `Submitted: ${mytTime(c.createdAt)}`,
    "",
    "Update the citizen:",
    ...links.map((b) => `${b.label}: ${b.url}`),
    "",
    `Would be delivered to: ${realAddress}`,
    "Demo – not sent to the agency.",
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");

  return { subject, html, text };
}

let ses: SESv2Client | undefined;

/** Sends the case email for Email-channel agencies. Never throws: the citizen's submission must not depend on it. */
export async function notifyAgency(c: Case, cfg = emailConfig(), client?: SESv2Client): Promise<"sent" | "skipped" | "failed"> {
  if (!cfg || !isEmailChannel(c.routing.primary)) return "skipped";
  try {
    const { subject, html, text } = caseEmail(c, cfg);
    const sender = client ?? (ses ??= new SESv2Client({ region: cfg.region }));
    await sender.send(new SendEmailCommand({
      FromEmailAddress: cfg.from,
      Destination: { ToAddresses: [cfg.demoInbox] },  // never the agency's real address
      Content: { Simple: { Subject: { Data: subject, Charset: "UTF-8" }, Body: { Html: { Data: html, Charset: "UTF-8" }, Text: { Data: text, Charset: "UTF-8" } } } },
    }), { abortSignal: AbortSignal.timeout(5000) });
    return "sent";
  } catch (err) {
    console.error(JSON.stringify({ route: "cases.email", ref: c.ref, error: String((err as Error)?.message ?? err) }));
    return "failed";
  }
}
