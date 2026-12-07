// Light / dark theme. The choice ("light" or "dark") is kept in localStorage as thgpt.theme. Until the user picks
// one, the page follows the OS. index.html sets data-theme before first paint; this keeps it and the orbs in sync
// afterwards and exposes window.THTheme for the theme button (app.js).
type Theme = "light" | "dark";
const KEY = "thgpt.theme";
const media = matchMedia("(prefers-color-scheme: light)");

// The orbs blend onto the page: black + screen in dark, white + multiply in light (see .hero-orb in styles.css)
const ORB_BG = { dark: "#000000", light: "#ffffff" } as const;

function stored(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "light" || v === "dark") return v;
  } catch {}
  return null;
}
const current = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

function paint(t: Theme) {
  document.documentElement.dataset.theme = t;
  for (const orb of document.querySelectorAll(".hero-orb")) {
    orb.setAttribute("settings", JSON.stringify({ cbg: ORB_BG[t] }));
  }
  // The chat's mini orbs have no background; cbg only switches them between the dark and light look
  for (const orb of document.querySelectorAll(".mini-orb")) {
    orb.setAttribute("settings", JSON.stringify({ clear: true, cbg: ORB_BG[t] }));
  }
  document.dispatchEvent(new CustomEvent("themechange", { detail: t }));
}

/** Switch theme. The new theme spreads out from `origin` (the button) as a growing circle; a cross-fade where
 *  View Transitions are missing; instant with reduced motion. */
function setTheme(t: Theme, origin?: Element | null) {
  try { localStorage.setItem(KEY, t); } catch {}
  if (t === current()) return;
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { paint(t); return; }
  if (!doc.startViewTransition) {
    const root = document.documentElement;
    root.classList.add("theme-fading");
    paint(t);
    setTimeout(() => root.classList.remove("theme-fading"), 500);
    return;
  }
  const r = origin?.getBoundingClientRect();
  const x = r ? r.left + r.width / 2 : 0, y = r ? r.top + r.height / 2 : 0;
  const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const vt = doc.startViewTransition(() => paint(t));
  vt.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
      { duration: 700, easing: "cubic-bezier(.45, 0, .2, 1)", pseudoElement: "::view-transition-new(root)" },
    );
  }).catch(() => {});
}

export function initTheme() {
  paint(stored() ?? (media.matches ? "light" : "dark"));
  media.addEventListener("change", () => { if (!stored()) paint(media.matches ? "light" : "dark"); });
  (window as unknown as { THTheme: unknown }).THTheme = {
    current,
    toggle: (origin?: Element | null) => setTheme(current() === "light" ? "dark" : "light", origin),
  };
}
