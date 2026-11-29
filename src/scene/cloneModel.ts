import { Box3, Group, Mesh, type Object3D } from "three";
import { clone as cloneObject } from "three/examples/jsm/utils/SkeletonUtils.js";

export function cloneFitted(source: Object3D, normalize: boolean): Group {
  const clone = cloneObject(source);
  clone.updateMatrixWorld(true);
  const group = new Group();
  if (normalize) {
    const box = new Box3().setFromObject(clone);
    clone.position.x -= (box.min.x + box.max.x) / 2;
    clone.position.z -= (box.min.z + box.max.z) / 2;
    clone.position.y -= box.min.y;
  }
  group.add(clone);
  group.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.raycast = () => undefined;
  });
  return group;
}
