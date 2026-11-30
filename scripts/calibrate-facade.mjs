// Development aid: renders every facade hotspot outlined so grid alignment can be checked by eye.
// Usage: node scripts/calibrate-facade.mjs [baseUrl] [out.png] [variant]
import { chromium } from "@playwright/test";

const [baseUrl = "http://127.0.0.1:5173/", out = "facade-calibration.png", variant = "day"] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(baseUrl);
await page.waitForSelector('.stage[data-settled="true"]');
if (variant !== "day") {
  await page.locator(".segmented button").nth(1).click();
  await page.waitForTimeout(1200);
}
await page.addStyleTag({
  content: `.unit-hotspot polygon{fill:rgba(255,0,80,.12)!important;stroke:#ff0050!important;stroke-width:1.5!important}
  .chrome,.unit-markers{display:none!important}`
});
await page.waitForTimeout(200);
await page.screenshot({ path: out, clip: { x: 480, y: 40, width: 1100, height: 760 } });
await browser.close();
console.log(`wrote ${out}`);
