/**
 * Second lightweight project validating multi-project config (different floors/types/branding).
 * Reuses Type A media masters via copied sources; exterior is a single still (no orbit claim).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = process.cwd();
const out = join(root, "public/projects/harbor");
mkdirSync(join(out, "layouts"), { recursive: true });
mkdirSync(join(root, "assets/source/generated"), { recursive: true });

const copyIf = (from, to) => {
  mkdirSync(dirname(to), { recursive: true });
  if (existsSync(from)) copyFileSync(from, to);
};

const exteriorSrc = join(root, "assets/source/generated/exterior-day-orbit-frames/00.jpg");
const exteriorAlt = join(root, "assets/source/generated/verde-exterior-day.jpg");
const exteriorDest = join(root, "assets/source/generated/harbor-exterior.jpg");
if (existsSync(exteriorSrc)) copyIf(exteriorSrc, exteriorDest);
else if (existsSync(exteriorAlt)) copyIf(exteriorAlt, exteriorDest);

copyIf(join(root, "public/projects/verde/layouts/type-a.json"), join(out, "layouts/loft-a.json"));
const loft = JSON.parse(readFileSync(join(out, "layouts/loft-a.json"), "utf8"));
loft.id = "loft-a";
loft.name = { en: "Harbor loft A", bg: "Harbor loft A" };
writeFileSync(join(out, "layouts/loft-a.json"), `${JSON.stringify(loft, null, 2)}\n`);

copyIf(join(root, "public/projects/verde/layouts/type-d.json"), join(out, "layouts/cabin.json"));
const cabin = JSON.parse(readFileSync(join(out, "layouts/cabin.json"), "utf8"));
cabin.id = "cabin";
cabin.name = { en: "Harbor cabin studio", bg: "Harbor cabin studio" };
writeFileSync(join(out, "layouts/cabin.json"), `${JSON.stringify(cabin, null, 2)}\n`);

const masters = [
  ["verde-type-a-plan.jpg", "harbor-loft-plan.jpg"],
  ["verde-type-a-dollhouse.jpg", "harbor-loft-dollhouse.jpg"],
  ["verde-type-a-living.jpg", "harbor-loft-living.jpg"],
  ["verde-type-a-kitchen.jpg", "harbor-loft-kitchen.jpg"],
  ["verde-type-a-bedroom.jpg", "harbor-loft-bedroom.jpg"],
  ["verde-type-a-bathroom.jpg", "harbor-loft-bathroom.jpg"],
  ["verde-type-a-entrance.jpg", "harbor-loft-entrance.jpg"],
  ["verde-type-a-terrace.jpg", "harbor-loft-terrace.jpg"],
  ["verde-type-d-studio-plan.jpg", "harbor-cabin-plan.jpg"],
  ["verde-type-d-studio-dollhouse.jpg", "harbor-cabin-dollhouse.jpg"],
  ["verde-type-d-studio-living.jpg", "harbor-cabin-living.jpg"],
  ["verde-type-d-studio-kitchen.jpg", "harbor-cabin-kitchen.jpg"],
  ["verde-type-d-studio-bathroom.jpg", "harbor-cabin-bathroom.jpg"],
  ["verde-type-d-studio-entrance.jpg", "harbor-cabin-entrance.jpg"],
];
for (const [from, to] of masters) {
  copyIf(join(root, "assets/source/generated", from), join(root, "assets/source/generated", to));
}

const image = (source, note) => ({
  kind: "image",
  source,
  width: 1280,
  height: 720,
  widths: [640, 1280],
  formats: ["avif", "webp", "jpg"],
  priority: source.includes("harbor-exterior") ? "hero" : "lazy",
  focus: [0.5, 0.5],
  provenance: {
    kind: "ai-generated",
    tool: "reused VERDE demonstration masters",
    basedOn: [source],
    license: "Generated for this project; see assets/ATTRIBUTION.md",
    note,
  },
});

const project = {
  schemaVersion: 1,
  id: "harbor",
  demo: true,
  branding: {
    name: "Harbor Quay",
    tagline: { en: "Three storeys on the quay", bg: "Три етажа на кея" },
    wordmark: "HARBOR",
    hero: {
      eyebrow: { en: "Demonstration project", bg: "Демонстрационен проект" },
      title: { en: "A smaller building. Same platform.", bg: "По-малка сграда. Същата платформа." },
      body: {
        en: "Harbor Quay validates multi-project configuration: three floors, two layouts, independent branding — no source changes.",
        bg: "Harbor Quay валидира multi-project конфигурация: три етажа, два layout-а, независим брандинг — без промени в кода.",
      },
    },
    theme: {
      ink: "#15202b",
      ivory: "#f3efe6",
      accent: "#2f6f6a",
      available: "#3d8b6e",
      reserved: "#c4a35a",
      sold: "#8a6f64",
    },
  },
  locales: { default: "en", available: ["en", "bg"] },
  contact: { phone: "+359 000 000", email: "demo@harbor.example", office: { en: "Demo quay office", bg: "Демо офис" } },
  disclosure: {
    en: "Harbor Quay is a lightweight configuration test, not a real development.",
    bg: "Harbor Quay е лек конфигурационен тест, не реален проект.",
  },
  inventory: "inventory.json",
  layouts: { "loft-a": "layouts/loft-a.json", cabin: "layouts/cabin.json" },
  assets: {
    "harbor-exterior": image("assets/source/generated/harbor-exterior.jpg", "Single-angle exterior still — no orbit claimed"),
    "harbor-loft-plan": image("assets/source/generated/harbor-loft-plan.jpg", "Loft plan"),
    "harbor-loft-dollhouse": image("assets/source/generated/harbor-loft-dollhouse.jpg", "Loft dollhouse"),
    "harbor-loft-living": image("assets/source/generated/harbor-loft-living.jpg", "Loft living"),
    "harbor-loft-kitchen": image("assets/source/generated/harbor-loft-kitchen.jpg", "Loft kitchen"),
    "harbor-loft-bedroom": image("assets/source/generated/harbor-loft-bedroom.jpg", "Loft bedroom"),
    "harbor-loft-bathroom": image("assets/source/generated/harbor-loft-bathroom.jpg", "Loft bathroom"),
    "harbor-loft-entrance": image("assets/source/generated/harbor-loft-entrance.jpg", "Loft entrance"),
    "harbor-loft-terrace": image("assets/source/generated/harbor-loft-terrace.jpg", "Loft terrace"),
    "harbor-cabin-plan": image("assets/source/generated/harbor-cabin-plan.jpg", "Cabin plan"),
    "harbor-cabin-dollhouse": image("assets/source/generated/harbor-cabin-dollhouse.jpg", "Cabin dollhouse"),
    "harbor-cabin-living": image("assets/source/generated/harbor-cabin-living.jpg", "Cabin living"),
    "harbor-cabin-kitchen": image("assets/source/generated/harbor-cabin-kitchen.jpg", "Cabin kitchen"),
    "harbor-cabin-bathroom": image("assets/source/generated/harbor-cabin-bathroom.jpg", "Cabin bathroom"),
    "harbor-cabin-entrance": image("assets/source/generated/harbor-cabin-entrance.jpg", "Cabin entrance"),
  },
  apartmentTypes: [
    {
      id: "loft-a",
      name: { en: "Quay loft", bg: "Кей loft" },
      layout: "loft-a",
      plan: "harbor-loft-plan",
      dollhouse: "harbor-loft-dollhouse",
      entryRoom: "living",
      bedrooms: 1,
      designCollection: "scandinavian",
      rooms: {
        living: "harbor-loft-living",
        kitchen: "harbor-loft-kitchen",
        entrance: "harbor-loft-entrance",
        bedroom: "harbor-loft-bedroom",
        bathroom: "harbor-loft-bathroom",
        balcony: "harbor-loft-terrace",
      },
      disclosure: { en: "Demonstration loft.", bg: "Демонстрационен loft." },
    },
    {
      id: "cabin",
      name: { en: "Cabin studio", bg: "Cabin студио" },
      layout: "cabin",
      plan: "harbor-cabin-plan",
      dollhouse: "harbor-cabin-dollhouse",
      entryRoom: "living",
      bedrooms: 0,
      designCollection: "modern-urban",
      rooms: {
        living: "harbor-cabin-living",
        kitchen: "harbor-cabin-kitchen",
        entrance: "harbor-cabin-entrance",
        bathroom: "harbor-cabin-bathroom",
      },
      disclosure: { en: "Demonstration studio.", bg: "Демонстрационно студио." },
    },
  ],
  entryScene: "exterior",
  scenes: [
    {
      id: "exterior",
      type: "EXTERIOR",
      defaultVariant: "day",
      zoom: { min: 1, max: 2 },
      variants: [
        {
          id: "day",
          label: { en: "Day", bg: "Ден" },
          asset: "harbor-exterior",
          hotspots: {
            polygons: [
              { unitId: "H101", polygon: [[0.28, 0.62], [0.42, 0.62], [0.42, 0.78], [0.28, 0.78]] },
              { unitId: "H102", polygon: [[0.55, 0.62], [0.7, 0.62], [0.7, 0.78], [0.55, 0.78]] },
              { unitId: "H201", polygon: [[0.28, 0.44], [0.42, 0.44], [0.42, 0.6], [0.28, 0.6]] },
              { unitId: "H301", polygon: [[0.55, 0.28], [0.7, 0.28], [0.7, 0.42], [0.55, 0.42]] },
            ],
          },
        },
      ],
    },
    {
      id: "harbor-loft-plan",
      type: "APARTMENT_PLAN",
      apartmentType: "loft-a",
      asset: "harbor-loft-plan",
      region: [0.16, 0.02, 0.85, 0.95],
      layoutFrame: [0.216, 0.043, 0.784, 0.765],
      rooms: [{ roomId: "living" }, { roomId: "kitchen" }, { roomId: "entrance" }, { roomId: "bedroom" }, { roomId: "bathroom" }, { roomId: "balcony" }],
    },
    {
      id: "harbor-loft-dollhouse",
      type: "APARTMENT_DOLLHOUSE",
      apartmentType: "loft-a",
      asset: "harbor-loft-dollhouse",
      region: [0.1, 0.05, 0.9, 0.92],
      rooms: [
        { roomId: "living", anchor: [0.4, 0.55] },
        { roomId: "kitchen", anchor: [0.3, 0.35] },
        { roomId: "bedroom", anchor: [0.7, 0.55] },
        { roomId: "bathroom", anchor: [0.75, 0.35] },
        { roomId: "entrance", anchor: [0.55, 0.35] },
        { roomId: "balcony", anchor: [0.4, 0.8] },
      ],
    },
    { id: "harbor-loft-living", type: "INTERIOR_ROOM", apartmentType: "loft-a", roomId: "living", asset: "harbor-loft-living", links: [{ to: "kitchen", anchor: [0.25, 0.5] }, { to: "bedroom", anchor: [0.8, 0.5] }] },
    { id: "harbor-loft-kitchen", type: "INTERIOR_ROOM", apartmentType: "loft-a", roomId: "kitchen", asset: "harbor-loft-kitchen", links: [{ to: "living", anchor: [0.7, 0.55] }] },
    { id: "harbor-loft-bedroom", type: "INTERIOR_ROOM", apartmentType: "loft-a", roomId: "bedroom", asset: "harbor-loft-bedroom", links: [{ to: "living", anchor: [0.2, 0.55] }] },
    { id: "harbor-loft-bathroom", type: "INTERIOR_ROOM", apartmentType: "loft-a", roomId: "bathroom", asset: "harbor-loft-bathroom", links: [{ to: "entrance", anchor: [0.25, 0.55] }] },
    { id: "harbor-loft-entrance", type: "INTERIOR_ROOM", apartmentType: "loft-a", roomId: "entrance", asset: "harbor-loft-entrance", links: [{ to: "living", anchor: [0.3, 0.55] }, { to: "bathroom", anchor: [0.75, 0.5] }] },
    { id: "harbor-loft-terrace", type: "INTERIOR_ROOM", apartmentType: "loft-a", roomId: "balcony", asset: "harbor-loft-terrace", links: [{ to: "living", anchor: [0.5, 0.7] }] },
    {
      id: "harbor-cabin-plan",
      type: "APARTMENT_PLAN",
      apartmentType: "cabin",
      asset: "harbor-cabin-plan",
      region: [0.18, 0.05, 0.82, 0.92],
      layoutFrame: [0.22, 0.08, 0.78, 0.78],
      rooms: [{ roomId: "living" }, { roomId: "kitchen" }, { roomId: "entrance" }, { roomId: "bathroom" }],
    },
    {
      id: "harbor-cabin-dollhouse",
      type: "APARTMENT_DOLLHOUSE",
      apartmentType: "cabin",
      asset: "harbor-cabin-dollhouse",
      region: [0.12, 0.08, 0.88, 0.9],
      rooms: [
        { roomId: "living", anchor: [0.42, 0.55] },
        { roomId: "kitchen", anchor: [0.32, 0.38] },
        { roomId: "entrance", anchor: [0.62, 0.42] },
        { roomId: "bathroom", anchor: [0.72, 0.48] },
      ],
    },
    { id: "harbor-cabin-living", type: "INTERIOR_ROOM", apartmentType: "cabin", roomId: "living", asset: "harbor-cabin-living", links: [{ to: "kitchen", anchor: [0.22, 0.55] }, { to: "entrance", anchor: [0.78, 0.5] }] },
    { id: "harbor-cabin-kitchen", type: "INTERIOR_ROOM", apartmentType: "cabin", roomId: "kitchen", asset: "harbor-cabin-kitchen", links: [{ to: "living", anchor: [0.7, 0.55] }] },
    { id: "harbor-cabin-entrance", type: "INTERIOR_ROOM", apartmentType: "cabin", roomId: "entrance", asset: "harbor-cabin-entrance", links: [{ to: "living", anchor: [0.3, 0.55] }, { to: "bathroom", anchor: [0.72, 0.48] }] },
    { id: "harbor-cabin-bathroom", type: "INTERIOR_ROOM", apartmentType: "cabin", roomId: "bathroom", asset: "harbor-cabin-bathroom", links: [{ to: "entrance", anchor: [0.28, 0.55] }] },
  ],
  transitions: {
    exteriorToPlan: { kind: "crossfade", durationMs: 520 },
    planToDollhouse: { kind: "crossfade", durationMs: 480 },
    dollhouseToPlan: { kind: "crossfade", durationMs: 480 },
    apartmentToRoom: { kind: "push", durationMs: 520 },
    roomToRoom: { kind: "crossfade", durationMs: 360 },
    back: { kind: "crossfade", durationMs: 360 },
  },
};

const inventory = {
  projectId: "harbor",
  demo: true,
  currency: "EUR",
  updatedAt: "2026-11-30",
  units: [
    { id: "H101", floorId: "F01", floor: 1, apartmentType: "cabin", status: "available", areaSqm: 46, rooms: 1, price: 161000, facade: "SW", demo: true },
    { id: "H102", floorId: "F01", floor: 1, apartmentType: "loft-a", status: "reserved", areaSqm: 79, rooms: 2, price: 221000, facade: "SE", terraceAreaSqm: 7, demo: true },
    { id: "H201", floorId: "F02", floor: 2, apartmentType: "loft-a", status: "available", areaSqm: 79, rooms: 2, price: 239000, facade: "SW", terraceAreaSqm: 7, demo: true },
    { id: "H301", floorId: "F03", floor: 3, apartmentType: "cabin", status: "sold", areaSqm: 46, rooms: 1, price: 175000, facade: "SE", demo: true },
  ],
};

writeFileSync(join(out, "project.json"), `${JSON.stringify(project, null, 2)}\n`);
writeFileSync(join(out, "inventory.json"), `${JSON.stringify(inventory, null, 2)}\n`);
console.log("Scaffolded public/projects/harbor — open with ?project=harbor");
