import { Component, Suspense, useMemo, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ACESFilmicToneMapping, PCFShadowMap, SRGBColorSpace, Vector3 } from "three";
import { AssetContext, useProject } from "../app/project";
import { modelUrl } from "../assets/loadProject";
import { initKtx2, useAssets } from "../assets/loaders";
import { useExperience } from "../experience/store";
import { domCanvas, FOV, viewer } from "./runtime";
import { Lighting } from "./Lighting";
import { StageEnvironment } from "./StageEnvironment";
import { SiteView } from "./SiteView";
import { BuildingView } from "./BuildingView";
import { StudioStage } from "./StudioStage";
import { CameraDirector } from "../camera/CameraDirector";

function exteriorKeys(manifest: ReturnType<typeof useProject>["manifest"]): string[] {
  const keys = [manifest.building.model, ...manifest.context.map((item) => item.model), ...manifest.people.map((item) => item.model), ...manifest.lamps.map((item) => item.model)];
  return [...new Set(keys)];
}

function Ktx2Gate({ children }: { children: ReactNode }) {
  const gl = useThree((state) => state.gl);
  initKtx2(gl);
  return children;
}

function ReadyProbe() {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const setFrameReady = useExperience((state) => state.setFrameReady);
  const frames = useRef(0);
  const worst = useRef(0);
  const last = useRef(performance.now());
  const previous = useRef(performance.now());
  const marked = useRef(false);
  const knownPrograms = useRef(new Set<unknown>());
  const direction = useRef(new Vector3());
  useFrame(() => {
    frames.current += 1;
    const now = performance.now();
    worst.current = Math.max(worst.current, now - previous.current);
    if (import.meta.env.DEV) {
      const list = gl.info.programs ?? [];
      if (now - previous.current > 150) {
        const state = useExperience.getState();
        const added = list.filter((program) => !knownPrograms.current.has(program)).map((program) => program.name);
        console.info(`[verde] long frame ${Math.round(now - previous.current)} ms in ${state.mode}/${state.phase}/${state.stage}, new programs: ${added.join(", ")}`);
      }
      knownPrograms.current = new Set(list);
    }
    previous.current = now;
    camera.getWorldDirection(direction.current);
    const yaw = Math.atan2(direction.current.x, -direction.current.z);
    viewer.x = camera.position.x;
    viewer.z = camera.position.z;
    viewer.yaw = yaw;
    const marker = document.getElementById("compass-needle");
    if (marker) marker.style.transform = `rotate(${-yaw}rad)`;
    if (!marked.current) {
      marked.current = true;
      setFrameReady(true);
      if (import.meta.env.DEV) window.__VERDE_DEBUG__ = { scene, camera, gl };
    }
    if (now - last.current < 1000) return;
    window.__VERDE_STATS__ = {
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      fps: frames.current,
      worstFrameMs: Math.round(worst.current),
    };
    frames.current = 0;
    worst.current = 0;
    last.current = now;
  });
  return null;
}

class SceneError extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null };

  static getDerivedStateFromError(error: Error): { message: string } {
    return { message: error.message };
  }

  componentDidCatch(error: Error): void {
    useExperience.getState().dispatch({ type: "ASSET_ERROR", message: error.message });
  }

  render(): ReactNode {
    if (this.state.message) return null;
    return this.props.children;
  }
}

function ExteriorStage() {
  const { manifest } = useProject();
  const keys = useMemo(() => exteriorKeys(manifest), [manifest]);
  const urls = useMemo(() => keys.map((key) => modelUrl(manifest, key)), [keys, manifest]);
  const gltfs = useAssets(urls);
  const map = useMemo(() => Object.fromEntries(urls.map((url, index) => [url, gltfs[index]!])), [urls, gltfs]);
  const stage = useExperience((state) => state.stage);
  return (
    <AssetContext.Provider value={map}>
      <ReadyProbe />
      <group name="exterior-stage" visible={stage === "exterior"}>
        <Lighting />
        <SiteView />
        <BuildingView />
      </group>
    </AssetContext.Provider>
  );
}

/** The studio apartment loads after the first exterior frame, so selection is usually instant. */
function StudioGate() {
  const frameReady = useExperience((state) => state.frameReady);
  const wanted = useExperience((state) => state.pendingMode === "plan" || state.stage === "studio");
  if (!frameReady && !wanted) return null;
  return <StudioStage />;
}

export function ExperienceCanvas() {
  const mobile = typeof window !== "undefined" && window.matchMedia("(max-width: 820px)").matches;
  return (
    <Canvas
      className="scene-canvas"
      dpr={[1, mobile ? 1.25 : 1.75]}
      shadows={{ type: PCFShadowMap }}
      camera={{ fov: FOV.exterior, near: 0.05, far: 900, position: [34, 18, 38] }}
      gl={{
        antialias: true,
        alpha: false,
        stencil: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer: import.meta.env.DEV,
      }}
      onCreated={({ gl }) => {
        gl.toneMapping = ACESFilmicToneMapping;
        gl.toneMappingExposure = 1;
        gl.outputColorSpace = SRGBColorSpace;
        gl.setClearColor("#f1ece4");
        domCanvas.current = gl.domElement;
        gl.domElement.setAttribute("aria-label", "VERDE 3D");
        gl.domElement.addEventListener("webglcontextlost", (event) => {
          event.preventDefault();
          useExperience.getState().setContextLost(true);
          useExperience.getState().dispatch({ type: "WEBGL_LOST" });
        });
      }}
    >
      <Ktx2Gate>
        <Suspense fallback={null}>
          <SceneError>
            <StageEnvironment />
            <ExteriorStage />
            <Suspense fallback={null}>
              <StudioGate />
            </Suspense>
          </SceneError>
        </Suspense>
        <CameraDirector />
      </Ktx2Gate>
    </Canvas>
  );
}
