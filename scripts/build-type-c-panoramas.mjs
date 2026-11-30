/**
 * Builds Type C / A401 panorama room graph from layouts/type-c.json openings
 * and wraps each room still into an equirectangular master for 360 look-around.
 *
 * Usage: node scripts/build-type-c-panoramas.mjs
 */
import sharp from "sharp";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const projectPath = join(root, "public/projects/verde/project.json");
const layoutPath = join(root, "public/projects/verde/layouts/type-c.json");
const outDir = join(root, "assets/source/generated/panoramas/type-c");
mkdirSync(outDir, { recursive: true });

const W = 4096;
const H = 2048;
const layout = JSON.parse(readFileSync(layoutPath, "utf8"));
const project = JSON.parse(readFileSync(projectPath, "utf8"));

const roomMeta = {
  living: { en: "Living", bg: "Дневна", still: "assets/source/generated/verde-type-c-living.jpg" },
  kitchen: { en: "Kitchen", bg: "Кухня", still: "assets/source/generated/verde-type-c-kitchen.jpg" },
  entrance: { en: "Entrance", bg: "Антре", still: "assets/source/generated/verde-type-c-entrance.jpg" },
  hall: { en: "Corridor", bg: "Коридор", still: "assets/source/generated/panoramas/type-c/hall-flat.jpg" },
  bathroom: { en: "Bathroom", bg: "Баня", still: "assets/source/generated/verde-type-c-bathroom.jpg" },
  study: { en: "Study", bg: "Кабинет", still: "assets/source/generated/verde-type-c-study.jpg" },
  bedroom: { en: "Bedroom 1", bg: "Спалня 1", still: "assets/source/generated/verde-type-c-bedroom.jpg" },
  "bedroom-2": { en: "Bedroom 2", bg: "Спалня 2", still: "assets/source/generated/verde-type-c-bedroom-2.jpg" },
  "bedroom-3": { en: "Bedroom 3", bg: "Спалня 3", still: "assets/source/generated/verde-type-c-bedroom-3.jpg" },
  balcony: { en: "Terrace", bg: "Тераса", still: "assets/source/generated/verde-type-c-terrace.jpg" },
};

function center(room) {
  const [x, y, w, d] = room.rect;
  return [x + w / 2, y + d / 2];
}

/** Plan metres: +Y south, north=up → yaw 0 looks north. */
function yawDeg(from, to) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  return (Math.atan2(dx, -dy) * 180) / Math.PI;
}

function kindFor(opening) {
  if (opening.kind === "sliding-door") return "terrace";
  if (opening.kind === "passage" || opening.kind === "entry-door") return "passage";
  return "door";
}

/** Bidirectional doorway graph from layout openings + openRooms. */
function buildGraph() {
  const byId = new Map(layout.rooms.map((room) => [room.id, room]));
  const graph = Object.fromEntries(layout.rooms.map((room) => [room.id, []]));

  const add = (fromId, toId, at, kind, id) => {
    const from = byId.get(fromId);
    if (!from || !graph[fromId]) return;
    const yaw = Math.round(yawDeg(center(from), at) * 10) / 10;
    if (graph[fromId].some((hotspot) => hotspot.to === toId)) return;
    graph[fromId].push({ id, to: toId, kind, yawDeg: yaw, pitchDeg: -2 });
  };

  for (const opening of layout.openings) {
    if (opening.kind === "window") continue;
    const rooms = opening.rooms ?? [];
    if (rooms.length === 1) continue;
    if (rooms.length >= 2) {
      add(rooms[0], rooms[1], opening.at, kindFor(opening), `${opening.id}:${rooms[0]}>${rooms[1]}`);
      add(rooms[1], rooms[0], opening.at, kindFor(opening), `${opening.id}:${rooms[1]}>${rooms[0]}`);
    }
  }

  for (const [a, b] of layout.openRooms ?? []) {
    const roomA = byId.get(a);
    const roomB = byId.get(b);
    if (!roomA || !roomB) continue;
    const mid = [(center(roomA)[0] + center(roomB)[0]) / 2, (center(roomA)[1] + center(roomB)[1]) / 2];
    add(a, b, mid, "passage", `open:${a}>${b}`);
    add(b, a, mid, "passage", `open:${b}>${a}`);
  }

  return graph;
}

const graph = buildGraph();

async function makePanorama(roomId, hotspots) {
  const meta = roomMeta[roomId];
  const stillPath = join(root, meta?.still ?? "");
  const label = layout.rooms.find((room) => room.id === roomId)?.label?.en ?? roomId;

  const doorMarks = hotspots
    .map((hotspot) => {
      const u = ((hotspot.yawDeg + 180) / 360) * W;
      const v = H * 0.52;
      const name = roomMeta[hotspot.to]?.en ?? hotspot.to;
      return `
        <g>
          <rect x="${u - 70}" y="${v - 160}" width="140" height="220" rx="12" fill="rgba(20,24,22,0.35)" stroke="rgba(255,250,243,0.75)" stroke-width="4"/>
          <circle cx="${u}" cy="${v}" r="26" fill="rgba(255,250,243,0.92)"/>
          <text x="${u}" y="${v + 70}" text-anchor="middle" font-family="Arial" font-size="28" fill="#fffaf3">${name}</text>
        </g>`;
    })
    .join("");

  const baseSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#8fa3b0"/>
      <stop offset="38%" stop-color="#d9cfc0"/>
      <stop offset="62%" stop-color="#c4b39d"/>
      <stop offset="100%" stop-color="#6a5e52"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  <text x="${W / 2}" y="120" text-anchor="middle" font-family="Georgia, serif" font-size="64" fill="rgba(255,250,243,0.85)">${label}</text>
  <text x="${W / 2}" y="180" text-anchor="middle" font-family="Arial" font-size="28" fill="rgba(255,230,200,0.9)">Drag to look around · click door markers to move</text>
  ${doorMarks}
</svg>`;

  const base = await sharp(Buffer.from(baseSvg)).jpeg({ quality: 90 }).toBuffer();
  const composites = [];

  if (meta?.still && existsSync(stillPath)) {
    const bandW = Math.round(W * 0.42);
    const bandH = Math.round(H * 0.58);
    const still = await sharp(stillPath)
      .resize(bandW, bandH, { fit: "cover", position: "centre" })
      .jpeg({ quality: 88 })
      .toBuffer();
    // Place the hero still facing yaw ≈ 0 (equirect centre).
    composites.push({ input: still, left: Math.round((W - bandW) / 2), top: Math.round(H * 0.22) });
  }

  const out = join(outDir, `${roomId}.jpg`);
  await sharp(base)
    .composite(composites)
    .jpeg({ quality: 88, mozjpeg: true })
    .toFile(out);
  return out;
}

for (const room of layout.rooms) {
  const hotspots = (graph[room.id] ?? []).map((hotspot) => ({
    ...hotspot,
    label: {
      en: roomMeta[hotspot.to]?.en ?? hotspot.to,
      bg: roomMeta[hotspot.to]?.bg ?? hotspot.to,
    },
  }));
  await makePanorama(room.id, hotspots);

  const assetId = `type-c-pano-${room.id}`;
  project.assets[assetId] = {
    kind: "panorama",
    projection: "equirectangular",
    source: `assets/source/generated/panoramas/type-c/${room.id}.jpg`,
    width: W,
    height: H,
    widths: [2048, 4096],
    formats: ["avif", "webp", "jpg"],
    priority: room.id === "living" ? "next" : "lazy",
    provenance: {
      kind: "ai-generated",
      tool: "scripts/build-type-c-panoramas.mjs",
      basedOn: [roomMeta[room.id]?.still, "layouts/type-c.json"].filter(Boolean),
      license: "Generated for this project; see assets/ATTRIBUTION.md",
      note: "Guided 360 node from room still + layout doorway yaw. Replace with true photoreal equirectangular masters when available.",
    },
  };

  const sceneId = `type-c-pano-${room.id}`;
  const scene = {
    id: sceneId,
    type: "PANORAMA",
    apartmentType: "type-c",
    roomId: room.id,
    asset: assetId,
    initialYawDeg: 0,
    initialPitchDeg: 0,
    hotspots,
  };
  const existing = project.scenes.findIndex((entry) => entry.id === sceneId);
  if (existing >= 0) project.scenes[existing] = scene;
  else project.scenes.push(scene);

  const flat = project.scenes.find(
    (entry) => entry.type === "INTERIOR_ROOM" && entry.apartmentType === "type-c" && entry.roomId === room.id,
  );
  if (flat) flat.panorama = assetId;
}

const typeC = project.apartmentTypes.find((type) => type.id === "type-c");
if (typeC) typeC.rooms = { ...typeC.rooms, hall: typeC.rooms.hall ?? "type-c-hall" };

writeFileSync(projectPath, `${JSON.stringify(project, null, 2)}\n`);
console.log("Type C panorama graph:");
for (const [roomId, hotspots] of Object.entries(graph)) {
  console.log(
    `  ${roomId}:`,
    hotspots.map((hotspot) => `${hotspot.to}@${hotspot.yawDeg}°`).join(", ") || "(none)",
  );
}
