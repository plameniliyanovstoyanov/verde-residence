import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

mkdirSync("docs/qa", { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: "docs/qa", size: { width: 1280, height: 720 } },
});
const page = await context.newPage();
await page.goto("http://127.0.0.1:4173/verde-residence/?lang=en#/A401/room/living");
await page.waitForSelector('.stage[data-settled="true"][data-state="PANORAMA"]');
await page.waitForFunction(() => document.querySelector("canvas.panorama-canvas")?.width > 0);

const box = await page.locator("canvas.panorama-canvas").boundingBox();
await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.5);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.5, { steps: 20 });
await page.mouse.up();
await page.waitForTimeout(600);

const kitchen = page.locator(".panorama-hotspot", { hasText: "Kitchen" }).first();
if ((await kitchen.count()) > 0) await kitchen.click({ force: true });
else await page.locator('.room-nav button[data-room="kitchen"]').click();
await page.waitForFunction(() => window.__VERDE__.engine.controller.getSnapshot().roomId === "kitchen", null, { timeout: 15000 });
await page.waitForTimeout(700);

await page.locator('.room-nav button[data-room="hall"]').click();
await page.waitForFunction(() => window.__VERDE__.engine.controller.getSnapshot().roomId === "hall");
await page.waitForTimeout(700);

await page.locator('.room-nav button[data-room="bedroom"]').click();
await page.waitForFunction(() => window.__VERDE__.engine.controller.getSnapshot().roomId === "bedroom");
await page.waitForTimeout(700);

const video = page.video();
await context.close();
await browser.close();
const path = await video?.path();
console.log("video", path);
