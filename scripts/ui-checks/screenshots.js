const puppeteer = require("puppeteer-core");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
  const cdp = await page.createCDPSession();
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "no-preference" }, { name: "prefers-reduced-motion", value: "no-preference" }] });
  await page.goto("http://localhost:5173", { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    sessionStorage.clear(); localStorage.clear();
    const now = Date.now(), h = 3600e3;
    localStorage.setItem("thgpt.refs.v1", JSON.stringify([
      { ref: "TH-20261207-4821", summary: "Pothole on Jalan SS2/24 near the morning market", agency: "MBPJ", createdAt: new Date(now - 2 * h).toISOString(), status: "ROUTED" },
      { ref: "TH-20261206-1936", summary: "No water supply in Bayan Lepas since 6am", agency: "PBAPP", createdAt: new Date(now - 26 * h).toISOString(), status: "IN_PROGRESS" },
      { ref: "TH-20261205-7702", summary: "Broken street light on Jalan Tun Razak", agency: "DBKL", createdAt: new Date(now - 50 * h).toISOString(), status: "RESOLVED" },
      { ref: "TH-20261204-3350", summary: "Rubbish not collected at Taman Tun Dr Ismail", agency: "SWCorp", createdAt: new Date(now - 74 * h).toISOString(), status: "RECEIVED" }
    ]));
  });
  await page.reload({ waitUntil: "networkidle0" });
  await sleep(300);
  const card = await (await page.$(".rr-card")).boundingBox();
  await page.mouse.move(card.x + 150, card.y + 30);
  await sleep(500);
  await page.screenshot({ path: "shot-home.png" });

  await page.click("#input"); await page.keyboard.type("search street light"); await page.keyboard.press("Enter"); await sleep(2500);
  await page.screenshot({ path: "shot-guide.png" });
  const info = await page.evaluate(() => ({ cards: document.querySelectorAll("#sideReports .rr-card").length, lit: [...document.querySelectorAll(".guide-hl")].map((e) => e.dataset.track), sideBottom: Math.round(document.querySelector(".rr-viewall").getBoundingClientRect().bottom) }));
  console.log(JSON.stringify(info));
  await page.keyboard.press("Escape");
  await page.click("#sideReports .rr-viewall");
  await sleep(700);
  await page.mouse.move(700, 700);
  await page.screenshot({ path: "shot-viewall.png" });
  await browser.close();
  console.log("ok");
})();
