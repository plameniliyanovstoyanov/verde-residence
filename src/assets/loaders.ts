import { useLoader } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import type { GLTF, GLTFLoader } from "three-stdlib";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import type { Texture, WebGLRenderer } from "three";

let ktx2: KTX2Loader | null = null;

export function initKtx2(renderer: WebGLRenderer): void {
  if (!ktx2) {
    ktx2 = new KTX2Loader();
    ktx2.setTranscoderPath("/assets/basis/");
  }
  ktx2.detectSupport(renderer);
}

function extendGltf(loader: GLTFLoader): void {
  if (!ktx2) throw new Error("KTX2 transcoder is not initialized");
  loader.setKTX2Loader(ktx2 as unknown as Parameters<GLTFLoader["setKTX2Loader"]>[0]);
}

export function useAsset(url: string): GLTF {
  return useGLTF(url, false, true, extendGltf);
}

export function useAssets(urls: readonly string[]): GLTF[] {
  return useGLTF([...urls], false, true, extendGltf);
}

export function useKtx2(urls: readonly string[], renderer: WebGLRenderer): Texture[] {
  return useLoader(KTX2Loader, [...urls], (loader) => {
    loader.setTranscoderPath("/assets/basis/");
    loader.detectSupport(renderer);
  });
}

export function preloadAssets(urls: readonly string[]): void {
  useGLTF.preload([...urls], false, true, extendGltf);
}
