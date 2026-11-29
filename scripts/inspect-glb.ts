import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run inspect:glb -- public/assets/models/apartment-block.glb");
  process.exit(1);
}

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
const document = await io.read(file);
let triangles = 0;
for (const mesh of document.getRoot().listMeshes()) {
  for (const primitive of mesh.listPrimitives()) {
    const indices = primitive.getIndices()?.getCount();
    triangles += indices ? indices / 3 : (primitive.getAttribute("POSITION")?.getCount() ?? 0) / 3;
  }
}
console.log(file);
console.log("triangles", Math.round(triangles));
for (const node of document.getRoot().listNodes()) {
  const translation = node.getTranslation();
  console.log("node", node.getName() || "(unnamed)", "mesh", node.getMesh()?.getName() ?? "-", "t", translation.map((value) => value.toFixed(2)).join(","));
}
