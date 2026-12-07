// Entry point. /respond/{ref} (agency email links) gets its own small page; everything else is the chat app.
// The app's modules load in order: setup (window.THApi/THCards) -> i18n (window.THI18n) -> legacy app.
import "./styles.css";

if (location.pathname.startsWith("/respond/")) {
  import("./respond");
} else {
  import("./orb/AiOrb"); // registers <ai-orb> (the home-screen orb)
  import("./setup")
    // @ts-ignore plain JS module, imported for its side effects
    .then(() => import("./legacy/i18n.js"))
    // @ts-ignore plain JS module, imported for its side effects
    .then(() => import("./legacy/app.js"));
}
