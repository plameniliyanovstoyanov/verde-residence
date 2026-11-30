import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

mkdirSync("docs/qa", { recursive: true });
const base = process.argv[2] ?? "http://127.0.0.1:5173";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${base}/?lang=en#/A401/room/living`);
await page.waitForSelector('.stage[data-settled="true"]', { timeout: 20000 });
const snap = await page.evaluate(() => window.__VERDE__.engine.controller.getSnapshot());
const painted = await page.evaluate(() => {
  const layer = document.querySelector('.stage-layer[data-active="true"]');
  const img = layer?.querySelector("img.scene-image");
  const canvas = layer?.querySelector("canvas.panorama-canvas");
  return {
    scene: layer?.getAttribute("data-scene"),
    hasImage: Boolean(img && img.complete && img.naturalWidth > 0),
    hasCanvas: Boolean(canvas && canvas.width > 0),
    banner: document.querySelector(".panorama-placeholder-banner")?.textContent ?? null,
  };
});
await page.screenshot({ path: "docs/qa/a401-living-restored.png" });
console.log(JSON.stringify({ snap, painted }, null, 2));
if (snap.state !== "INTERIOR_ROOM" || snap.sceneId !== "type-c-living" || !painted.hasImage || painted.banner) {
  process.exitCode = 1;
}
await browser.close();
