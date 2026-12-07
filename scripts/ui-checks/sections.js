const puppeteer = require("puppeteer-core");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.evaluateOnNewDocument(() => {
    const realFetch = window.fetch;
    window.fetch = async (url, opts) => {
      if (String(url).includes("/api/chat")) return new Response(JSON.stringify({ reply: "Okay. Where exactly?", caseState: null, blocks: [] }), { status: 200, headers: { "content-type": "application/json" } });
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
  // one chat so Recent Chats has an entry
  await page.click("#input"); await page.keyboard.type("Streetlight broken near my house"); await page.keyboard.press("Enter");
  await sleep(1800);
  await page.evaluate(() => document.getElementById("navNew").click());
  await sleep(100);

  const st = () => page.evaluate(() => ({
    labels: [...document.querySelectorAll(".side-head")].map((b) => b.querySelector("span").textContent + (b.getAttribute("aria-expanded") === "true" ? " [open]" : " [closed]")),
    reportsHidden: document.getElementById("sideReports").hidden,
    chatsHidden: document.getElementById("recentList").hidden,
    chatItems: document.querySelectorAll("#recentList button").length,
    langBoxBottom: Math.round(document.querySelector(".lang-box").getBoundingClientRect().bottom),
    chevRot: [...document.querySelectorAll(".side-head .chev")].map((c) => getComputedStyle(c).transform)
  }));
  console.log("START   ", JSON.stringify(await st()));
  await page.screenshot({ path: "s-open.png" });

  await page.click('[data-section="reports"]');
  console.log("REPORTS CLOSED", JSON.stringify(await st()));
  await page.click('[data-section="chats"]');
  console.log("BOTH CLOSED   ", JSON.stringify(await st()));
  await page.screenshot({ path: "s-closed.png" });

  await page.reload({ waitUntil: "networkidle0" });
  console.log("AFTER RELOAD  ", JSON.stringify((await st()).labels), "(remembered)");

  // guide opens a minimized section without changing the saved choice
  await page.click("#input"); await page.keyboard.type("search pothole"); await page.keyboard.press("Enter"); await sleep(300);
  console.log("GUIDE opened reports:", await page.evaluate(() => !document.getElementById("sideReports").hidden), "| lit:", await page.evaluate(() => [...document.querySelectorAll(".guide-hl")].map((e) => e.dataset.track || e.id)));
  await page.reload({ waitUntil: "networkidle0" });
  console.log("RELOAD after guide (still saved closed):", JSON.stringify((await st()).labels));
  // guide on a chat inside the minimized chats list
  await page.click("#input"); await page.keyboard.type("search streetlight"); await page.keyboard.press("Enter"); await sleep(300);
  console.log("GUIDE chat opened chats:", await page.evaluate(() => !document.getElementById("recentList").hidden));

  // reopen both and check the 4 languages
  await page.reload({ waitUntil: "networkidle0" });
  await page.click('[data-section="reports"]'); await page.click('[data-section="chats"]');
  for (const l of ["en", "ms", "zh", "ta"]) {
    await page.select("#langSelect", l);
    console.log(l, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll(".side-head span")].map((s) => s.textContent).concat([document.getElementById("lblReportsHome").textContent]))));
  }
  await page.select("#langSelect", "en");
  console.log("errors:", JSON.stringify(errors));
  await browser.close();
})();
