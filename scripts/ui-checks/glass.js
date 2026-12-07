const puppeteer = require("puppeteer-core");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const tag = process.env.GLASS || "os";
  if (tag === "full") { const cdp = await page.createCDPSession(); await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "no-preference" }] }); }
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.evaluateOnNewDocument(() => {
    const realFetch = window.fetch;
    window.fetch = async (url, opts) => {
      if (String(url).includes("/api/chat")) return new Response(JSON.stringify({ reply: "Thanks, I have noted the pothole on Jalan SS2/24. Which side of the road is it on, and roughly how large is it? A rough size such as the width of a dinner plate helps the council decide how urgent it is.", caseState: null, blocks: [] }), { status: 200, headers: { "content-type": "application/json" } });
      return realFetch(url, opts);
    };
  });
  await page.goto("http://localhost:5173", { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    sessionStorage.clear(); localStorage.clear();
    const now = Date.now();
    localStorage.setItem("thgpt.refs.v1", JSON.stringify([
      { ref: "TH-20261207-1111", summary: "Pothole on Jalan SS2/24 near the morning market", agency: "MBPJ", createdAt: new Date(now - 3600e3).toISOString(), status: "ROUTED" },
      { ref: "TH-20261206-2222", summary: "No water supply in Bayan Lepas since 6am", agency: "PBAPP", createdAt: new Date(now - 90000e3).toISOString(), status: "IN_PROGRESS" }
    ]));
  });
  await page.reload({ waitUntil: "networkidle0" });
  await page.screenshot({ path: "lg-home-" + tag + ".png" });

  const css = () => page.evaluate(() => {
    const g = (sel, ...p) => { const e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e); return p.map((k) => s[k]).join(" | "); };
    return {
      composer: g(".composer", "backdropFilter"),
      card: g(".rr-card", "backdropFilter"),
      dropdown: g("#promptSearch", "backdropFilter"),
      toast: g("#toast", "backdropFilter"),
      rim: getComputedStyle(document.querySelector(".composer"), "::after").content
    };
  });
  console.log("home css:", JSON.stringify(await css()));

  // chat mode with long text behind the dropdown
  for (const t of ["Pothole on Jalan SS2/24", "It is on the left side, quite big"]) {
    await page.click("#input"); await page.keyboard.type(t); await page.keyboard.press("Enter"); await sleep(1900);
  }
  await page.click("#input"); await page.keyboard.type("search pothole");
  await sleep(200);
  await page.screenshot({ path: "lg-dropdown-" + tag + ".png" });
  console.log("dropdown css:", await page.$eval("#promptSearch", (e) => getComputedStyle(e).backdropFilter));
  await page.keyboard.press("Enter"); await sleep(500);
  console.log("toast css (shown):", await page.$eval("#toast", (e) => getComputedStyle(e).backdropFilter));
  await page.screenshot({ path: "lg-toast-" + tag + ".png" });

  // search palette
  await page.keyboard.down("Control"); await page.keyboard.press("k"); await page.keyboard.up("Control");
  await sleep(700);
  console.log("search modal css:", await page.$eval("#searchModal", (e) => getComputedStyle(e).backdropFilter));
  await page.screenshot({ path: "lg-search-" + tag + ".png" });
  await page.keyboard.press("Escape"); await sleep(400);

  // reduced transparency fallback
  try {
    await page.emulateMediaFeatures([{ name: "prefers-reduced-transparency", value: "reduce" }]);
    await page.click("#input"); await page.keyboard.type("search water"); await sleep(200);
    console.log("reduced transparency dropdown:", await page.$eval("#promptSearch", (e) => getComputedStyle(e).backdropFilter));
  } catch (e) { console.log("emulation not supported:", e.message.slice(0, 80)); }
  console.log("errors:", JSON.stringify(errors));
  await browser.close();
})();
