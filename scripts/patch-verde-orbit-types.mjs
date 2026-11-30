/**
 * Patches public/projects/verde/project.json for exterior orbit sequences + types B/C/D.
 * Idempotent: rewrites assets / apartmentTypes / related scenes / exterior variants.
 */
import { readFileSync, writeFileSync } from "node:fs";

const path = "public/projects/verde/project.json";
const project = JSON.parse(readFileSync(path, "utf8"));

const provenance = (note, basedOn = []) => ({
  kind: "ai-generated",
  tool: "Cursor GenerateImage / GenerateVideo",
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

const sequence = (source, frames, note, basedOn = [], priority = "lazy") => ({
  kind: "sequence",
  source,
  frames,
  width: 1280,
  height: 720,
  widths: [640, 1280],
  formats: ["webp", "jpg"],
  priority,
  focus: [0.52, 0.5],
  provenance: provenance(note, basedOn),
});

const facadeGrid = project.scenes.find((s) => s.type === "EXTERIOR").variants[0].hotspots.grid;

project.assets = {
  ...project.assets,
  "exterior-day": sequence(
    "assets/source/generated/exterior-day-orbit-frames",
    12,
    "12-angle day orbit assembled from consistent AI key stills",
    ["verde-exterior-day.jpg"],
    "hero",
  ),
  "exterior-evening": sequence(
    "assets/source/generated/exterior-evening-orbit-frames",
    12,
    "12-frame evening orbit extracted from evening orbit video",
    ["verde-exterior-evening.jpg"],
    "next",
  ),
  "type-b-plan": image("assets/source/generated/verde-type-b-plan.jpg", [0.5, 0.45], "Type B plan"),
  "type-b-dollhouse": image("assets/source/generated/verde-type-b-dollhouse.jpg", [0.5, 0.5], "Type B dollhouse", ["type-b-plan"]),
  "type-b-living": image("assets/source/generated/verde-type-b-living.jpg", [0.55, 0.5], "Type B living", ["type-b-plan"]),
  "type-b-bedroom": image("assets/source/generated/verde-type-b-bedroom.jpg", [0.45, 0.5], "Type B bedroom", ["type-b-plan"]),
  "type-b-terrace": image("assets/source/generated/verde-type-b-terrace.jpg", [0.45, 0.5], "Type B terrace", ["type-b-living"]),
  "type-b-kitchen": image("assets/source/generated/verde-type-b-living.jpg", [0.35, 0.4], "Type B kitchen view pending dedicated still — using living until replaced", ["type-b-plan"]),
  "type-b-bathroom": image("assets/source/generated/verde-type-a-bathroom.jpg", [0.5, 0.5], "Placeholder bathroom still pending Type B-specific render", ["type-a-bathroom"]),
  "type-b-entrance": image("assets/source/generated/verde-type-a-entrance.jpg", [0.5, 0.5], "Placeholder entrance still pending Type B-specific render", ["type-a-entrance"]),
  "type-b-bedroom-2": image("assets/source/generated/verde-type-b-bedroom.jpg", [0.55, 0.5], "Type B second bedroom uses bedroom still until dedicated asset", ["type-b-bedroom"]),
  "type-c-plan": image("assets/source/generated/verde-type-c-plan.jpg", [0.5, 0.45], "Type C plan"),
  "type-c-dollhouse": image("assets/source/generated/verde-type-c-dollhouse.jpg", [0.5, 0.5], "Type C dollhouse", ["type-c-plan"]),
  "type-c-living": image("assets/source/generated/verde-type-c-living.jpg", [0.55, 0.5], "Type C living", ["type-c-plan"]),
  "type-c-bedroom": image("assets/source/generated/verde-type-c-bedroom.jpg", [0.45, 0.5], "Type C bedroom", ["type-c-plan"]),
  "type-c-kitchen": image("assets/source/generated/verde-type-c-living.jpg", [0.3, 0.45], "Type C kitchen pending dedicated still", ["type-c-plan"]),
  "type-c-bathroom": image("assets/source/generated/verde-type-a-bathroom.jpg", [0.5, 0.5], "Placeholder bathroom", ["type-a-bathroom"]),
  "type-c-entrance": image("assets/source/generated/verde-type-a-entrance.jpg", [0.5, 0.5], "Placeholder entrance", ["type-a-entrance"]),
  "type-c-study": image("assets/source/generated/verde-type-c-bedroom.jpg", [0.6, 0.45], "Study pending dedicated still", ["type-c-plan"]),
  "type-c-bedroom-2": image("assets/source/generated/verde-type-c-bedroom.jpg", [0.5, 0.5], "Bedroom 2 pending dedicated still", ["type-c-bedroom"]),
  "type-c-bedroom-3": image("assets/source/generated/verde-type-c-bedroom.jpg", [0.4, 0.55], "Bedroom 3 pending dedicated still", ["type-c-bedroom"]),
  "type-c-terrace": image("assets/source/generated/verde-type-b-terrace.jpg", [0.45, 0.5], "Type C terrace pending dedicated still", ["type-c-living"]),
  "type-d-plan": image("assets/source/generated/verde-type-d-plan.jpg", [0.5, 0.48], "Type D penthouse plan"),
  "type-d-dollhouse": image("assets/source/generated/verde-type-d-dollhouse.jpg", [0.5, 0.5], "Type D dollhouse", ["type-d-plan"]),
  "type-d-living": image("assets/source/generated/verde-type-d-living.jpg", [0.55, 0.5], "Type D living", ["type-d-plan"]),
  "type-d-bedroom": image("assets/source/generated/verde-type-d-bedroom.jpg", [0.45, 0.5], "Type D master bedroom", ["type-d-plan"]),
  "type-d-kitchen": image("assets/source/generated/verde-type-d-living.jpg", [0.3, 0.4], "Type D kitchen pending dedicated still", ["type-d-plan"]),
  "type-d-dining": image("assets/source/generated/verde-type-d-living.jpg", [0.65, 0.45], "Type D dining pending dedicated still", ["type-d-plan"]),
  "type-d-bathroom": image("assets/source/generated/verde-type-a-bathroom.jpg", [0.5, 0.5], "Placeholder bathroom", ["type-a-bathroom"]),
  "type-d-bathroom-2": image("assets/source/generated/verde-type-a-bathroom.jpg", [0.55, 0.5], "Placeholder en-suite", ["type-a-bathroom"]),
  "type-d-entrance": image("assets/source/generated/verde-type-a-entrance.jpg", [0.5, 0.5], "Placeholder entrance", ["type-a-entrance"]),
  "type-d-bedroom-2": image("assets/source/generated/verde-type-d-bedroom.jpg", [0.55, 0.5], "Guest bedroom pending dedicated still", ["type-d-bedroom"]),
  "type-d-terrace": image("assets/source/generated/verde-type-d-living.jpg", [0.5, 0.35], "Roof terrace view from living until dedicated still", ["type-d-living"]),
};

project.layouts = {
  "type-a": "layouts/type-a.json",
  "type-b": "layouts/type-b.json",
  "type-c": "layouts/type-c.json",
  "type-d": "layouts/type-d.json",
};

const crossfade = { kind: "crossfade", durationMs: 480 };

function roomScene(id, type, roomId, asset, links = []) {
  return { id, type: "INTERIOR_ROOM", apartmentType: type, roomId, asset, links };
}

function apartmentScenes(type) {
  const planRooms = {
    "type-a": project.scenes.find((s) => s.id === "type-a-plan").rooms,
    "type-b": [
      { roomId: "living" },
      { roomId: "kitchen" },
      { roomId: "bedroom" },
      { roomId: "bedroom-2", polygon: [[0.72, 0.48], [0.92, 0.48], [0.92, 0.88], [0.72, 0.88]] },
      { roomId: "entrance", polygon: [[0.42, 0.05], [0.55, 0.05], [0.55, 0.35], [0.42, 0.35]] },
      { roomId: "bathroom", polygon: [[0.55, 0.05], [0.7, 0.05], [0.7, 0.35], [0.55, 0.35]] },
      { roomId: "balcony", polygon: [[0.08, 0.78], [0.7, 0.78], [0.7, 0.96], [0.08, 0.96]] },
    ],
    "type-c": [
      { roomId: "living" },
      { roomId: "kitchen" },
      { roomId: "bedroom" },
      { roomId: "bedroom-2" },
      { roomId: "bedroom-3" },
      { roomId: "study", polygon: [[0.78, 0.05], [0.94, 0.05], [0.94, 0.28], [0.78, 0.28]] },
      { roomId: "entrance", polygon: [[0.48, 0.05], [0.6, 0.05], [0.6, 0.28], [0.48, 0.28]] },
      { roomId: "bathroom", polygon: [[0.62, 0.05], [0.76, 0.05], [0.76, 0.28], [0.62, 0.28]] },
      { roomId: "balcony", polygon: [[0.05, 0.78], [0.72, 0.78], [0.72, 0.96], [0.05, 0.96]] },
    ],
    "type-d": [
      { roomId: "living" },
      { roomId: "kitchen" },
      { roomId: "dining", polygon: [[0.38, 0.05], [0.55, 0.05], [0.55, 0.35], [0.38, 0.35]] },
      { roomId: "bedroom" },
      { roomId: "bedroom-2" },
      { roomId: "entrance", polygon: [[0.55, 0.05], [0.68, 0.05], [0.68, 0.35], [0.55, 0.35]] },
      { roomId: "bathroom", polygon: [[0.7, 0.05], [0.82, 0.05], [0.82, 0.28], [0.7, 0.28]] },
      { roomId: "bathroom-2", polygon: [[0.84, 0.05], [0.96, 0.05], [0.96, 0.28], [0.84, 0.28]] },
      { roomId: "balcony", polygon: [[0.04, 0.72], [0.96, 0.72], [0.96, 0.96], [0.04, 0.96]] },
    ],
  };
  const dollhouseRooms = {
    "type-a": project.scenes.find((s) => s.id === "type-a-dollhouse").rooms,
    "type-b": [
      { roomId: "living", anchor: [0.38, 0.55] },
      { roomId: "kitchen", anchor: [0.28, 0.28] },
      { roomId: "entrance", anchor: [0.5, 0.28] },
      { roomId: "bathroom", anchor: [0.6, 0.28] },
      { roomId: "bedroom", anchor: [0.78, 0.3] },
      { roomId: "bedroom-2", anchor: [0.78, 0.62] },
      { roomId: "balcony", anchor: [0.35, 0.78] },
    ],
    "type-c": [
      { roomId: "living", anchor: [0.32, 0.55] },
      { roomId: "kitchen", anchor: [0.28, 0.25] },
      { roomId: "entrance", anchor: [0.52, 0.22] },
      { roomId: "bathroom", anchor: [0.64, 0.22] },
      { roomId: "study", anchor: [0.82, 0.22] },
      { roomId: "bedroom", anchor: [0.55, 0.45] },
      { roomId: "bedroom-2", anchor: [0.8, 0.45] },
      { roomId: "bedroom-3", anchor: [0.7, 0.72] },
      { roomId: "balcony", anchor: [0.3, 0.82] },
    ],
    "type-d": [
      { roomId: "living", anchor: [0.32, 0.55] },
      { roomId: "kitchen", anchor: [0.22, 0.25] },
      { roomId: "dining", anchor: [0.4, 0.25] },
      { roomId: "entrance", anchor: [0.58, 0.25] },
      { roomId: "bathroom", anchor: [0.72, 0.2] },
      { roomId: "bathroom-2", anchor: [0.88, 0.2] },
      { roomId: "bedroom", anchor: [0.78, 0.48] },
      { roomId: "bedroom-2", anchor: [0.62, 0.78] },
      { roomId: "balcony", anchor: [0.45, 0.86] },
    ],
  };

  const interiors = {
    "type-a": null,
    "type-b": [
      roomScene("type-b-living", "type-b", "living", "type-b-living", [{ to: "balcony", anchor: [0.5, 0.48] }]),
      roomScene("type-b-kitchen", "type-b", "kitchen", "type-b-kitchen", [{ to: "living", anchor: [0.7, 0.7] }]),
      roomScene("type-b-entrance", "type-b", "entrance", "type-b-entrance", [
        { to: "bathroom", anchor: [0.2, 0.5] },
        { to: "bedroom", anchor: [0.85, 0.5] },
      ]),
      roomScene("type-b-bathroom", "type-b", "bathroom", "type-b-bathroom", []),
      roomScene("type-b-bedroom", "type-b", "bedroom", "type-b-bedroom", [{ to: "living", anchor: [0.08, 0.5] }]),
      roomScene("type-b-bedroom-2", "type-b", "bedroom-2", "type-b-bedroom-2", [{ to: "living", anchor: [0.08, 0.5] }]),
      roomScene("type-b-terrace", "type-b", "balcony", "type-b-terrace", [{ to: "living", anchor: [0.85, 0.55] }]),
    ],
    "type-c": [
      roomScene("type-c-living", "type-c", "living", "type-c-living", [{ to: "balcony", anchor: [0.5, 0.48] }]),
      roomScene("type-c-kitchen", "type-c", "kitchen", "type-c-kitchen", [{ to: "living", anchor: [0.7, 0.7] }]),
      roomScene("type-c-entrance", "type-c", "entrance", "type-c-entrance", []),
      roomScene("type-c-bathroom", "type-c", "bathroom", "type-c-bathroom", []),
      roomScene("type-c-study", "type-c", "study", "type-c-study", []),
      roomScene("type-c-bedroom", "type-c", "bedroom", "type-c-bedroom", []),
      roomScene("type-c-bedroom-2", "type-c", "bedroom-2", "type-c-bedroom-2", []),
      roomScene("type-c-bedroom-3", "type-c", "bedroom-3", "type-c-bedroom-3", []),
      roomScene("type-c-terrace", "type-c", "balcony", "type-c-terrace", [{ to: "living", anchor: [0.85, 0.55] }]),
    ],
    "type-d": [
      roomScene("type-d-living", "type-d", "living", "type-d-living", [{ to: "balcony", anchor: [0.5, 0.45] }]),
      roomScene("type-d-kitchen", "type-d", "kitchen", "type-d-kitchen", []),
      roomScene("type-d-dining", "type-d", "dining", "type-d-dining", []),
      roomScene("type-d-entrance", "type-d", "entrance", "type-d-entrance", []),
      roomScene("type-d-bathroom", "type-d", "bathroom", "type-d-bathroom", []),
      roomScene("type-d-bathroom-2", "type-d", "bathroom-2", "type-d-bathroom-2", []),
      roomScene("type-d-bedroom", "type-d", "bedroom", "type-d-bedroom", [{ to: "balcony", anchor: [0.7, 0.5] }]),
      roomScene("type-d-bedroom-2", "type-d", "bedroom-2", "type-d-bedroom-2", []),
      roomScene("type-d-terrace", "type-d", "balcony", "type-d-terrace", [{ to: "living", anchor: [0.2, 0.55] }]),
    ],
  };

  if (type === "type-a") return [];
  return [
    {
      id: `${type}-plan`,
      type: "APARTMENT_PLAN",
      apartmentType: type,
      asset: `${type}-plan`,
      region: [0.16, 0.02, 0.85, 0.95],
      layoutFrame: [0.16, 0.04, 0.84, 0.78],
      rooms: planRooms[type],
    },
    {
      id: `${type}-dollhouse`,
      type: "APARTMENT_DOLLHOUSE",
      apartmentType: type,
      asset: `${type}-dollhouse`,
      region: [0.16, 0.02, 0.85, 0.95],
      rooms: dollhouseRooms[type],
    },
    ...interiors[type],
  ];
}

project.apartmentTypes = [
  project.apartmentTypes.find((t) => t.id === "type-a"),
  {
    id: "type-b",
    name: { bg: "Тип B · тристаен с тераса", en: "Type B · two bedroom with terrace" },
    layout: "type-b",
    plan: "type-b-plan",
    dollhouse: "type-b-dollhouse",
    entryRoom: "living",
    rooms: {
      living: "type-b-living",
      kitchen: "type-b-kitchen",
      entrance: "type-b-entrance",
      bathroom: "type-b-bathroom",
      bedroom: "type-b-bedroom",
      "bedroom-2": "type-b-bedroom-2",
      balcony: "type-b-terrace",
    },
    transitions: { planToDollhouse: crossfade, dollhouseToPlan: crossfade },
    disclosure: {
      bg: "Тип B е демонстрационно разпределение с две спални.",
      en: "Type B is a demonstration two-bedroom layout.",
    },
  },
  {
    id: "type-c",
    name: { bg: "Тип C · четиристаен семеен", en: "Type C · three bedroom family" },
    layout: "type-c",
    plan: "type-c-plan",
    dollhouse: "type-c-dollhouse",
    entryRoom: "living",
    rooms: {
      living: "type-c-living",
      kitchen: "type-c-kitchen",
      entrance: "type-c-entrance",
      bathroom: "type-c-bathroom",
      study: "type-c-study",
      bedroom: "type-c-bedroom",
      "bedroom-2": "type-c-bedroom-2",
      "bedroom-3": "type-c-bedroom-3",
      balcony: "type-c-terrace",
    },
    transitions: { planToDollhouse: crossfade, dollhouseToPlan: crossfade },
    disclosure: {
      bg: "Тип C е демонстрационно семейно разпределение.",
      en: "Type C is a demonstration family layout.",
    },
  },
  {
    id: "type-d",
    name: { bg: "Тип D · пентхаус", en: "Type D · penthouse" },
    layout: "type-d",
    plan: "type-d-plan",
    dollhouse: "type-d-dollhouse",
    entryRoom: "living",
    rooms: {
      living: "type-d-living",
      kitchen: "type-d-kitchen",
      dining: "type-d-dining",
      entrance: "type-d-entrance",
      bathroom: "type-d-bathroom",
      "bathroom-2": "type-d-bathroom-2",
      bedroom: "type-d-bedroom",
      "bedroom-2": "type-d-bedroom-2",
      balcony: "type-d-terrace",
    },
    transitions: { planToDollhouse: crossfade, dollhouseToPlan: crossfade },
    disclosure: {
      bg: "Тип D е демонстрационен пентхаус с покривна тераса.",
      en: "Type D is a demonstration penthouse with a roof terrace.",
    },
  },
];

const keep = project.scenes.filter((s) => s.type === "EXTERIOR" || s.apartmentType === "type-a");
const exterior = keep.find((s) => s.type === "EXTERIOR");
exterior.orbit = { primaryFrame: 0, selectionRadius: 2, pixelsPerFrame: 26, selectionFrames: [0, 1, 11] };
for (const variant of exterior.variants) {
  variant.hotspots = { grid: facadeGrid };
  variant.frameHotspots = {
    "0": { grid: facadeGrid },
    "1": { grid: facadeGrid },
    "11": { grid: facadeGrid },
  };
}

project.scenes = [...keep, ...apartmentScenes("type-b"), ...apartmentScenes("type-c"), ...apartmentScenes("type-d")];

writeFileSync(path, JSON.stringify(project, null, 2) + "\n");
console.log(`Patched ${path}: ${project.apartmentTypes.length} types, ${Object.keys(project.assets).length} assets, ${project.scenes.length} scenes`);
