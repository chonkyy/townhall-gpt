// Light / dark theme. The choice ("system", "light" or "dark") is kept in localStorage as thgpt.theme; "system"
// follows the OS. index.html sets data-theme before first paint; this keeps it, the sidebar select and the hero orb
// in sync afterwards.
type Choice = "system" | "light" | "dark";
const KEY = "thgpt.theme";
const media = matchMedia("(prefers-color-scheme: light)");

// The orb blends onto the page: black + screen in dark, white + multiply in light (see .hero-orb in styles.css)
const ORB_BG = { dark: "#000000", light: "#ffffff" } as const;

function choice(): Choice {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "light" || v === "dark") return v;
  } catch {}
  return "system";
}

function apply() {
  const c = choice();
  const t = c === "system" ? (media.matches ? "light" : "dark") : c;
  document.documentElement.dataset.theme = t;
  for (const orb of document.querySelectorAll(".hero-orb")) {
    orb.setAttribute("settings", JSON.stringify({ cbg: ORB_BG[t] }));
  }
}

export function initTheme() {
  apply();
  media.addEventListener("change", apply);
  const sel = document.getElementById("themeSelect") as HTMLSelectElement | null;
  if (!sel) return;
  sel.value = choice();
  sel.addEventListener("change", () => {
    try { localStorage.setItem(KEY, sel.value); } catch {}
    apply();
  });
}
