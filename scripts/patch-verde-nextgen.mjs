/**
 * Promotes penthouse type-d → type-e, registers Type D studio, instance facades/views,
 * and marks exterior orbit as partial with production target metadata.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = process.cwd();
const projectPath = join(root, "public/projects/verde/project.json");
const inventoryPath = join(root, "public/projects/verde/inventory.json");
const project = JSON.parse(readFileSync(projectPath, "utf8"));
const inventory = JSON.parse(readFileSync(inventoryPath, "utf8"));

const provenance = (note, basedOn = []) => ({
  kind: "ai-generated",
  tool: "Cursor GenerateImage",
  basedOn,
  license: "Generated for this project; see assets/ATTRIBUTION.md",
  note,
});

const image = (source, focus, note, basedOn = []) => ({
  kind: "image",
  source,
  width: 1280,
  height: 720,
  widths: [640, 1280],
  formats: ["avif", "webp", "jpg"],
  priority: "lazy",
  focus: focus ?? [0.5, 0.5],
  provenance: provenance(note, basedOn),
});

const ensureLayout = (fromId, toId) => {
  const from = join(root, `public/projects/verde/layouts/${fromId}.json`);
  const to = join(root, `public/projects/verde/layouts/${toId}.json`);
  if (!existsSync(to) && existsSync(from)) {
    const layout = JSON.parse(readFileSync(from, "utf8"));
    layout.id = toId;
    if (toId === "type-e") {
      layout.name = { bg: "Тип E · пентхаус", en: "Type E · penthouse" };
      layout.provenance = "Demonstration penthouse layout (formerly labelled Type D). Not architect-approved.";
    }
    writeFileSync(to, `${JSON.stringify(layout, null, 2)}\n`);
  }
};

ensureLayout("type-d", "type-e");

// --- Orbit metadata ---
const exterior = project.scenes.find((scene) => scene.id === "exterior");
if (exterior) {
  exterior.orbit = {
    ...(exterior.orbit ?? {}),
    primaryFrame: 0,
    selectionRadius: 2,
    pixelsPerFrame: 26,
    selectionFrames: [0, 1, 11],
    targetFrameCount: 180,
    completeness: "partial",
    startAzimuthDeg: 225,
    autoOrbitRpm: 0,
    facadeHalfAngleDeg: 78,
  };
}

// --- Promote type-d apartment type to type-e ---
project.layouts = {
  ...project.layouts,
  "type-e": "layouts/type-e.json",
  "type-d": "layouts/type-d.json",
};

const alreadyHasTypeE = project.apartmentTypes.some((type) => type.id === "type-e");
project.apartmentTypes = project.apartmentTypes.map((type) => {
  // Promote legacy penthouse type-d → type-e once; never rewrite the studio type-d.
  if (!alreadyHasTypeE && type.id === "type-d" && (type.layout === "type-d" || type.name?.en?.toLowerCase().includes("penthouse"))) {
    return {
      ...type,
      id: "type-e",
      name: { bg: "Тип E · пентхаус", en: "Type E · penthouse" },
      layout: "type-e",
      bedrooms: 2,
      designCollection: "contemporary-luxury",
      disclosure: {
        bg: "Тип E е демонстрационен пентхаус с покривна тераса.",
        en: "Type E is a demonstration penthouse with a roof terrace.",
      },
    };
  }
  if (type.id === "type-e") {
    return {
      ...type,
      name: { bg: "Тип E · пентхаус", en: "Type E · penthouse" },
      layout: "type-e",
      bedrooms: 2,
      designCollection: type.designCollection ?? "contemporary-luxury",
    };
  }
  if (type.id === "type-a") return { ...type, bedrooms: 1, designCollection: type.designCollection ?? "japandi" };
  if (type.id === "type-b") return { ...type, bedrooms: 2, designCollection: type.designCollection ?? "scandinavian" };
  if (type.id === "type-c") return { ...type, bedrooms: 3, designCollection: type.designCollection ?? "premium-natural" };
  if (type.id === "type-d") return { ...type, bedrooms: 0, designCollection: type.designCollection ?? "modern-urban" };
  return type;
});

if (!alreadyHasTypeE) {
  for (const scene of project.scenes) {
    if (scene.apartmentType === "type-d") scene.apartmentType = "type-e";
  }
}

// --- Studio type-d ---
const studioAssets = {
  "type-d-plan": image("assets/source/generated/verde-type-d-studio-plan.jpg", [0.5, 0.45], "Type D compact studio plan"),
  "type-d-dollhouse": image("assets/source/generated/verde-type-d-studio-dollhouse.jpg", [0.5, 0.5], "Type D studio dollhouse", ["type-d-plan"]),
  "type-d-living": image("assets/source/generated/verde-type-d-studio-living.jpg", [0.55, 0.5], "Type D studio living/sleep", ["type-d-plan"]),
  "type-d-kitchen": image("assets/source/generated/verde-type-d-studio-kitchen.jpg", [0.4, 0.5], "Type D studio kitchenette", ["type-d-plan"]),
  "type-d-bathroom": image("assets/source/generated/verde-type-d-studio-bathroom.jpg", [0.5, 0.5], "Type D studio bath", ["type-d-plan"]),
  "type-d-entrance": image("assets/source/generated/verde-type-d-studio-entrance.jpg", [0.5, 0.5], "Type D studio entry", ["type-d-plan"]),
  "view-courtyard-l1": image("assets/source/generated/verde-view-courtyard-l1.jpg", [0.5, 0.45], "Ground courtyard window view"),
  "view-street-l2": image("assets/source/generated/verde-view-street-l2.jpg", [0.5, 0.4], "Mid-floor street/neighbor view"),
  "view-vitosha-l3": image("assets/source/generated/verde-view-vitosha-l3.jpg", [0.55, 0.4], "Upper floor mountain glimpse"),
  "view-penthouse": image("assets/source/generated/verde-view-penthouse.jpg", [0.5, 0.35], "Penthouse elevated panorama"),
};

// Keep penthouse media under type-e-* aliases pointing at existing type-d masters when present
for (const [key, asset] of Object.entries(project.assets)) {
  if (!key.startsWith("type-d-")) continue;
  if (key.includes("studio")) continue;
  const alias = key.replace(/^type-d-/, "type-e-");
  if (!project.assets[alias]) {
    project.assets[alias] = {
      ...asset,
      provenance: {
        ...asset.provenance,
        note: `${asset.provenance?.note ?? "Penthouse media"} (aliased as ${alias})`,
      },
    };
  }
}

project.assets = { ...project.assets, ...studioAssets };

// Remap penthouse scenes to type-e asset ids when aliases exist
for (const scene of project.scenes) {
  if (scene.apartmentType !== "type-e") continue;
  if (scene.asset && typeof scene.asset === "string" && scene.asset.startsWith("type-d-")) {
    const alias = scene.asset.replace(/^type-d-/, "type-e-");
    if (project.assets[alias]) scene.asset = alias;
  }
}

const hasStudioType = project.apartmentTypes.some((type) => type.id === "type-d");
if (!hasStudioType) {
  project.apartmentTypes.splice(3, 0, {
    id: "type-d",
    name: { bg: "Тип D · студио", en: "Type D · studio" },
    layout: "type-d",
    plan: "type-d-plan",
    dollhouse: "type-d-dollhouse",
    entryRoom: "living",
    bedrooms: 0,
    designCollection: "modern-urban",
    rooms: {
      living: "type-d-living",
      kitchen: "type-d-kitchen",
      entrance: "type-d-entrance",
      bathroom: "type-d-bathroom",
    },
    transitions: {
      planToDollhouse: { kind: "crossfade", durationMs: 480 },
      dollhouseToPlan: { kind: "crossfade", durationMs: 480 },
    },
    disclosure: {
      bg: "Тип D е компактно демонстрационно студио (~45 m²).",
      en: "Type D is a compact demonstration studio (~45 m²).",
    },
  });
}

const studioScenes = [
  {
    id: "type-d-plan",
    type: "APARTMENT_PLAN",
    apartmentType: "type-d",
    asset: "type-d-plan",
    region: [0.18, 0.05, 0.82, 0.92],
    layoutFrame: [0.22, 0.08, 0.78, 0.78],
    rooms: [{ roomId: "living" }, { roomId: "kitchen" }, { roomId: "entrance" }, { roomId: "bathroom" }],
  },
  {
    id: "type-d-dollhouse",
    type: "APARTMENT_DOLLHOUSE",
    apartmentType: "type-d",
    asset: "type-d-dollhouse",
    region: [0.12, 0.08, 0.88, 0.9],
    rooms: [
      { roomId: "living", anchor: [0.42, 0.55] },
      { roomId: "kitchen", anchor: [0.32, 0.38] },
      { roomId: "entrance", anchor: [0.62, 0.42] },
      { roomId: "bathroom", anchor: [0.72, 0.48] },
    ],
  },
  {
    id: "type-d-living",
    type: "INTERIOR_ROOM",
    apartmentType: "type-d",
    roomId: "living",
    asset: "type-d-living",
    links: [
      { to: "kitchen", anchor: [0.22, 0.55] },
      { to: "entrance", anchor: [0.78, 0.5] },
    ],
  },
  {
    id: "type-d-kitchen",
    type: "INTERIOR_ROOM",
    apartmentType: "type-d",
    roomId: "kitchen",
    asset: "type-d-kitchen",
    links: [{ to: "living", anchor: [0.7, 0.55] }],
  },
  {
    id: "type-d-entrance",
    type: "INTERIOR_ROOM",
    apartmentType: "type-d",
    roomId: "entrance",
    asset: "type-d-entrance",
    links: [
      { to: "living", anchor: [0.3, 0.55] },
      { to: "bathroom", anchor: [0.72, 0.48] },
    ],
  },
  {
    id: "type-d-bathroom",
    type: "INTERIOR_ROOM",
    apartmentType: "type-d",
    roomId: "bathroom",
    asset: "type-d-bathroom",
    links: [{ to: "entrance", anchor: [0.28, 0.55] }],
  },
];

// Remove old type-d scenes that belonged to penthouse (now type-e with type-e assets)
const penthouseSceneIds = new Set(
  project.scenes.filter((scene) => scene.apartmentType === "type-e").map((scene) => scene.id),
);
// Old scene ids still named type-d-* for penthouse — rename apartment type already done; keep them if they use type-e assets
project.scenes = project.scenes.filter((scene) => {
  if (!scene.id?.startsWith("type-d-")) return true;
  // Drop if we're about to replace with studio scenes and it was remapped oddly
  return scene.apartmentType === "type-e";
});

// If penthouse still uses type-d-* scene ids, leave them; add studio scenes with distinct ids
const studioIds = new Set(studioScenes.map((scene) => scene.id));
const conflict = project.scenes.some((scene) => studioIds.has(scene.id) && scene.apartmentType === "type-e");
if (conflict) {
  // Rename penthouse scene ids to type-e-*
  for (const scene of project.scenes) {
    if (scene.apartmentType === "type-e" && scene.id.startsWith("type-d-")) {
      const nextId = scene.id.replace(/^type-d-/, "type-e-");
      scene.id = nextId;
      if (scene.asset?.startsWith("type-d-")) {
        const alias = scene.asset.replace(/^type-d-/, "type-e-");
        if (project.assets[alias]) scene.asset = alias;
      }
    }
  }
  const typeE = project.apartmentTypes.find((type) => type.id === "type-e");
  if (typeE) {
    typeE.plan = typeE.plan.replace(/^type-d-/, "type-e-");
    if (typeE.dollhouse) typeE.dollhouse = typeE.dollhouse.replace(/^type-d-/, "type-e-");
    for (const [roomId, sceneId] of Object.entries(typeE.rooms)) {
      typeE.rooms[roomId] = sceneId.replace(/^type-d-/, "type-e-");
    }
  }
}

project.scenes = [...project.scenes.filter((scene) => !studioIds.has(scene.id)), ...studioScenes];

// --- Inventory instances ---
inventory.updatedAt = "2026-11-30";
inventory.units = [
  {
    id: "A101",
    floorId: "F01",
    floor: 1,
    apartmentType: "type-d",
    status: "sold",
    areaSqm: 46,
    interiorAreaSqm: 44,
    terraceAreaSqm: 0,
    rooms: 1,
    price: 148000,
    orientation: { bg: "двор · юг", en: "courtyard · south" },
    facade: "SW",
    viewDirection: "S",
    viewVariant: "courtyard",
    windowViewAsset: "view-courtyard-l1",
    designCollection: "modern-urban",
    demo: true,
  },
  {
    id: "A102",
    floorId: "F01",
    floor: 1,
    apartmentType: "type-a",
    status: "available",
    areaSqm: 79,
    interiorAreaSqm: 72,
    terraceAreaSqm: 7,
    rooms: 2,
    price: 209000,
    orientation: { bg: "юг · изток", en: "south · east" },
    facade: "SE",
    viewDirection: "SE",
    mirrored: true,
    windowViewAsset: "view-courtyard-l1",
    demo: true,
  },
  {
    id: "A201",
    floorId: "F02",
    floor: 2,
    apartmentType: "type-b",
    status: "available",
    areaSqm: 112,
    interiorAreaSqm: 102,
    terraceAreaSqm: 10,
    rooms: 3,
    price: 298000,
    orientation: { bg: "запад · юг", en: "west · south" },
    facade: "SW",
    viewDirection: "SW",
    windowViewAsset: "view-street-l2",
    demo: true,
  },
  {
    id: "A202",
    floorId: "F02",
    floor: 2,
    apartmentType: "type-b",
    status: "reserved",
    areaSqm: 112,
    interiorAreaSqm: 102,
    terraceAreaSqm: 10,
    rooms: 3,
    price: 289000,
    orientation: { bg: "юг · изток", en: "south · east" },
    facade: "SE",
    viewDirection: "SE",
    mirrored: true,
    windowViewAsset: "view-street-l2",
    demo: true,
  },
  {
    id: "A301",
    floorId: "F03",
    floor: 3,
    apartmentType: "type-c",
    status: "available",
    areaSqm: 146,
    interiorAreaSqm: 132,
    terraceAreaSqm: 14,
    rooms: 4,
    price: 412000,
    orientation: { bg: "запад · юг", en: "west · south" },
    facade: "SW",
    viewDirection: "SW",
    viewVariant: "vitosha",
    windowViewAsset: "view-vitosha-l3",
    demo: true,
  },
  {
    id: "A302",
    floorId: "F03",
    floor: 3,
    apartmentType: "type-a",
    status: "available",
    areaSqm: 79,
    interiorAreaSqm: 72,
    terraceAreaSqm: 7,
    rooms: 2,
    price: 223000,
    orientation: { bg: "юг · изток", en: "south · east" },
    facade: "SE",
    viewDirection: "SE",
    mirrored: true,
    windowViewAsset: "view-vitosha-l3",
    demo: true,
  },
  {
    id: "A401",
    floorId: "F04",
    floor: 4,
    apartmentType: "type-c",
    status: "reserved",
    areaSqm: 146,
    interiorAreaSqm: 132,
    terraceAreaSqm: 14,
    rooms: 4,
    price: 428000,
    orientation: { bg: "запад · юг", en: "west · south" },
    facade: "SW",
    viewDirection: "W",
    windowViewAsset: "view-vitosha-l3",
    demo: true,
  },
  {
    id: "A402",
    floorId: "F04",
    floor: 4,
    apartmentType: "type-b",
    status: "available",
    areaSqm: 112,
    interiorAreaSqm: 102,
    terraceAreaSqm: 10,
    rooms: 3,
    price: 318000,
    orientation: { bg: "юг · изток", en: "south · east" },
    facade: "SE",
    viewDirection: "E",
    mirrored: true,
    windowViewAsset: "view-street-l2",
    demo: true,
  },
  {
    id: "A501",
    floorId: "F05",
    floor: 5,
    apartmentType: "type-e",
    status: "available",
    areaSqm: 198,
    interiorAreaSqm: 168,
    terraceAreaSqm: 30,
    rooms: 4,
    price: 625000,
    orientation: { bg: "панорама · запад-юг-изток", en: "panorama · west-south-east" },
    facade: "SW",
    viewDirection: "S",
    viewVariant: "penthouse",
    windowViewAsset: "view-penthouse",
    designCollection: "contemporary-luxury",
    demo: true,
  },
  {
    id: "A502",
    floorId: "F05",
    floor: 5,
    apartmentType: "type-e",
    status: "sold",
    areaSqm: 198,
    interiorAreaSqm: 168,
    terraceAreaSqm: 30,
    rooms: 4,
    price: 640000,
    orientation: { bg: "панорама · юг-изток", en: "panorama · south-east" },
    facade: "SE",
    viewDirection: "SE",
    viewVariant: "penthouse",
    windowViewAsset: "view-penthouse",
    designCollection: "contemporary-luxury",
    demo: true,
  },
];

writeFileSync(projectPath, `${JSON.stringify(project, null, 2)}\n`);
writeFileSync(inventoryPath, `${JSON.stringify(inventory, null, 2)}\n`);

// Studio layout
const studioLayout = {
  id: "type-d",
  name: { bg: "Тип D · студио", en: "Type D · studio" },
  provenance: "Demonstration compact studio (~45 m²) for VERDE. Not architect-approved.",
  units: "m",
  orientation: { north: "up" },
  outline: { width: 7.2, depth: 6.4 },
  wallThickness: { exterior: 0.22, interior: 0.1 },
  ceilingHeight: 2.7,
  rooms: [
    { id: "living", kind: "living", label: { bg: "Дневна / спалня", en: "Living / sleep" }, rect: [0.25, 2.4, 4.7, 3.75] },
    { id: "kitchen", kind: "kitchen", label: { bg: "Кухненски бокс", en: "Kitchenette" }, rect: [0.25, 0.25, 3.4, 2.0] },
    { id: "entrance", kind: "entrance", label: { bg: "Антре", en: "Entrance" }, rect: [3.8, 0.25, 1.5, 2.0] },
    { id: "bathroom", kind: "bathroom", label: { bg: "Баня", en: "Bathroom" }, rect: [5.45, 0.25, 1.5, 2.4] },
  ],
  openRooms: [["living", "kitchen"]],
  openings: [
    { id: "entry", kind: "entry-door", wall: "north", at: [4.4, 0.11], width: 0.9, rooms: ["entrance"] },
    { id: "bath-door", kind: "door", wall: "core", at: [5.35, 1.2], width: 0.75, rooms: ["entrance", "bathroom"] },
    { id: "w-south", kind: "window", wall: "south", at: [2.2, 6.29], width: 2.4, sill: 0.1, rooms: ["living"] },
    { id: "w-west", kind: "window", wall: "west", at: [0.11, 1.2], width: 1.2, sill: 0.9, rooms: ["kitchen"] },
  ],
  walls: [
    { id: "north", from: [0, 0.11], to: [7.2, 0.11], kind: "exterior" },
    { id: "south", from: [0, 6.29], to: [7.2, 6.29], kind: "exterior" },
    { id: "west", from: [0.11, 0], to: [0.11, 6.4], kind: "exterior" },
    { id: "east", from: [7.09, 0], to: [7.09, 6.4], kind: "exterior" },
    { id: "core", from: [5.35, 0.25], to: [5.35, 2.75], kind: "interior" },
  ],
  furniture: [
    { id: "sofa-bed", room: "living", label: "Compact sofa-bed facing the south window", rect: [1.2, 4.2, 2.2, 0.9] },
    { id: "desk", room: "living", label: "Wall desk and stool", rect: [4.2, 2.6, 0.5, 1.2] },
    { id: "kitchen-run", room: "kitchen", label: "Linear kitchenette with induction hob", rect: [0.35, 0.35, 2.8, 0.55] },
    { id: "table", room: "kitchen", label: "Two-seat dining ledge", rect: [1.0, 1.3, 1.4, 0.6] },
    { id: "shower", room: "bathroom", label: "Walk-in shower", rect: [5.55, 0.35, 1.2, 1.0] },
    { id: "vanity", room: "bathroom", label: "Compact vanity", rect: [5.55, 1.8, 0.9, 0.45] },
  ],
};
writeFileSync(join(root, "public/projects/verde/layouts/type-d.json"), `${JSON.stringify(studioLayout, null, 2)}\n`);

console.log("Patched VERDE next-gen types (A–E), inventory facades/views, partial orbit metadata.");
