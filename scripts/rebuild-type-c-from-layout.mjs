/**
 * Rebuilds Type C plan media + scene hotspots from the authoritative layout JSON.
 * Geometric plan is the interactive source of truth (exact layoutFrame mapping).
 *
 * Usage: node scripts/rebuild-type-c-from-layout.mjs
 */
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";

const root = process.cwd();
const layoutPath = join(root, "public/projects/verde/layouts/type-c.json");
const projectPath = join(root, "public/projects/verde/project.json");
const outMaster = join(root, "assets/source/generated/verde-type-c-plan.jpg");
const outDiag = join(root, "assets/source/generated/verde-type-c-plan-diagram.png");

const layout = JSON.parse(readFileSync(layoutPath, "utf8"));
const IMG_W = 1280;
const IMG_H = 720;
const PAD_M = 0.8;
const S = Math.min((IMG_W * 0.9) / (layout.outline.width + PAD_M * 2), (IMG_H * 0.88) / (layout.outline.depth + PAD_M * 2));
const drawW = (layout.outline.width + PAD_M * 2) * S;
const drawH = (layout.outline.depth + PAD_M * 2) * S;
const ox = (IMG_W - drawW) / 2;
const oy = (IMG_H - drawH) / 2;
const p = (mx, my) => [ox + (mx + PAD_M) * S, oy + (my + PAD_M) * S];

const layoutFrame = [
  (ox + PAD_M * S) / IMG_W,
  (oy + PAD_M * S) / IMG_H,
  (ox + (PAD_M + layout.outline.width) * S) / IMG_W,
  (oy + (PAD_M + layout.outline.depth) * S) / IMG_H,
];

const region = [
  Math.max(0, layoutFrame[0] - 0.02),
  Math.max(0, layoutFrame[1] - 0.02),
  Math.min(1, layoutFrame[2] + 0.02),
  Math.min(1, layoutFrame[3] + 0.02),
];

const parts = [];
parts.push(`<rect width="${IMG_W}" height="${IMG_H}" fill="#f4efe6"/>`);
parts.push(`<rect x="${ox}" y="${oy}" width="${drawW}" height="${drawH}" fill="#f7f2ea" rx="8"/>`);

for (const room of layout.rooms) {
  const [x, y, w, h] = room.rect;
  const [x0, y0] = p(x, y);
  const fill = room.outdoor ? "#e8ebe3" : room.kind === "bathroom" ? "#ebe6e0" : "#f3ebe1";
  parts.push(`<rect x="${x0}" y="${y0}" width="${w * S}" height="${h * S}" fill="${fill}" stroke="#cfc6bb" stroke-width="1"/>`);
}

for (const item of layout.furniture ?? []) {
  const [x, y, w, h] = item.rect;
  const [x0, y0] = p(x, y);
  parts.push(`<rect x="${x0}" y="${y0}" width="${w * S}" height="${h * S}" fill="none" stroke="#9a9185" stroke-width="1.5" rx="3"/>`);
}

const t = layout.wallThickness;
for (const wall of layout.walls) {
  const thickness = (wall.kind === "exterior" ? t.exterior : t.interior) * S;
  const [x1, y1] = p(wall.from[0], wall.from[1]);
  const [x2, y2] = p(wall.to[0], wall.to[1]);
  parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#1d1d1b" stroke-width="${thickness}" stroke-linecap="square"/>`);
}

for (const opening of layout.openings) {
  const wall = layout.walls.find((entry) => entry.id === opening.wall);
  if (!wall) continue;
  const horizontal = wall.from[1] === wall.to[1];
  const thickness = ((wall.kind === "exterior" ? t.exterior : t.interior) * S) + 3;
  const [cx, cy] = opening.at;
  const half = (opening.width / 2) * S;
  const [pcx, pcy] = p(cx, cy);
  if (opening.kind === "window" || opening.kind === "sliding-door") {
    const color = opening.kind === "window" ? "#4f8fbf" : "#2f6f9f";
    if (horizontal) parts.push(`<line x1="${pcx - half}" y1="${pcy}" x2="${pcx + half}" y2="${pcy}" stroke="${color}" stroke-width="5"/>`);
    else parts.push(`<line x1="${pcx}" y1="${pcy - half}" x2="${pcx}" y2="${pcy + half}" stroke="${color}" stroke-width="5"/>`);
  } else if (opening.kind === "door" || opening.kind === "entry-door") {
    parts.push(`<rect x="${horizontal ? pcx - half : pcx - thickness / 2}" y="${horizontal ? pcy - thickness / 2 : pcy - half}" width="${horizontal ? half * 2 : thickness}" height="${horizontal ? thickness : half * 2}" fill="#f7f2ea"/>`);
  } else if (opening.kind === "passage") {
    parts.push(`<rect x="${horizontal ? pcx - half : pcx - thickness / 2}" y="${horizontal ? pcy - thickness / 2 : pcy - half}" width="${horizontal ? half * 2 : thickness}" height="${horizontal ? thickness : half * 2}" fill="#f3ebe1"/>`);
  }
}

for (const room of layout.rooms) {
  const [x, y, w, h] = room.rect;
  const [cx, cy] = p(x + w / 2, y + h / 2);
  const area = (w * h).toFixed(1);
  const size = Math.max(11, Math.min(18, w * S * 0.12));
  parts.push(`<text x="${cx}" y="${cy - 6}" font-family="Georgia, serif" font-size="${size}" font-weight="600" text-anchor="middle" fill="#1d1d1b">${room.label.en}</text>`);
  parts.push(`<text x="${cx}" y="${cy + size}" font-family="Arial, sans-serif" font-size="${size * 0.75}" text-anchor="middle" fill="#666">${area} m²</text>`);
}

parts.push(`<text x="${IMG_W / 2}" y="${oy - 14}" font-family="Georgia, serif" font-size="18" text-anchor="middle" fill="#1d1d1b">Type C · authoritative layout · ${layout.outline.width} × ${layout.outline.depth} m</text>`);
parts.push(`<text x="${IMG_W / 2}" y="${oy + drawH + 28}" font-family="Arial, sans-serif" font-size="12" text-anchor="middle" fill="#666">Interior ${layout.areas?.interiorSqm ?? "—"} m² · Terrace ${layout.areas?.terraceSqm ?? "—"} m² · Gross ${layout.areas?.grossSqm ?? "—"} m²</text>`);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${IMG_W}" height="${IMG_H}" viewBox="0 0 ${IMG_W} ${IMG_H}">${parts.join("")}</svg>`;
mkdirSync(dirname(outMaster), { recursive: true });

const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: IMG_W, height: IMG_H } });
await page.setContent(`<body style="margin:0;background:#f4efe6">${svg}</body>`);
await page.locator("svg").screenshot({ path: outDiag, type: "png" });
await browser.close();

await sharp(outDiag).jpeg({ quality: 92 }).toFile(outMaster);

const project = JSON.parse(readFileSync(projectPath, "utf8"));
const planScene = project.scenes.find((scene) => scene.id === "type-c-plan");
if (!planScene) throw new Error("type-c-plan scene missing");
planScene.layoutFrame = layoutFrame.map((n) => Number(n.toFixed(4)));
planScene.region = region.map((n) => Number(n.toFixed(4)));
planScene.fit = "contain";
const typeC = project.apartmentTypes.find((type) => type.id === "type-c");
const navigable = new Set(Object.keys(typeC?.rooms ?? {}));
// Corridor supports circulation in the layout but is not a separate interior destination.
planScene.rooms = layout.rooms.filter((room) => navigable.has(room.id)).map((room) => ({ roomId: room.id }));

if (project.assets["type-c-plan"]) {
  project.assets["type-c-plan"].source = "assets/source/generated/verde-type-c-plan.jpg";
  project.assets["type-c-plan"].provenance = {
    kind: "rendered",
    tool: "scripts/rebuild-type-c-from-layout.mjs",
    basedOn: ["layouts/type-c.json"],
    license: "Generated for this project; see assets/ATTRIBUTION.md",
    note: "Geometric plan rendered from authoritative Type C layout — hotspot source of truth",
  };
}

writeFileSync(projectPath, `${JSON.stringify(project, null, 2)}\n`);

const computed = layout.rooms.reduce(
  (acc, room) => {
    const area = room.rect[2] * room.rect[3];
    if (room.outdoor) acc.terrace += area;
    else acc.interior += area;
    return acc;
  },
  { interior: 0, terrace: 0 },
);

console.log(
  JSON.stringify(
    {
      layoutFrame: planScene.layoutFrame,
      region: planScene.region,
      rooms: planScene.rooms.length,
      computedAreas: {
        interiorSqm: Number(computed.interior.toFixed(1)),
        terraceSqm: Number(computed.terrace.toFixed(1)),
        grossSqm: Number((computed.interior + computed.terrace).toFixed(1)),
      },
      outMaster,
    },
    null,
    2,
  ),
);
