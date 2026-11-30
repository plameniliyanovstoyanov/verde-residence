// Renders a metric layout JSON as a clean architectural line drawing (SVG + PNG).
// The PNG is the geometric reference handed to image generation / rendering tools.
// Usage: node scripts/render-layout-diagram.mjs <layout.json> <outBasePath>
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const [layoutArg, outArg] = process.argv.slice(2);
if (!layoutArg || !outArg) {
  console.error("Usage: node scripts/render-layout-diagram.mjs <layout.json> <outBasePath>");
  process.exit(1);
}
const layout = JSON.parse(readFileSync(layoutArg, "utf8"));
const S = 100; // px per metre
const PAD = 1.2;
const extentW = Math.max(layout.outline.width, ...layout.rooms.map((r) => r.rect[0] + r.rect[2]));
const extentD = Math.max(layout.outline.depth, ...layout.rooms.map((r) => r.rect[1] + r.rect[3]));
const W = (extentW + PAD * 2) * S;
const H = (extentD + PAD * 2) * S;
const p = (m) => (m + PAD) * S;
const t = layout.wallThickness;

const parts = [];
parts.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`);
for (const room of layout.rooms) {
  const [x, y, w, h] = room.rect;
  parts.push(`<rect x="${p(x)}" y="${p(y)}" width="${w * S}" height="${h * S}" fill="${room.outdoor ? "#eef0ea" : "#f6f1e8"}" stroke="#b9b2a6" stroke-width="1" stroke-dasharray="${room.outdoor ? "8 6" : "0"}"/>`);
}
for (const item of layout.furniture) {
  const [x, y, w, h] = item.rect;
  parts.push(`<rect x="${p(x)}" y="${p(y)}" width="${w * S}" height="${h * S}" fill="none" stroke="#8a8478" stroke-width="2" rx="4"/>`);
}
for (const wall of layout.walls) {
  const thickness = (wall.kind === "exterior" ? t.exterior : t.interior) * S;
  parts.push(`<line x1="${p(wall.from[0])}" y1="${p(wall.from[1])}" x2="${p(wall.to[0])}" y2="${p(wall.to[1])}" stroke="#1d1d1b" stroke-width="${thickness}" stroke-linecap="square"/>`);
}
for (const opening of layout.openings) {
  const wall = layout.walls.find((w) => w.id === opening.wall);
  const horizontal = wall.from[1] === wall.to[1];
  const thickness = (wall.kind === "exterior" ? t.exterior : t.interior) * S + 4;
  const [cx, cy] = opening.at;
  const half = (opening.width / 2) * S;
  const x = horizontal ? p(cx) - half : p(cx) - thickness / 2;
  const y = horizontal ? p(cy) - thickness / 2 : p(cy) - half;
  const w = horizontal ? half * 2 : thickness;
  const h = horizontal ? thickness : half * 2;
  parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff"/>`);
  if (opening.kind === "window" || opening.kind === "sliding-door") {
    const glass = opening.kind === "window" ? "#4f8fbf" : "#2f6f9f";
    if (horizontal) parts.push(`<line x1="${x}" y1="${p(cy)}" x2="${x + w}" y2="${p(cy)}" stroke="${glass}" stroke-width="6"/>`);
    else parts.push(`<line x1="${p(cx)}" y1="${y}" x2="${p(cx)}" y2="${y + h}" stroke="${glass}" stroke-width="6"/>`);
  } else if (opening.kind === "door" || opening.kind === "entry-door") {
    const r = opening.width * S;
    if (horizontal) parts.push(`<path d="M ${x} ${p(cy)} l 0 ${r} A ${r} ${r} 0 0 0 ${x + r} ${p(cy)}" fill="none" stroke="#c2410c" stroke-width="3"/>`);
    else parts.push(`<path d="M ${p(cx)} ${y} l ${r} 0 A ${r} ${r} 0 0 1 ${p(cx)} ${y + r}" fill="none" stroke="#c2410c" stroke-width="3"/>`);
  }
}
const withLabels = !process.argv.includes("--no-labels");
for (const room of withLabels ? layout.rooms : []) {
  const [x, y, w, h] = room.rect;
  const area = (w * h).toFixed(1);
  const k = Math.min(1, w / 3.2);
  parts.push(`<text x="${p(x + w / 2)}" y="${p(y + h / 2) - 8 * k}" font-family="Arial" font-size="${30 * k}" font-weight="700" text-anchor="middle" fill="#1d1d1b">${room.label.en.toUpperCase()}</text>`);
  parts.push(`<text x="${p(x + w / 2)}" y="${p(y + h / 2) + 28 * k}" font-family="Arial" font-size="${22 * k}" text-anchor="middle" fill="#555">${area} m²</text>`);
}
if (withLabels) parts.push(`<text x="${p(0)}" y="${p(0) - 40}" font-family="Arial" font-size="26" fill="#1d1d1b">${layout.name.en} — ${layout.outline.width} × ${layout.outline.depth} m — north up</text>`);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join("")}</svg>`;

const outBase = resolve(outArg);
mkdirSync(dirname(outBase), { recursive: true });
writeFileSync(`${outBase}.svg`, svg);
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: Math.ceil(W), height: Math.ceil(H) } });
await page.setContent(`<body style="margin:0">${svg}</body>`);
await page.locator("svg").screenshot({ path: `${outBase}.png` });
await browser.close();
console.log(`${outBase}.svg`, `${outBase}.png`, `${W}x${H}`);
