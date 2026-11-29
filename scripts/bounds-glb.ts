import { NodeIO, getBounds } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import path from "node:path";

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error("Usage: tsx scripts/bounds-glb.ts public/assets/models/sofa.glb [...]");
  process.exit(1);
}

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
for (const file of files) {
  const document = await io.read(file);
  const scene = document.getRoot().getDefaultScene() ?? document.getRoot().listScenes()[0];
  if (!scene) continue;
  const { min, max } = getBounds(scene);
  const fmt = (values: number[]) => values.map((value) => value.toFixed(2).padStart(6)).join(" ");
  console.log(path.basename(file, ".glb").padEnd(28), "min", fmt(min), " max", fmt(max));
}
