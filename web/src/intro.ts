// Intro / loading screen. The markup and its first-paint CSS are inline in index.html (#intro): the AI orb glows up
// out of the darkness and keeps animating while the app loads, with the demo disclaimer underneath.
// It is compulsory: it stays at least MIN_MS even when everything is cached, and at most MAX_MS so a slow network
// never traps anyone behind it. Then the intro orb flies into the home-screen orb's place and the dark layer fades.

const MIN_MS = 4500;
const MAX_MS = 11000;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const frames = (n: number) => new Promise<void>((r) => {
  const step = () => (--n <= 0 ? r() : requestAnimationFrame(step));
  requestAnimationFrame(step);
});
const safe = (p: Promise<unknown>) => p.then(() => undefined, () => undefined);
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

type I18n = { T: Record<string, { demoNote?: string }> };

/** Starts the intro. Call `appReady` once the app module has loaded and rendered. */
export function startIntro(appReady: Promise<unknown>) {
  const intro = document.getElementById("intro");
  const app = document.querySelector(".app");
  if (!intro) return;

  const loaded = new Promise<void>((r) => (document.readyState === "complete" ? r() : addEventListener("load", () => r(), { once: true })));
  const ready = Promise.all([
    safe(document.fonts ? document.fonts.ready : Promise.resolve()),
    safe(loaded),
    safe(appReady),
    // the home-screen orb is defined and has had time to draw its first frames
    safe(customElements.whenDefined("ai-orb").then(() => frames(3))),
  ]);
  // MIN_MS counts from navigation start, so slow first bytes count toward the wait
  const minimum = wait(Math.max(0, MIN_MS - performance.now()));

  Promise.race([Promise.all([ready, minimum]), wait(Math.max(MIN_MS, MAX_MS - performance.now()))])
    .then(() => leave(intro, app));
}

/** Show the disclaimer in the saved language (Auto -> English), once i18n has loaded. */
export function showIntroNote() {
  const note = document.getElementById("introNote");
  const i18n = (window as unknown as { THI18n?: I18n }).THI18n;
  if (!note || !i18n) return;
  let lang = "en";
  try { lang = localStorage.getItem("thgpt.lang") || "en"; } catch {}
  const text = (i18n.T[lang] || i18n.T.en)?.demoNote || i18n.T.en?.demoNote || "";
  if (!text) return;
  note.textContent = text;
  note.lang = lang === "auto" ? "en" : lang;
  requestAnimationFrame(() => note.classList.add("show"));
}

function leave(intro: HTMLElement, app: Element | null) {
  const orb = intro.querySelector<HTMLElement>(".intro-orb");
  const hero = document.querySelector<HTMLElement>(".hero-orb");
  const target = hero?.getBoundingClientRect();
  const done = () => {
    intro.remove(); // also removes the intro orb, which frees its WebGL context
    app?.removeAttribute("aria-hidden");
    window.dispatchEvent(new Event("thgpt:intro-done")); // tour.ts may start the first-visit tour
  };
  app?.removeAttribute("aria-hidden");

  // 1. Fly the intro orb into the hero orb's place, still over the dark background (only when the hero orb is on
  //    screen: not in a reopened chat or a track link).
  // 2. Once it has landed, fade the dark layer out: the landing page fades in around the orb. The real hero orb sits
  //    exactly under the landed one, so as the intro orb fades out the hero orb is already there (no blink).
  if (orb && target && target.width > 0 && !reduceMotion()) {
    const from = orb.getBoundingClientRect();
    const dx = target.left + target.width / 2 - (from.left + from.width / 2);
    const dy = target.top + target.height / 2 - (from.top + from.height / 2);
    const k = target.width / from.width;
    orb.style.animation = "none"; // the glow-in is finished; hand the transform to the flight
    intro.querySelector(".intro-note")?.classList.remove("show");
    const flight = orb.animate(
      [{ transform: "none" }, { transform: `translate(${dx}px, ${dy}px) scale(${k})` }],
      { duration: 1000, easing: "cubic-bezier(.65, 0, .25, 1)", fill: "forwards" },
    );
    flight.finished.then(() => {
      intro.style.transition = "opacity .9s ease";
      intro.classList.add("leaving");
      setTimeout(done, 950);
    }, done);
    return;
  }
  // Otherwise: fade the whole intro out, the orb swelling slightly as it goes
  if (orb && !reduceMotion()) {
    orb.style.animation = "none";
    orb.animate([{ transform: "none" }, { transform: "scale(1.15)" }], { duration: 900, easing: "ease-in", fill: "forwards" });
  }
  intro.classList.add("leaving");
  setTimeout(done, reduceMotion() ? 0 : 950);
}
