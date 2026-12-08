// Entry point. /respond/{ref} (agency email links) gets its own small page; everything else is the chat app.
// The app's modules load in order: setup (window.THApi/THCards) -> i18n (window.THI18n) -> legacy app.
import "./styles.css";
import { initTheme } from "./theme";
import { startIntro, showIntroNote } from "./intro";

initTheme(); // both pages: light/dark from the sidebar choice or the OS

if (location.pathname.startsWith("/respond/")) {
  import("./respond");
} else {
  import("./orb/AiOrb"); // registers <ai-orb> (the home-screen orb)
  // The orb reacts to typing in the prompt bar: one poke per change. Typing makes it spring bigger, deleting
  // shrinks it a little (negative strength), a paste gives one bigger push.
  document.addEventListener("input", (e) => {
    if ((e.target as HTMLElement | null)?.id !== "input") return;
    const orb = document.querySelector<HTMLElement & { poke?: (s?: number) => void }>(".hero-orb");
    const ev = e as InputEvent;
    const len = ev.data?.length ?? 0;
    const strength = ev.inputType?.startsWith("delete") ? -0.6
      : ev.inputType === "insertFromPaste" ? 1.6
      : len > 1 ? Math.min(1.6, 1 + len / 40) : 1;
    orb?.poke?.(strength);
  });
  const appReady = import("./setup")
    // @ts-ignore plain JS module, imported for its side effects
    .then(() => import("./legacy/i18n.js"))
    .then(showIntroNote) // the disclaimer under the intro orb, in the saved language
    // @ts-ignore plain JS module, imported for its side effects
    .then(() => import("./legacy/app.js"));
  // First visit: the onboarding tour starts once the intro has gone, on the plain home screen only (not a track link
  // or a restored chat). The "?" button in the top tools replays it.
  const tour = appReady.then(() => import("./tour"));
  addEventListener("thgpt:intro-done", () => {
    tour.then((t) => {
      const home = document.getElementById("view-home");
      const fresh = location.pathname === "/" && home && !home.hidden && !document.getElementById("thread")?.children.length;
      if (fresh && !t.tourDone()) setTimeout(t.startTour, 400);
    }, () => undefined);
  }, { once: true });
  startIntro(appReady); // compulsory intro / loading screen until everything above (and fonts, images, orb) is ready
}
