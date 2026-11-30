// Captures the customer journey as screenshots (and optionally a video) with a real browser.
// Usage: node scripts/capture-journey.mjs [baseUrl] [outDir] [--video] [--mobile]
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith("--")));
const [baseUrl = "http://127.0.0.1:5173/", outDir = "docs/screenshots"] = args.filter((arg) => !arg.startsWith("--"));
const mobile = flags.has("--mobile");
const suffix = mobile ? "mobile" : "desktop";
const viewport = mobile ? { width: 390, height: 844 } : { width: 1600, height: 900 };

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ channel: "msedge" });
const context = await browser.newContext({
  viewport,
  deviceScaleFactor: mobile ? 2 : 1,
  hasTouch: mobile,
  isMobile: mobile,
  ...(flags.has("--video") ? { recordVideo: { dir: path.join(outDir, "video"), size: viewport } } : {})
});
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(String(error)));
page.on("response", (response) => {
  if (response.status() >= 400) consoleErrors.push(`${response.status()} ${response.url()}`);
});

const settled = async (state) => {
  const selector = state ? `.stage[data-settled="true"][data-state="${state}"]` : '.stage[data-settled="true"]';
  await page.waitForSelector(selector, { timeout: 15000 });
  await page.waitForTimeout(250);
};
const shot = async (name) => {
  const file = path.join(outDir, `${suffix}-${name}.png`);
  await page.screenshot({ path: file });
  console.log(`captured ${file}`);
};

const t0 = Date.now();
await page.goto(`${baseUrl}${baseUrl.includes("?") ? "&" : "?"}lang=en`);
await settled();
const firstView = Date.now() - t0;
await shot("01-exterior-day");

if (!mobile) {
  const orbitRight = page.getByRole("button", { name: /next angle|следващ/i });
  if (await orbitRight.count()) {
    for (let i = 0; i < 4; i += 1) await orbitRight.click();
    await page.waitForTimeout(200);
    await shot("01b-exterior-orbit");
    const reset = page.getByRole("button", { name: /full view|цял изглед/i });
    if (await reset.count()) await reset.click();
    await page.waitForTimeout(200);
  }
}

const unit = page.locator('.unit-hotspot[data-unit="A301"]');
const box = await unit.boundingBox();
if (box && !mobile) {
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(250);
  await shot("02-exterior-hover");
}

await page.getByRole("button", { name: /evening|вечер/i }).click();
await page.waitForTimeout(1200);
await shot("03-exterior-evening");
await page.getByRole("button", { name: /^day$|^ден$/i }).click();
await page.waitForTimeout(1000);

if (mobile) {
  await unit.tap();
  await page.waitForTimeout(250);
  await shot("02-exterior-preview");
  await page.locator(".unit-tooltip .button").click();
} else {
  await unit.click();
}
await settled("APARTMENT_PLAN");
await shot("04-plan");

await page.locator(".view-switch .segmented button").nth(1).click();
await settled("APARTMENT_DOLLHOUSE");
await shot("05-dollhouse");

await page.locator(".view-switch .button.dark").click();
await settled("INTERIOR_ROOM");
await page.waitForTimeout(400);
await shot("06-room-living");

for (const room of ["kitchen", "bedroom", "bathroom", "entrance", "balcony"]) {
  await page.locator(`.room-nav button[data-room="${room}"]`).click();
  await page.waitForSelector(`.room-nav button[data-room="${room}"][aria-current="page"]`);
  await settled("INTERIOR_ROOM");
  await shot(`07-room-${room}`);
}

await page.locator(".back-button").click();
await settled("APARTMENT_DOLLHOUSE");
await shot("08-back-to-apartment");
await page.locator(".back-button").click();
await settled("EXTERIOR");
await shot("09-back-to-exterior");

// Distinct apartment types for visual QA
for (const [unitId, label] of [
  ["A102", "type-a"],
  ["A201", "type-b"],
  ["A501", "type-d"],
]) {
  await page.locator(`.unit-hotspot[data-unit="${unitId}"]`).click({ force: true });
  await settled("APARTMENT_PLAN");
  await shot(`10-plan-${label}`);
  await page.locator(".view-switch .segmented button").nth(1).click();
  await settled("APARTMENT_DOLLHOUSE");
  await shot(`11-dollhouse-${label}`);
  await page.locator(".back-button").click();
  await settled("EXTERIOR");
}

const timings = await page.evaluate(() => window.__VERDE_TIMINGS__ ?? []);
await writeFile(
  path.join(outDir, `${suffix}-report.json`),
  JSON.stringify({ baseUrl, viewport, firstViewMs: firstView, timings, consoleErrors }, null, 2)
);
console.log(JSON.stringify({ firstViewMs: firstView, timings, consoleErrors }, null, 2));
const video = page.video();
await context.close();
if (video) {
  const target = path.join(outDir, `${suffix}-journey.webm`);
  await video.saveAs(target);
  await video.delete();
  console.log(`recorded ${target}`);
}
await browser.close();
