// Saves cropped stills (every 0.5 s) from the Figma prototype recording into docs/riff28-reference/frames.
// Only the first video (the Figma prototype). The crop drops the browser tab bar and URL bar.
const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");
const dir = "C:\\Users\\edhai\\Desktop\\hackathon project\\docs\\riff28-reference";
const out = path.join(dir, "frames");
fs.mkdirSync(out, { recursive: true });
const file = fs.readdirSync(dir).filter((f) => f.endsWith(".mp4")).sort()[0];
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 358, height: 642 });
  await page.goto("file:///" + path.join(dir, file).replace(/\\/g, "/").replace(/ /g, "%20"));
  await page.waitForFunction(() => { const v = document.querySelector("video"); return v && v.readyState >= 2 && v.duration > 0; }, { timeout: 15000 });
  const d = await page.evaluate(() => {
    const v = document.querySelector("video"); v.pause(); v.controls = false;
    Object.assign(document.body.style, { margin: "0", background: "#000" });
    Object.assign(v.style, { position: "fixed", left: "0", top: "0", width: v.videoWidth + "px", height: v.videoHeight + "px" });
    return v.duration;
  });
  let n = 0;
  for (let t = 0; t < d; t += 0.5) {
    await page.evaluate((t) => new Promise((res) => { const v = document.querySelector("video"); v.onseeked = () => res(); v.currentTime = t; }), t);
    await new Promise((r) => setTimeout(r, 80));
    await page.screenshot({ path: path.join(out, `focus-deck-t${t.toFixed(1).padStart(4, "0")}s.png`), clip: { x: 30, y: 105, width: 300, height: 435 } });
    n++;
  }
  console.log(`saved ${n} frames from "${file}" (${d.toFixed(1)} s)`);
  await browser.close();
})();
