// Entry point. /respond/{ref} (agency email links) gets its own small page; everything else is the chat app.
// The app's modules load in order: setup (window.THApi/THCards) -> i18n (window.THI18n) -> legacy app.
import "./styles.css";
import { initTheme } from "./theme";

initTheme(); // both pages: light/dark from the sidebar choice or the OS

if (location.pathname.startsWith("/respond/")) {
  import("./respond");
} else {
  import("./orb/AiOrb"); // registers <ai-orb> (the home-screen orb)
  // The orb reacts to typing in the prompt bar: one poke per change (smaller for deletions)
  document.addEventListener("input", (e) => {
    if ((e.target as HTMLElement | null)?.id !== "input") return;
    const orb = document.querySelector<HTMLElement & { poke?: (s?: number) => void }>(".hero-orb");
    orb?.poke?.((e as InputEvent).inputType?.startsWith("delete") ? 0.5 : 1);
  });
  import("./setup")
    // @ts-ignore plain JS module, imported for its side effects
    .then(() => import("./legacy/i18n.js"))
    // @ts-ignore plain JS module, imported for its side effects
    .then(() => import("./legacy/app.js"));
}
