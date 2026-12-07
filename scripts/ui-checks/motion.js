const puppeteer = require("puppeteer-core");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const cdp = await page.createCDPSession();
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "no-preference" }, { name: "prefers-reduced-motion", value: "no-preference" }] });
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

  console.log("spring easing in use:", await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--spring").trim().slice(0, 30)),
    "| linear() supported:", await page.evaluate(() => CSS.supports("transition-timing-function", "linear(0, 1)")));

  // 2. press squish on a report card, then release and watch it spring back past 1
  const card = await page.$(".rr-card");
  const box = await card.boundingBox();
  await page.mouse.move(box.x + 60, box.y + 40);
  await sleep(120);
  const scaleOf = () => page.evaluate(() => { const m = new DOMMatrix(getComputedStyle(document.querySelector(".rr-card")).transform); return +m.a.toFixed(3); });
  await page.mouse.down(); await sleep(250);
  const pressed = await scaleOf();
  // Pointer light variables while hovering
  const light = await page.evaluate(() => { const e = document.querySelector(".rr-card"); return [e.style.getPropertyValue("--mx"), e.style.getPropertyValue("--my")]; });
  await page.mouse.move(box.x + 600, box.y + 300); // drag off the card so releasing does not click it
  await page.mouse.up();
  const samples = [];
  for (let i = 0; i < 30; i++) { samples.push(await scaleOf()); await sleep(25); }
  console.log("press squish: scale while pressed =", pressed, "| after release max =", Math.max(...samples), "| settles at", samples[samples.length - 1]);
  console.log("pointer light vars on card:", JSON.stringify(light));
  await page.mouse.move(5, 5); await sleep(100);
  console.log("light cleared after leaving:", await page.evaluate(() => document.querySelector(".rr-card").style.getPropertyValue("--mx") === ""));

  // pointer light on the prompt bar
  const cb = await (await page.$(".composer")).boundingBox();
  await page.mouse.move(cb.x + 200, cb.y + 20); await sleep(100);
  console.log("composer light vars:", await page.evaluate(() => [document.querySelector(".composer").style.getPropertyValue("--mx"), document.querySelector(".composer").style.getPropertyValue("--my")]));
  await page.screenshot({ path: "motion-light.png" });

  // 3. dropdown pop animation (spring)
  await page.click("#input"); await page.keyboard.type("search pot");
  const pop = await page.evaluate(() => document.getAnimations().filter((a) => a.animationName === "glass-pop" || a.animationName === "glass-fade").map((a) => a.animationName + " " + a.effect.getTiming().duration + "ms " + a.effect.getTiming().easing.slice(0, 22)));
  console.log("dropdown animation:", JSON.stringify(pop));
  // typing more must not replay it
  await sleep(700);
  await page.keyboard.type("hole");
  console.log("replays while typing:", await page.evaluate(() => document.getAnimations().filter((a) => a.animationName === "glass-pop").length));
  // + menu
  await page.keyboard.down("Control"); await page.keyboard.press("a"); await page.keyboard.up("Control"); await page.keyboard.press("Backspace");
  await page.click("#plusBtn"); await sleep(60);
  console.log("menu animation:", JSON.stringify(await page.evaluate(() => document.getAnimations().filter((a) => a.animationName === "glass-pop").map((a) => a.animationName))));
  await page.screenshot({ path: "motion-menu.png" });
  console.log("errors:", JSON.stringify(errors));
  await browser.close();
})();
