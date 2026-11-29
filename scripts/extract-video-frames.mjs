// Extracts evenly spaced frames from local reference videos using a real browser decoder.
// Usage: node scripts/extract-video-frames.mjs <video.mp4> <outDir> [count]
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, basename } from "node:path";
import { pathToFileURL } from "node:url";

const [videoArg, outArg, countArg] = process.argv.slice(2);
if (!videoArg || !outArg) {
  console.error("Usage: node scripts/extract-video-frames.mjs <video.mp4> <outDir> [count]");
  process.exit(1);
}
const count = Number(countArg ?? 12);
const outDir = resolve(outArg);
mkdirSync(outDir, { recursive: true });
const name = basename(videoArg, ".mp4");
const html = resolve(outDir, `${name}.html`);
writeFileSync(
  html,
  `<body style="margin:0;background:#000"><video id="v" muted preload="auto" style="display:block;max-width:100vw;max-height:100vh" src="${pathToFileURL(resolve(videoArg)).href}"></video></body>`,
);

const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 1280, height: 1280 } });
await page.goto(pathToFileURL(html).href);
await page.waitForFunction(() => document.querySelector("video").readyState >= 2, null, { timeout: 20000 });
const meta = await page.evaluate(() => {
  const v = document.querySelector("video");
  return { duration: v.duration, width: v.videoWidth, height: v.videoHeight };
});
console.log(JSON.stringify(meta));
const video = page.locator("video");
for (let i = 0; i < count; i += 1) {
  const t = (meta.duration * (i + 0.5)) / count;
  await page.evaluate(
    (time) =>
      new Promise((done) => {
        const v = document.querySelector("video");
        v.onseeked = () => requestAnimationFrame(() => done());
        v.currentTime = time;
      }),
    t,
  );
  const file = `${outDir}/${name}-${String(i).padStart(2, "0")}-${t.toFixed(1)}s.jpg`;
  await video.screenshot({ path: file, type: "jpeg", quality: 85 });
  console.log(file);
}
await browser.close();
