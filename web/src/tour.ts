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
  holeNow = holeFrom = null; cardNow = cardFrom = null; lastWrite = "";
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
  beginMove();
  place();
  card.querySelector<HTMLElement>('[data-tour="next"]')?.focus({ preventScroll: true });
}

// Movement is driven from here, not by CSS transitions: on a step change the spotlight and the card ease from where
// they are to the target's *live* position, read every frame. A target that is itself moving (the sidebar sliding
// open on the Recent Reports step, a resize) is followed exactly, with no transition restarting on every frame.
type Box = { l: number; t: number; r: number; b: number };
const DUR = 420;
const ease = (p: number) => 1 - Math.pow(1 - p, 3);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
let holeNow: Box | null = null, holeFrom: Box | null = null;
let cardNow: { x: number; y: number } | null = null, cardFrom: { x: number; y: number } | null = null;
let animStart = 0;
let lastWrite = "";

function beginMove() {
  holeFrom = holeNow;
  cardFrom = cardNow;
  animStart = performance.now();
}

// Spotlight = union of the step's targets, padded. Card goes below it, else above, else beside it, kept on screen.
function place() {
  if (!root) return;
  const s = steps[idx];
  const hole = root.querySelector<HTMLElement>(".tour-hole")!;
  const card = root.querySelector<HTMLElement>(".tour-card")!;
  const els = targetsOf(s);
  const vw = innerWidth, vh = innerHeight, m = 12;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = isMobile();

  // Where things should end up (all reads first, then writes)
  let target: Box;
  if (els.length) {
    const rs = els.map((e) => e.getBoundingClientRect());
    target = {
      l: Math.min(...rs.map((r) => r.left)) - PAD, t: Math.min(...rs.map((r) => r.top)) - PAD,
      r: Math.max(...rs.map((x) => x.right)) + PAD, b: Math.max(...rs.map((x) => x.bottom)) + PAD,
    };
  } else target = { l: vw / 2, t: vh / 2, r: vw / 2, b: vh / 2 };
  const cw = card.offsetWidth, ch = card.offsetHeight;
  let cx: number, cy: number;
  if (!els.length) { cx = (vw - cw) / 2; cy = (vh - ch) / 2; }
  else {
    const { l, t, r, b } = target;
    if (b + GAP + ch <= vh - m) { cy = b + GAP; cx = (l + r) / 2 - cw / 2; }
    else if (t - GAP - ch >= m) { cy = t - GAP - ch; cx = (l + r) / 2 - cw / 2; }
    else if (r + GAP + cw <= vw - m) { cx = r + GAP; cy = (t + b) / 2 - ch / 2; }
    else { cx = l - GAP - cw; cy = (t + b) / 2 - ch / 2; }
  }
  cx = Math.max(m, Math.min(cx, vw - cw - m));
  cy = Math.max(m, Math.min(cy, vh - ch - m));

  // Ease from the previous step's position toward the live target
  const k = reduce || !holeFrom ? 1 : ease(Math.min(1, (performance.now() - animStart) / DUR));
  const f = holeFrom ?? target;
  holeNow = { l: mix(f.l, target.l, k), t: mix(f.t, target.t, k), r: mix(f.r, target.r, k), b: mix(f.b, target.b, k) };
  const cf = cardFrom ?? { x: cx, y: cy };
  cardNow = { x: mix(cf.x, cx, k), y: mix(cf.y, cy, k) };

  // Phones: the card is a full-width sheet pinned to the bottom (CSS). The composer, + and mic/voice buttons live at
  // the bottom too, so pin the sheet to the top whenever the bottom sheet would cover the spotlight.
  let sheetTop = false;
  if (mobile && els.length) {
    const below = vh - target.b - GAP - m, above = target.t - GAP - m;
    sheetTop = below < ch && above > below;
  }

  const h = holeNow;
  const key = [h.l, h.t, h.r, h.b, cardNow.x, cardNow.y, els.length, mobile, sheetTop].map((v) => Math.round(Number(v))).join(",");
  if (key === lastWrite) return;
  lastWrite = key;
  root.classList.toggle("sheet-top", sheetTop);
  hole.classList.toggle("none", !els.length);
  hole.style.transform = `translate3d(${h.l}px, ${h.t}px, 0)`;
  hole.style.width = `${Math.max(0, h.r - h.l)}px`;
  hole.style.height = `${Math.max(0, h.b - h.t)}px`;
  if (mobile) card.style.transform = ""; // bottom sheet (CSS)
  else card.style.transform = `translate3d(${Math.round(cardNow.x)}px, ${Math.round(cardNow.y)}px, 0)`;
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
