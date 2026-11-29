import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const catalogDir = path.join(process.env.TEMP ?? "/tmp", "verde-audit");
const models = JSON.parse(readFileSync(path.join(catalogDir, "models.json"), "utf8")).models;
const skies = JSON.parse(readFileSync(path.join(catalogDir, "skies.json"), "utf8")).skies;
const materials = JSON.parse(readFileSync(path.join(catalogDir, "materials.json"), "utf8")).materials;
const bySlug = (list) => Object.fromEntries(list.map((item) => [item.slug, item]));
const modelBy = bySlug(models);
const skyBy = bySlug(skies);
const materialBy = bySlug(materials);

const modelSlugs = [
  "apartment-block",
  "apartment-room",
  "pencil-building",
  "korean-villa-block",
  "olive-tree",
  "ginkgo-tree",
  "red-rose-bush",
  "hazel-shrub",
  "snake-plant-in-concrete-pot",
  "estate-car",
  "pickup-truck",
  "four-lane-city-road-12-m",
  "city-sidewalk-guard-fence-12-m",
  "casual-walker",
  "dog-walker",
  "city-street-lamp",
  "concrete-planter",
  "double-bed",
  "nightstand",
  "wardrobe",
  "dining-table",
  "dining-chair",
  "kitchen-base-units",
  "kitchen-wall-units",
  "armchair",
  "wooden-interior-door",
  "interior-partition-wall-2-m",
  "interior-door-wall-2-m",
  "rag-rug",
  "dome-pendant-lamp",
  "linen-curtains-on-rod",
  "bookshelf",
  "refrigerator",
  "kitchen-base-unit-sink",
  "oak-kitchen-open-shelf",
  "sofa",
  "coffee-table",
  "tv-stand",
  "floor-lamp",
  "table-lamp",
  "potted-houseplant",
  "bird-of-paradise-plant",
  "sheer-linen-curtains-open",
  "framed-abstract-print",
  "oak-framed-abstract-print",
  "bathtub",
  "toilet",
  "bathroom-vanity",
  "round-bath-rug",
  "folded-towel-stack",
  "leaning-oak-floor-mirror",
  "green-enamel-pendant-lamp",
  "cream-boucle-cushion",
  "sage-linen-cushion",
  "ribbed-white-vase",
  "tall-stoneware-vase",
  "upright-book-row",
  "folded-wool-throw",
  "mixed-tenant-block",
  "village-house",
  "corner-shop-block",
  "hatchback",
  "city-taxi",
  "suv",
];

const skySlugs = ["scattered-cumulus", "moonlit-night", "dusk", "golden-hour"];
const materialSlugs = ["meadow-ground", "oak-floorboards", "white-plaster", "paving-slabs", "ceramic-tiles"];

const jobs = [];

for (const slug of modelSlugs) {
  const item = modelBy[slug];
  if (!item) throw new Error(`Missing model ${slug}`);
  const file = item.files.find((entry) => entry.lod === 0);
  jobs.push({
    url: `https://tevy.dev${file.path}`,
    dest: path.join(root, "public", "assets", "models", `${slug}.glb`),
    sha256: file.sha256,
    license: item.license,
  });
}

for (const slug of skySlugs) {
  const item = skyBy[slug];
  const file = item.files.find((entry) => entry.role === "environment");
  jobs.push({
    url: `https://tevy.dev${file.path}`,
    dest: path.join(root, "public", "assets", "skies", `${slug}.jpg`),
    sha256: file.sha256,
    license: item.license,
  });
}

for (const slug of materialSlugs) {
  const item = materialBy[slug];
  for (const map of ["color", "normal", "orm"]) {
    const file = item.files.find((entry) => entry.map === map && entry.path.includes("-1k."));
    if (!file) throw new Error(`Missing ${slug} ${map}`);
    jobs.push({
      url: `https://tevy.dev${file.path}`,
      dest: path.join(root, "public", "assets", "materials", slug, `${map}.ktx2`),
      sha256: file.sha256,
      license: item.license,
    });
  }
}

async function download(job) {
  if (existsSync(job.dest)) {
    const existing = readFileSync(job.dest);
    const hash = createHash("sha256").update(existing).digest("hex");
    if (hash === job.sha256) {
      console.log("keep", path.relative(root, job.dest));
      return existing.length;
    }
  }
  const response = await fetch(job.url);
  if (!response.ok) throw new Error(`${response.status} ${job.url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (hash !== job.sha256) throw new Error(`Hash mismatch for ${job.url}`);
  mkdirSync(path.dirname(job.dest), { recursive: true });
  writeFileSync(job.dest, bytes);
  console.log("got ", path.relative(root, job.dest), bytes.length);
  return bytes.length;
}

const queue = [...jobs];
const workers = Array.from({ length: 4 }, async () => {
  let total = 0;
  while (queue.length) {
    const job = queue.shift();
    if (!job) break;
    total += await download(job);
  }
  return total;
});

const sizes = await Promise.all(workers);
const basisDir = path.join(root, "public", "assets", "basis");
mkdirSync(basisDir, { recursive: true });
const basisSrc = path.join(root, "node_modules", "three", "examples", "jsm", "libs", "basis");
if (existsSync(basisSrc)) {
  copyFileSync(path.join(basisSrc, "basis_transcoder.js"), path.join(basisDir, "basis_transcoder.js"));
  copyFileSync(path.join(basisSrc, "basis_transcoder.wasm"), path.join(basisDir, "basis_transcoder.wasm"));
  console.log("copied basis transcoder");
} else {
  console.log("basis transcoder not copied; three is not installed yet");
}

console.log("bytes", sizes.reduce((sum, value) => sum + value, 0));

function nodeNames(file) {
  const buf = readFileSync(file);
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString("utf8"));
  return (json.nodes ?? []).map((node) => node.name).filter(Boolean);
}

for (const slug of ["floor-ceiling-kit", "four-lane-city-road-12-m", "interior-partition-wall-2-m", "interior-door-wall-2-m", "wooden-interior-door"]) {
  const file = path.join(root, "public", "assets", "models", `${slug}.glb`);
  if (existsSync(file)) console.log(slug, nodeNames(file).join(", "));
}
