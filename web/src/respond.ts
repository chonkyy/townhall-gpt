// Agency response page: /respond/{ref}?s={status}&t={token}, opened from the buttons in the case email.
// No login: the signed token is the permission. Submitting adds an agency event; Track picks it up within 10 s.
import { esc, placeText, thumbsHtml } from "./cards";

type Status = "IN_PROGRESS" | "RESOLVED" | "REJECTED";
const LABEL: Record<string, string> = {
  SUBMITTED: "Submitted", ROUTED: "Sent to agency", RECEIVED: "Received",
  IN_PROGRESS: "In progress", RESOLVED: "Resolved", REJECTED: "Not our jurisdiction",
};
const NOTE_HINT: Record<Status, string> = {
  IN_PROGRESS: "e.g. Team scheduled for Thursday",
  RESOLVED: "e.g. Pothole patched on 7 Dec",
  REJECTED: "e.g. This is a federal road: please contact JKR",
};

interface RespondCase {
  ref: string; summary: string; category: string; subtype?: string; createdAt: string; status: string; agency: string;
  location: Record<string, string>; details: Record<string, string>; closed: boolean;
  lastEvent?: { status: string; note?: string; at: string };
  photoUrls?: string[];
}

const ref = decodeURIComponent(location.pathname.split("/")[2] ?? "");
const q = new URLSearchParams(location.search);
const status = q.get("s") as Status;
const token = q.get("t") ?? "";
const human = (k: string) => k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const when = (iso: string) => new Date(iso).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "medium", timeStyle: "short" });

document.title = `Update ${ref} · TownhallGPT (demo)`;
document.body.innerHTML = `<main class="respond"><div class="respond-banner">Demo agency view. Not an official government service.</div><div id="respondBody"><p class="dim">Loading…</p></div></main>`;
const body = document.getElementById("respondBody")!;

async function call(url: string, init?: RequestInit) {
  const res = await fetch(url, { ...init, headers: { "content-type": "application/json" } });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw Object.assign(new Error(data?.error?.message ?? "Something went wrong. Please try again."), { code: data?.error?.code });
  return data;
}

function caseHtml(c: RespondCase) {
  const place = placeText(c.location ?? {});
  const details = Object.entries(c.details ?? {});
  return `<div class="card">
    <div class="dim small">For ${esc(c.agency)}</div>
    <h3>${esc(c.summary)}</h3>
    <div class="ref-inline">${esc(c.ref)}</div>
    <dl class="kv">
      <dt>Category</dt><dd>${esc(human(c.category))}${c.subtype ? ` (${esc(c.subtype)})` : ""}</dd>
      ${place ? `<dt>Location</dt><dd>${esc(place)}</dd>` : ""}
      ${details.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}
      <dt>Submitted</dt><dd>${esc(when(c.createdAt))}</dd>
      <dt>Current status</dt><dd>${esc(LABEL[c.status] ?? c.status)}</dd>
    </dl>
    ${thumbsHtml(c.photoUrls ?? [], "Photos", true)}
  </div>`;
}

function fail(message: string) {
  body.innerHTML = `<div class="card"><h3>Can't open this link</h3><p>${esc(message)}</p><p class="dim small">Use the buttons in the latest case email for ${esc(ref)}.</p></div>`;
}

async function load() {
  if (!LABEL[status] || !token) return fail("This link is not valid.");
  let c: RespondCase;
  try { c = await call(`/api/respond/${encodeURIComponent(ref)}?s=${encodeURIComponent(status)}&t=${encodeURIComponent(token)}`); }
  catch (e) { return fail((e as Error).message); }

  if (c.closed) {
    body.innerHTML = caseHtml(c) + `<div class="card"><h3>This case is closed</h3><p>It was marked ${esc(LABEL[c.status])}${c.lastEvent?.note ? `: “${esc(c.lastEvent.note)}”` : ""}.</p></div>`;
    return;
  }
  body.innerHTML = caseHtml(c) + `<form class="card respond-form" id="respondForm">
      <h3>Set status: <span class="pill status-${esc(status.toLowerCase())}">${esc(LABEL[status])}</span></h3>
      <label for="note" class="dim small">Note to the citizen (optional, shown on their Track page)</label>
      <textarea id="note" maxlength="500" rows="4" placeholder="${esc(NOTE_HINT[status])}"></textarea>
      <button type="submit" class="btn primary" id="respondSubmit">Submit update</button>
      <p class="dim small" id="respondMsg" role="status"></p>
    </form>`;
  const form = document.getElementById("respondForm") as HTMLFormElement;
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const btn = document.getElementById("respondSubmit") as HTMLButtonElement;
    const msg = document.getElementById("respondMsg")!;
    btn.disabled = true; msg.textContent = "Sending…";
    try {
      const note = (document.getElementById("note") as HTMLTextAreaElement).value.trim();
      const done: RespondCase = await call(`/api/cases/${encodeURIComponent(ref)}/events`, { method: "POST", body: JSON.stringify({ status, note, t: token }) });
      body.innerHTML = caseHtml(done) + `<div class="card"><h3>Update sent</h3><p>The citizen's Track page will show “${esc(LABEL[done.status])}”${done.lastEvent?.note ? ` with your note` : ""} within 10 seconds.</p><p class="dim small">Demo: no real agency is connected.</p></div>`;
    } catch (e) {
      btn.disabled = false; msg.textContent = (e as Error).message;
    }
  });
}
load();
