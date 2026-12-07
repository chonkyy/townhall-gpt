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
    const now = Date.now(), d = (n) => new Date(now - n * 86400e3 - 3600e3).toISOString();
    localStorage.setItem("thgpt.refs.v1", JSON.stringify([
      { ref: "TH-20261207-1111", summary: "Pothole on Jalan SS2/24 near the morning market", agency: "MBPJ", createdAt: new Date(now - 3600e3).toISOString(), status: "ROUTED" },
      { ref: "TH-20261206-2222", summary: "No water supply in Bayan Lepas since 6am", agency: "PBAPP", createdAt: d(1), status: "IN_PROGRESS" },
      { ref: "TH-20261205-3333", summary: "Broken street light on Jalan Tun Razak", agency: "DBKL", createdAt: d(2), status: "RESOLVED" },
      { ref: "TH-20261204-4444", summary: "Rubbish not collected at Taman Tun Dr Ismail", agency: "SWCorp", createdAt: d(3), status: "SUBMITTED" },
      { ref: "TH-20261203-5555", summary: "Illegal parking near Bukit Bintang", agency: "DBKL", createdAt: d(4), status: "RECEIVED" },
      { ref: "TH-20261202-6666", summary: "路灯坏了 Jalan Ampang", agency: "MBPJ", createdAt: d(5), status: "ROUTED" }
    ]));
  });
  await page.reload({ waitUntil: "networkidle0" });

  const lit = () => page.evaluate(() => [...document.querySelectorAll(".guide-hl")].map((e) => (e.dataset.track || e.id || e.dataset.conv || e.className.split(" ")[0]) + (e.closest("#sidebar") ? "@side" : e.closest("#recentCards") ? "@card" : e.closest("#reports") ? "@page" : "@main")));
  const toast = () => page.$eval("#toast", (e) => e.textContent);
  const say = async (text, wait = 150) => { await page.click("#input"); await page.keyboard.type(text); await page.keyboard.press("Enter"); await sleep(wait); };
  const userMsgs = () => page.$$eval("#thread .msg.user", (e) => e.length);

  // 1. search by keyword, with a mid-blink and a settled screenshot
  await say("search pothole", 250);
  const mid = await page.evaluate(() => { const e = document.querySelector('#sideReports [data-track="TH-20261207-1111"]'); return { cls: e.className, pill: getComputedStyle(e, "::before").opacity }; });
  console.log("1 lit:", JSON.stringify(await lit()), "| mid-blink pill opacity:", mid.pill);
  await page.screenshot({ path: "g-mid.png" });
  await sleep(2300);
  const done = await page.evaluate(() => { const e = document.querySelector('#sideReports [data-track="TH-20261207-1111"]'); const b = getComputedStyle(e, "::before"); return { pill: b.opacity, bg: b.backgroundColor, text: getComputedStyle(e).color }; });
  console.log("  settled:", JSON.stringify(done), "| toast:", await toast());
  await page.screenshot({ path: "g-solid.png" });
  console.log("  chat messages created:", await userMsgs());

  // 2. blink count: sample opacity over time
  await page.keyboard.press("Escape");
  console.log("2 after Esc lit:", JSON.stringify(await lit()));
  await say("search water", 0);
  const samples = [];
  for (let i = 0; i < 44; i++) { samples.push(await page.evaluate(() => { const e = document.querySelector(".guide-hl"); return e ? +getComputedStyle(e, "::before").opacity : -1; })); await sleep(50); }
  let blinks = 0; for (let i = 1; i < samples.length; i++) if (samples[i - 1] < 0.8 && samples[i] >= 0.8) blinks++;
  console.log("  blink peaks (>=0.8):", blinks, "final:", samples[samples.length - 1]);

  // 3. generic reports + dates + status
  await say("where is my reports");
  console.log("3 where is my reports:", JSON.stringify(await lit()));
  await say("show me yesterday");
  console.log("  show me yesterday:", JSON.stringify(await lit()));
  await say("search 5 dec");
  console.log("  search 5 dec:", JSON.stringify(await lit()));
  await say("find in progress");
  console.log("  find in progress:", JSON.stringify(await lit()));
  await say("search DBKL");
  console.log("  search DBKL:", JSON.stringify(await lit()));

  // 4. older match -> View all lit, then the list page lights the report
  await say("search bukit bintang");
  console.log("4 older match lit:", JSON.stringify(await lit()), "| toast:", await toast());
  await page.click("#sideReports .rr-viewall");
  await sleep(400);
  console.log("  after View all, page lit:", JSON.stringify(await lit()));
  await page.evaluate(() => document.getElementById("navNew").click());
  await sleep(100);

  // 5. Chinese without a space, Malay
  await say("搜索路灯");
  console.log("5 搜索路灯:", JSON.stringify(await lit()), "| toast:", (await toast()).slice(0, 40));
  await page.select("#langSelect", "ms");
  await say("cari semalam");
  console.log("  ms cari semalam:", JSON.stringify(await lit()), "|", (await toast()).slice(0, 50));
  await say("cari xyzabc");
  console.log("  ms none:", await toast());
  await page.select("#langSelect", "en");

  // 6. not hijacked: normal complaints and soft openers with no match go to the chat
  const before = await userMsgs();
  await say("show me when the rubbish truck comes", 600);
  console.log("6 soft opener without match sent to chat:", (await userMsgs()) === before + 1);
  await page.evaluate(() => document.getElementById("navNew").click());
  await sleep(100);
  const b2 = await userMsgs();
  await say("No water in my house in Bayan Lepas", 600);
  console.log("  normal complaint goes to chat:", (await userMsgs()) >= 1);

  // 7. unknown explicit search + empty search
  await page.evaluate(() => document.getElementById("navNew").click());
  await say("search zzzzqq");
  console.log("7 none toast:", await toast());
  await say("search");
  console.log("  bare search toast:", await toast());

  // 8. dropdown: arrow + Enter opens the page, plain Enter lights up
  await page.click("#input"); await page.keyboard.type("search who");
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter"); await sleep(200);
  console.log("8 arrow+Enter opened page:", await page.evaluate(() => !document.getElementById("view-agency").hidden));
  await page.evaluate(() => document.getElementById("navNew").click());

  // 9. collapsed sidebar gets revealed
  await page.evaluate(() => document.getElementById("sideToggle").click());
  console.log("9 collapsed before:", await page.evaluate(() => document.getElementById("sidebar").classList.contains("collapsed")));
  await say("search pothole");
  console.log("  collapsed after guide:", await page.evaluate(() => document.getElementById("sidebar").classList.contains("collapsed")));

  console.log("errors:", JSON.stringify(errors));
  await browser.close();
})();
