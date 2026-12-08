// Onboarding tour: a spotlight that dims the page and lights up the real UI one piece at a time, with a glass card
// (Back / Next / Skip). It runs once after the intro screen (localStorage `thgpt.tour.v1`) and the "?" button in the
// top tools replays it (window.THTour.start). Strings come from window.THI18n (tour* keys, all 4 languages) at render
// time; the welcome step has a language picker that drives the app's own #langSelect.
// The overlay blocks clicks on the page while it is open. The spotlight follows its target every frame, so sidebar
// animations, scrolling and resizing need no special handling.

type I18n = { t: (k: string) => string };
type SidebarState = { collapsed: boolean; open: boolean };
type AppHooks = {
  revealSidebar: () => void;
  sidebarState: () => SidebarState;
  restoreSidebar: (s: SidebarState) => void;
  showHome: () => void;
};
type Step = { n: number; targets?: () => (Element | null)[]; sidebar?: boolean; langs?: boolean };

const KEY = "thgpt.tour.v1";
const PAD = 8; // spotlight padding around the target
const GAP = 14; // between spotlight and card
const $ = (id: string) => document.getElementById(id);
const i18n = () => (window as unknown as { THI18n?: I18n }).THI18n;
const app = () => (window as unknown as { THApp?: AppHooks }).THApp;
const tr = (k: string) => i18n()?.t(k) ?? k;
const isMobile = () => matchMedia("(max-width: 800px)").matches;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const STEPS: Step[] = [
  { n: 1, langs: true },
  { n: 2, targets: () => [$("composer")] },
  { n: 3, targets: () => [$("plusBtn")] },
  { n: 4, targets: () => [$("dictateBtn"), $("voiceBtn")] },
  { n: 5, targets: () => [$("langBtn")] },
  { n: 6, targets: () => [$("sideReports")?.closest(".side-dock") ?? null], sidebar: true },
  { n: 7, targets: () => { const c = $("chips"); return [shown(c) && c!.children.length ? c : $("composer")]; } },
];

const LANGS: [string, string][] = [["en", "English"], ["ms", "Bahasa Melayu"], ["zh", "中文"], ["ta", "தமிழ்"]];

function shown(el: Element | null): boolean {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
}

let root: HTMLElement | null = null;
let steps: Step[] = [];
let idx = 0;
let raf = 0;
let lastRect = "";
let savedSidebar: SidebarState | null = null;
let returnFocus: HTMLElement | null = null;

export function tourDone(): boolean {
  try { return localStorage.getItem(KEY) === "done"; } catch { return true; }
}

export function startTour() {
  if (root) return;
  app()?.showHome();
  returnFocus = document.activeElement as HTMLElement | null;
  root = document.createElement("div");
  root.className = "tour";
  root.id = "tour";
  root.innerHTML =
    `<div class="tour-hole" aria-hidden="true"></div>` +
    `<div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tourTitle" aria-describedby="tourBody" tabindex="-1"></div>`;
  document.body.appendChild(root);
  root.addEventListener("click", onClick);
  document.addEventListener("keydown", onKey, true);
  idx = 0;
  steps = STEPS;
  render();
  requestAnimationFrame(() => root?.classList.add("in"));
  raf = requestAnimationFrame(track);
}

function finish() {
  if (!root) return;
  try { localStorage.setItem(KEY, "done"); } catch {}
  leaveSidebar();
  cancelAnimationFrame(raf);
  document.removeEventListener("keydown", onKey, true);
  const el = root;
  root = null;
  lastRect = "";
  el.classList.remove("in");
  el.classList.add("out");
  setTimeout(() => el.remove(), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 260);
  returnFocus?.focus?.({ preventScroll: true });
}

function leaveSidebar() {
  if (savedSidebar) { app()?.restoreSidebar(savedSidebar); savedSidebar = null; }
}

// Targets of a step, visible ones only (a step with none of its targets on screen is skipped)
function targetsOf(s: Step): Element[] {
  return (s.targets ? s.targets() : []).filter(shown) as Element[];
}

function go(dir: 1 | -1) {
  let i = idx + dir;
  while (i >= 0 && i < steps.length) {
    const s = steps[i];
    if (!s.targets || s.sidebar || targetsOf(s).length) break; // sidebar targets only show once it is revealed
    i += dir;
  }
  if (i >= steps.length) return finish();
  if (i < 0) return;
  idx = i;
  render();
}

function render() {
  if (!root) return;
  const s = steps[idx];
  if (s.sidebar) {
    const a = app();
    if (a && !savedSidebar) { savedSidebar = a.sidebarState(); a.revealSidebar(); }
  } else leaveSidebar();

  const card = root.querySelector<HTMLElement>(".tour-card")!;
  const last = idx === steps.length - 1;
  const cur = ($("langSelect") as HTMLSelectElement | null)?.value || "auto";
  const langs = s.langs
    ? `<div class="tour-langs" role="group" aria-label="${esc(tr("language"))}">` +
      LANGS.map(([c, name]) => `<button type="button" class="tour-lang${c === cur || (cur === "auto" && c === "en") ? " on" : ""}" data-tour-lang="${c}" lang="${c}">${esc(name)}</button>`).join("") +
      `</div>`
    : "";
  card.innerHTML =
    `<div class="tour-count">${esc(tr("tourStep").replace("{n}", String(idx + 1)).replace("{total}", String(steps.length)))}</div>` +
    `<h2 class="tour-title" id="tourTitle">${esc(tr(`tour${s.n}T`))}</h2>` +
    `<p class="tour-body" id="tourBody">${esc(tr(`tour${s.n}B`))}</p>` +
    langs +
    `<div class="tour-actions">` +
    (last ? "" : `<button type="button" class="tour-skip" data-tour="skip">${esc(tr("tourSkip"))}</button>`) +
    `<span class="tour-spacer"></span>` +
    (idx > 0 ? `<button type="button" class="tour-btn" data-tour="back">${esc(tr("tourBack"))}</button>` : "") +
    `<button type="button" class="tour-btn primary" data-tour="next">${esc(tr(last ? "tourDone" : "tourNext"))}</button>` +
    `</div>`;
  root.classList.toggle("centered", !s.targets);
  lastRect = "";
  place();
  card.querySelector<HTMLElement>('[data-tour="next"]')?.focus({ preventScroll: true });
}

// Spotlight = union of the step's targets, padded. Card goes below it, else above, else beside it, kept on screen.
function place() {
  if (!root) return;
  const s = steps[idx];
  const hole = root.querySelector<HTMLElement>(".tour-hole")!;
  const card = root.querySelector<HTMLElement>(".tour-card")!;
  const els = targetsOf(s);
  const vw = innerWidth, vh = innerHeight;

  if (!els.length) {
    const key = `c${vw}x${vh}`;
    if (key === lastRect) return;
    lastRect = key;
    Object.assign(hole.style, { left: `${vw / 2}px`, top: `${vh / 2}px`, width: "0px", height: "0px" });
    hole.classList.add("none");
    card.style.left = card.style.top = "";
    return;
  }
  const rs = els.map((e) => e.getBoundingClientRect());
  const l = Math.min(...rs.map((r) => r.left)) - PAD, t = Math.min(...rs.map((r) => r.top)) - PAD;
  const r = Math.max(...rs.map((x) => x.right)) + PAD, b = Math.max(...rs.map((x) => x.bottom)) + PAD;
  const key = [l, t, r, b, vw, vh].map(Math.round).join(",");
  if (key === lastRect) return;
  lastRect = key;
  hole.classList.remove("none");
  Object.assign(hole.style, { left: `${l}px`, top: `${t}px`, width: `${r - l}px`, height: `${b - t}px` });

  if (isMobile()) { card.style.left = card.style.top = ""; return; } // bottom sheet (CSS)
  const cw = card.offsetWidth, ch = card.offsetHeight, m = 12;
  let x: number, y: number;
  if (b + GAP + ch <= vh - m) { y = b + GAP; x = (l + r) / 2 - cw / 2; }
  else if (t - GAP - ch >= m) { y = t - GAP - ch; x = (l + r) / 2 - cw / 2; }
  else if (r + GAP + cw <= vw - m) { x = r + GAP; y = (t + b) / 2 - ch / 2; }
  else { x = l - GAP - cw; y = (t + b) / 2 - ch / 2; }
  card.style.left = `${Math.round(Math.max(m, Math.min(x, vw - cw - m)))}px`;
  card.style.top = `${Math.round(Math.max(m, Math.min(y, vh - ch - m)))}px`;
}

function track() {
  place();
  raf = requestAnimationFrame(track);
}

function onClick(e: Event) {
  const b = (e.target as HTMLElement).closest<HTMLElement>("button");
  if (!b) return;
  const lang = b.dataset.tourLang;
  if (lang) {
    const sel = $("langSelect") as HTMLSelectElement | null;
    if (sel && sel.value !== lang) { sel.value = lang; sel.dispatchEvent(new Event("change")); }
    render();
    root?.querySelector<HTMLElement>(`[data-tour-lang="${lang}"]`)?.focus({ preventScroll: true });
    return;
  }
  const a = b.dataset.tour;
  if (a === "next") go(1);
  else if (a === "back") go(-1);
  else if (a === "skip") finish();
}

function onKey(e: KeyboardEvent) {
  if (!root) return;
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(); return; }
  if (e.key === "ArrowRight") { e.preventDefault(); go(1); return; }
  if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); return; }
  if (e.key === "Tab") { // keep focus inside the card
    const f = Array.from(root.querySelectorAll<HTMLElement>(".tour-card button"));
    if (!f.length) return;
    const i = f.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
  }
}

(window as unknown as { THTour: object }).THTour = { start: startTour, done: tourDone };
