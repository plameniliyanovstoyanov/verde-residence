import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

mkdirSync("docs/qa", { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://127.0.0.1:4173/verde-residence/?lang=en#/A401/room/living");
await page.waitForSelector('.stage[data-settled="true"][data-state="PANORAMA"]', { timeout: 20000 });
await page.waitForSelector("canvas.panorama-canvas");
await page.waitForFunction(() => {
  const canvas = document.querySelector("canvas.panorama-canvas");
  return Boolean(canvas && canvas.width > 0 && !document.querySelector(".panorama-loading"));
}, null, { timeout: 20000 });
await page.screenshot({ path: "docs/qa/a401-pano-living.png" });

const box = await page.locator("canvas.panorama-canvas").boundingBox();
if (!box) throw new Error("no canvas box");
await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5, { steps: 12 });
await page.mouse.up();
await page.waitForTimeout(400);
await page.screenshot({ path: "docs/qa/a401-pano-living-rotated.png" });

const kitchen = page.locator(".panorama-hotspot", { hasText: "Kitchen" }).first();
if ((await kitchen.count()) > 0) {
  await kitchen.click({ force: true });
  await page.waitForFunction(() => window.__VERDE__.engine.controller.getSnapshot().roomId === "kitchen");
  await page.waitForSelector('.stage[data-settled="true"][data-state="PANORAMA"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: "docs/qa/a401-pano-kitchen-via-door.png" });
}

await page.locator('.room-nav button[data-room="hall"]').click();
await page.waitForFunction(() => window.__VERDE__.engine.controller.getSnapshot().roomId === "hall");
await page.waitForTimeout(500);
await page.screenshot({ path: "docs/qa/a401-pano-hall.png" });

console.log("captured", await page.evaluate(() => window.__VERDE__.engine.controller.getSnapshot()));
await browser.close();
