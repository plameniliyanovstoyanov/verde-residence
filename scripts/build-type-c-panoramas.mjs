/**
 * Builds Type C / A401 panorama room graph:
 * - equirectangular 2:1 masters (honest placeholders until photoreal CG is approved)
 * - PANORAMA scenes with doorway yaw/pitch hotspots
 * - prefers panorama over flat INTERIOR_ROOM on ENTER_ROOM
 *
 * Usage: node scripts/build-type-c-panoramas.mjs
 */
import sharp from "sharp";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";

const root = process.cwd();
const projectPath = join(root, "public/projects/verde/project.json");
const outDir = join(root, "assets/source/generated/panoramas/type-c");
mkdirSync(outDir, { recursive: true });

const W = 4096;
const H = 2048;

const rooms = [
  { id: "living", name: "Living room", en: "Living", bg: "Дневна" },
  { id: "kitchen", name: "Kitchen and dining", en: "Kitchen", bg: "Кухня" },
  { id: "entrance", name: "Entrance hall", en: "Entrance", bg: "Антре" },
  { id: "hall", name: "Corridor", en: "Corridor", bg: "Коридор" },
  { id: "bathroom", name: "Bathroom", en: "Bathroom", bg: "Баня" },
  { id: "study", name: "Study", en: "Study", bg: "Кабинет" },
  { id: "bedroom", name: "Bedroom 1", en: "Bedroom 1", bg: "Спалня 1" },
  { id: "bedroom-2", name: "Bedroom 2", en: "Bedroom 2", bg: "Спалня 2" },
  { id: "bedroom-3", name: "Bedroom 3", en: "Bedroom 3", bg: "Спалня 3" },
  { id: "balcony", name: "Terrace", en: "Terrace", bg: "Тераса" },
];

/** Door / passage graph for Type C — yawDeg faces the opening from room centre. */
const graph = {
  living: [
    { id: "living-kitchen", to: "kitchen", kind: "passage", yawDeg: -10, pitchDeg: -2 },
    { id: "living-hall", to: "hall", kind: "passage", yawDeg: 75, pitchDeg: -2 },
    { id: "living-bed3", to: "bedroom-3", kind: "door", yawDeg: 110, pitchDeg: -2 },
    { id: "living-terrace", to: "balcony", kind: "terrace", yawDeg: 175, pitchDeg: -4 },
  ],
  kitchen: [{ id: "kitchen-living", to: "living", kind: "passage", yawDeg: 170, pitchDeg: -2 }],
  entrance: [
    { id: "entrance-hall", to: "hall", kind: "passage", yawDeg: 175, pitchDeg: -2 },
    { id: "entrance-bath", to: "bathroom", kind: "door", yawDeg: 55, pitchDeg: -2 },
    { id: "entrance-study", to: "study", kind: "door", yawDeg: 95, pitchDeg: -2 },
  ],
  hall: [
    { id: "hall-living", to: "living", kind: "passage", yawDeg: -95, pitchDeg: -2 },
    { id: "hall-entrance", to: "entrance", kind: "passage", yawDeg: -5, pitchDeg: -2 },
    { id: "hall-bed1", to: "bedroom", kind: "door", yawDeg: 40, pitchDeg: -2 },
    { id: "hall-bed2", to: "bedroom-2", kind: "door", yawDeg: 95, pitchDeg: -2 },
  ],
  bathroom: [{ id: "bath-entrance", to: "entrance", kind: "door", yawDeg: -120, pitchDeg: -2 }],
  study: [{ id: "study-entrance", to: "entrance", kind: "door", yawDeg: -140, pitchDeg: -2 }],
  bedroom: [{ id: "bed1-hall", to: "hall", kind: "door", yawDeg: -150, pitchDeg: -2 }],
  "bedroom-2": [{ id: "bed2-hall", to: "hall", kind: "door", yawDeg: -160, pitchDeg: -2 }],
  "bedroom-3": [{ id: "bed3-living", to: "living", kind: "door", yawDeg: -90, pitchDeg: -2 }],
  balcony: [{ id: "terrace-living", to: "living", kind: "terrace", yawDeg: 0, pitchDeg: -2 }],
};

async function makePlaceholder(room) {
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#6f8798"/>
      <stop offset="42%" stop-color="#cfc4b4"/>
      <stop offset="58%" stop-color="#b8a793"/>
      <stop offset="100%" stop-color="#5c5348"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  <g fill="none" stroke="rgba(255,250,243,0.35)" stroke-width="4">
    <line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}"/>
    <line x1="${W / 4}" y1="0" x2="${W / 4}" y2="${H}"/>
    <line x1="${W / 2}" y1="0" x2="${W / 2}" y2="${H}"/>
    <line x1="${(3 * W) / 4}" y1="0" x2="${(3 * W) / 4}" y2="${H}"/>
  </g>
  <text x="${W / 2}" y="${H / 2 - 40}" text-anchor="middle" font-family="Georgia, serif" font-size="92" fill="#fffaf3">${room.name}</text>
  <text x="${W / 2}" y="${H / 2 + 40}" text-anchor="middle" font-family="Arial, sans-serif" font-size="42" fill="#fffaf3">Equirectangular PLACEHOLDER · 4096×2048</text>
  <text x="${W / 2}" y="${H / 2 + 110}" text-anchor="middle" font-family="Arial, sans-serif" font-size="34" fill="#ffe6c8">Replace with photoreal Type C panorama before investor demo</text>
  ${(graph[room.id] ?? [])
    .map((hotspot) => {
      const u = ((hotspot.yawDeg + 180) / 360) * W;
      const v = H * 0.5 - (hotspot.pitchDeg / 90) * (H * 0.25);
      return `<circle cx="${u}" cy="${v}" r="28" fill="rgba(255,250,243,0.85)"/><text x="${u}" y="${v + 70}" text-anchor="middle" font-family="Arial" font-size="28" fill="#fffaf3">${hotspot.to}</text>`;
    })
    .join("")}
</svg>`;
  const out = join(outDir, `${room.id}.jpg`);
  await sharp(Buffer.from(svg)).jpeg({ quality: 88, mozjpeg: true }).toFile(out);
  return out;
}

const project = JSON.parse(readFileSync(projectPath, "utf8"));

for (const room of rooms) {
  await makePlaceholder(room);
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
      kind: "placeholder",
      tool: "scripts/build-type-c-panoramas.mjs",
      basedOn: ["layouts/type-c.json"],
      license: "Generated for this project; see assets/ATTRIBUTION.md",
      note: "PLACEHOLDER equirectangular — not photoreal. Must be replaced with approved Type C room panorama before commercial use.",
    },
  };

  const sceneId = `type-c-pano-${room.id}`;
  const hotspots = (graph[room.id] ?? []).map((hotspot) => ({
    ...hotspot,
    label: {
      en: rooms.find((entry) => entry.id === hotspot.to)?.en ?? hotspot.to,
      bg: rooms.find((entry) => entry.id === hotspot.to)?.bg ?? hotspot.to,
    },
  }));
  const existing = project.scenes.findIndex((scene) => scene.id === sceneId);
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
  if (existing >= 0) project.scenes[existing] = scene;
  else project.scenes.push(scene);

  // Link flat interior scenes to panorama when they exist.
  const flat = project.scenes.find((entry) => entry.type === "INTERIOR_ROOM" && entry.apartmentType === "type-c" && entry.roomId === room.id);
  if (flat) flat.panorama = assetId;
}

const typeC = project.apartmentTypes.find((type) => type.id === "type-c");
if (typeC) {
  typeC.rooms = {
    ...typeC.rooms,
    hall: "type-c-hall",
  };
}

const plan = project.scenes.find((scene) => scene.id === "type-c-plan");
if (plan?.type === "APARTMENT_PLAN" && !plan.rooms.some((entry) => entry.roomId === "hall")) {
  // Insert corridor between study and living so plan / minimap stay in layout order.
  const studyIndex = plan.rooms.findIndex((entry) => entry.roomId === "study");
  plan.rooms.splice(studyIndex + 1, 0, { roomId: "hall" });
}

const dollhouse = project.scenes.find((scene) => scene.id === "type-c-dollhouse");
if (dollhouse?.type === "APARTMENT_DOLLHOUSE" && !dollhouse.rooms.some((entry) => entry.roomId === "hall")) {
  dollhouse.rooms.push({ roomId: "hall", anchor: [0.62, 0.38] });
}

// Distinct flat corridor fallback (panorama is primary) — must not share another room's master.
const hallFlatSource = "assets/source/generated/panoramas/type-c/hall-flat.jpg";
const hallFlatPath = join(root, hallFlatSource);
if (!existsSync(hallFlatPath)) {
  await sharp({
    create: {
      width: 1920,
      height: 1080,
      channels: 3,
      background: { r: 92, g: 84, b: 74 },
    },
  })
    .jpeg({ quality: 85, mozjpeg: true })
    .toFile(hallFlatPath);
}
project.assets["type-c-hall"] = {
  kind: "image",
  source: hallFlatSource,
  width: 1920,
  height: 1080,
  focus: [0.5, 0.45],
  widths: [640, 1280, 1920],
  formats: ["avif", "webp", "jpg"],
  priority: "lazy",
  provenance: {
    kind: "placeholder",
    tool: "scripts/build-type-c-panoramas.mjs",
    basedOn: ["layouts/type-c.json"],
    license: "Generated for this project; see assets/ATTRIBUTION.md",
    note: "Flat fallback for corridor; primary experience is type-c-pano-hall",
  },
};
const hallFlatScene = {
  id: "type-c-hall",
  type: "INTERIOR_ROOM",
  apartmentType: "type-c",
  roomId: "hall",
  asset: "type-c-hall",
  panorama: "type-c-pano-hall",
  links: [
    { to: "living", anchor: [0.2, 0.55] },
    { to: "entrance", anchor: [0.5, 0.45] },
    { to: "bedroom", anchor: [0.7, 0.5] },
    { to: "bedroom-2", anchor: [0.85, 0.5] },
  ],
};
const hallIdx = project.scenes.findIndex((scene) => scene.id === "type-c-hall");
if (hallIdx >= 0) project.scenes[hallIdx] = hallFlatScene;
else project.scenes.push(hallFlatScene);

writeFileSync(projectPath, `${JSON.stringify(project, null, 2)}\n`);
console.log(`Type C panoramas: ${rooms.length} rooms → ${outDir}`);
console.log("STATUS: placeholder equirectangular masters only — photoreal panoramas required externally.");
