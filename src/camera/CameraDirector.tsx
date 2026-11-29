import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { CatmullRomCurve3, PerspectiveCamera, Vector3 } from "three";
import gsap from "gsap";
import { useProject } from "../app/project";
import type { Layout } from "../assets/layoutSchema";
import { useExperience, type Stage } from "../experience/store";
import type { Mode } from "../experience/machine";
import { anchorPose, colliders, dollhousePose, planPose, roomAt, roomPath, spaceAt } from "../domain/apartment";
import { explorePose, introPose, orbitLimits, parseApartment, polylineLength, slideMove, unitVolume, type BuildingMetrics, type Pose, type Vec3 } from "../domain/spatial";
import { FOV, veil, walkInput } from "../scene/runtime";

// Transitions keep wall-clock timing: a hitch (first studio frame compiling shaders) lands under the veil instead of stretching the move.
gsap.ticker.lagSmoothing(0);

interface Target {
  stage: Stage;
  cut: boolean;
  pose: Pose;
  fov: number;
}

interface Plan {
  duration: number;
  update: (t: number) => void;
  /** Stage swap or cutaway change performed once, at a fully masked moment. */
  swapAt?: number;
  swap?: () => void;
  veil?: (t: number) => number;
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const span = (t: number, start: number, end: number) => clamp01((t - start) / (end - start));
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number) => t * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

function toV(value: Vec3, out = new Vector3()): Vector3 {
  return out.set(value.x, value.y, value.z);
}

function lerp3(a: Vector3, b: Vector3, t: number, out = new Vector3()): Vector3 {
  return out.copy(a).lerp(b, t);
}

function scaledPose(pose: Pose, factor: number): Pose {
  const t = pose.target;
  return {
    position: { x: t.x + (pose.position.x - t.x) * factor, y: t.y + (pose.position.y - t.y) * factor, z: t.z + (pose.position.z - t.z) * factor },
    target: t,
  };
}

/** Interpolate radius, polar and azimuth around a moving target: reads as a camera rotation, not a slide. */
function orbitBlend(fromPos: Vector3, fromLook: Vector3, to: Pose, t: number, outPos: Vector3, outLook: Vector3): void {
  const toLook = toV(to.target);
  const toPos = toV(to.position);
  outLook.copy(fromLook).lerp(toLook, t);
  const a = fromPos.clone().sub(fromLook);
  const b = toPos.clone().sub(toLook);
  const ra = Math.max(1e-4, a.length());
  const rb = Math.max(1e-4, b.length());
  const pa = Math.acos(Math.max(-1, Math.min(1, a.y / ra)));
  const pb = Math.acos(Math.max(-1, Math.min(1, b.y / rb)));
  const aa = Math.atan2(a.x, a.z);
  let ab = Math.atan2(b.x, b.z);
  if (ab - aa > Math.PI) ab -= Math.PI * 2;
  if (aa - ab > Math.PI) ab += Math.PI * 2;
  const flatA = Math.hypot(a.x, a.z) < 1e-6;
  const flatB = Math.hypot(b.x, b.z) < 1e-6;
  const azimuth = flatA ? ab : flatB ? aa : aa + (ab - aa) * t;
  const r = ra + (rb - ra) * t;
  const polar = pa + (pb - pa) * t;
  outPos.set(Math.sin(polar) * Math.sin(azimuth), Math.cos(polar), Math.sin(polar) * Math.cos(azimuth)).multiplyScalar(r).add(outLook);
}

function unitFocus(metrics: BuildingMetrics, apartmentId: string | null): Vector3 | null {
  const parsed = apartmentId ? parseApartment(apartmentId) : null;
  const floor = parsed ? metrics.floors[parsed.floorIndex] : undefined;
  if (!parsed || !floor) return null;
  const volume = unitVolume(metrics.bounds, floor, parsed.side, 0);
  return new Vector3((volume.minX + volume.maxX) / 2, (volume.minY + volume.maxY) / 2, volume.maxZ);
}

export function CameraDirector() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);
  const controls = useRef<OrbitControlsImpl>(null);
  const look = useRef(new Vector3(0, 8, 0));
  const saved = useRef<Pose | null>(null);
  const walk = useRef({ yaw: 0, pitch: 0 });
  const keys = useRef(new Set<string>());
  const { layouts, inventory, manifest } = useProject();
  const heroView = manifest.site.view;
  const mode = useExperience((state) => state.mode);
  const phase = useExperience((state) => state.phase);
  const generation = useExperience((state) => state.generation);
  const introEpoch = useExperience((state) => state.introEpoch);
  const roomId = useExperience((state) => state.roomId);
  const apartmentId = useExperience((state) => state.apartmentId);
  const metrics = useExperience((state) => state.metrics);
  const reducedMotion = useExperience((state) => state.reducedMotion);
  const dispatch = useExperience((state) => state.dispatch);
  const aspect = size.width / Math.max(1, size.height);

  const layout: Layout = useMemo(() => {
    const unit = inventory.units.find((entry) => entry.id === apartmentId) ?? inventory.units[0]!;
    return layouts[unit.layout]!;
  }, [layouts, inventory, apartmentId]);
  const solids = useMemo(() => colliders(layout), [layout]);

  const lastApartment = useRef<string | null>(null);
  if (apartmentId) lastApartment.current = apartmentId;

  useEffect(() => {
    saved.current = null;
  }, [introEpoch]);

  const setFov = (fov: number) => {
    if (Math.abs(camera.fov - fov) < 1e-3) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  };

  const syncWalkFromLook = () => {
    const direction = look.current.clone().sub(camera.position).normalize();
    walk.current.yaw = Math.atan2(-direction.x, -direction.z);
    walk.current.pitch = Math.asin(Math.max(-1, Math.min(1, direction.y)));
  };

  useEffect(() => {
    if (!metrics) return;
    const api = controls.current;
    if (api) api.enabled = false;
    const store = useExperience.getState();
    let cancelled = false;

    const apply = (position: Vector3, target: Vector3) => {
      camera.position.copy(position);
      look.current.copy(target);
      camera.lookAt(look.current);
    };

    const finishControls = () => {
      if (!api) return;
      api.target.copy(look.current);
      api.update();
      const current = useExperience.getState();
      api.enabled = current.phase === "ready" && (current.mode === "building" || current.mode === "plan" || current.mode === "dollhouse");
    };

    if (mode === "intro") {
      store.setPresentation("exterior", true);
      veil.set(0);
      setFov(FOV.exterior);
      const drift = introPose(metrics.bounds, heroView);
      const from = toV(drift.from.position);
      const fromLook = toV(drift.from.target);
      const pos = new Vector3();
      const at = new Vector3();
      apply(from, fromLook);
      const progress = { t: 0 };
      const tween = gsap.to(progress, {
        t: 1,
        duration: reducedMotion ? 0 : 6.5,
        ease: "sine.inOut",
        onUpdate: () => {
          orbitBlend(from, fromLook, drift.to, progress.t, pos, at);
          apply(pos, at);
        },
      });
      return () => {
        tween.kill();
      };
    }

    if (phase !== "transitioning") {
      if (mode === "interior") {
        syncWalkFromLook();
      }
      finishControls();
      return;
    }

    const target = resolveTarget(mode);
    const startPos = camera.position.clone();
    const startLook = look.current.clone();
    const startFov = camera.fov;
    const startVeil = veil.value;
    const currentStage = store.stage;
    const currentCut = store.cutaway;
    const plan = buildPlan();
    const startedGeneration = generation;

    function resolveTarget(next: Mode): Target {
      if (next === "building") {
        return { stage: "exterior", cut: true, pose: saved.current ?? explorePose(metrics!.bounds, heroView), fov: FOV.exterior };
      }
      if (next === "plan") return { stage: "studio", cut: true, pose: planPose(layout, FOV.studio, aspect), fov: FOV.studio };
      if (next === "dollhouse") return { stage: "studio", cut: true, pose: dollhousePose(layout, FOV.studio, aspect), fov: FOV.studio };
      return { stage: "studio", cut: false, pose: anchorPose(layout, roomId ?? layout.entryRoom), fov: FOV.interior };
    }

    function fadeIn(t: number, until: number): number {
      return startVeil > 0 ? startVeil * (1 - span(t, 0, until)) : 0;
    }

    function buildPlan(): Plan {
      const endPos = toV(target.pose.position);
      const endLook = toV(target.pose.target);
      const pos = new Vector3();
      const at = new Vector3();

      if (target.stage !== currentStage) {
        if (currentStage === "exterior") saved.current = { position: { ...startPos }, target: { ...startLook } };
        const focus = unitFocus(metrics!, lastApartment.current) ?? startLook.clone();
        const leaving = currentStage === "exterior";
        const exitPos = leaving ? lerp3(startPos, focus, 0.38) : startLook.clone().add(startPos.clone().sub(startLook).multiplyScalar(1.35));
        const exitLook = leaving ? lerp3(startLook, focus, 0.7) : startLook.clone();
        const entry = target.stage === "studio" ? scaledPose(target.pose, 1.2) : target.pose;
        const entryPos = target.stage === "exterior" ? lerp3(toV(entry.position), unitFocus(metrics!, lastApartment.current) ?? endLook, 0.25) : toV(entry.position);
        const entryLook = toV(entry.target);
        const swapAt = 0.43;
        return {
          duration: 0.72,
          swapAt,
          swap: () => {
            useExperience.getState().setPresentation(target.stage, target.cut);
            setFov(target.fov);
          },
          veil: (t) => (t < swapAt ? Math.max(startVeil, easeIn(span(t, 0.1, swapAt))) : 1 - smooth(span(t, swapAt + 0.03, 0.88))),
          update: (t) => {
            if (t < swapAt) {
              const k = easeIn(span(t, 0, swapAt));
              lerp3(startPos, exitPos, k, pos);
              lerp3(startLook, exitLook, k, at);
              setFov(startFov);
            } else {
              const k = easeOut(span(t, swapAt, 1));
              orbitBlend(entryPos, entryLook, target.pose, k, pos, at);
            }
            apply(pos, at);
          },
        };
      }

      if (target.cut !== currentCut && !target.cut) {
        const anchor = endPos;
        const forward = endLook.clone().sub(anchor).setY(0).normalize();
        const above = new Vector3(anchor.x, layout.wallHeight + 1.7, anchor.z);
        const lookDown = new Vector3(anchor.x + forward.x * 1.4, 0.2, anchor.z + forward.z * 1.4);
        const swapAt = 0.74;
        return {
          duration: 1.0,
          swapAt,
          swap: () => useExperience.getState().setPresentation("studio", false),
          veil: (t) => {
            if (t < 0.6) return fadeIn(t, 0.15);
            if (t < swapAt) return smooth(span(t, 0.6, swapAt));
            return 1 - smooth(span(t, swapAt + 0.02, 0.9));
          },
          update: (t) => {
            if (t < 0.5) {
              const k = easeInOut(span(t, 0, 0.5));
              orbitBlend(startPos, startLook, { position: above, target: lookDown }, k, pos, at);
              setFov(startFov + (target.fov - startFov) * k * 0.5);
            } else {
              const k = easeOut(span(t, 0.5, 1));
              lerp3(above, anchor, k, pos);
              lerp3(lookDown, endLook, smooth(span(t, 0.55, 1)), at);
              setFov(startFov + (target.fov - startFov) * (0.5 + 0.5 * k));
            }
            apply(pos, at);
          },
        };
      }

      if (target.cut !== currentCut && target.cut) {
        const above = new Vector3(startPos.x, layout.wallHeight + 1.7, startPos.z);
        const aboveLook = new Vector3(startLook.x, 0.4, startLook.z);
        const swapAt = 0.12;
        return {
          duration: 0.9,
          swapAt,
          swap: () => useExperience.getState().setPresentation("studio", true),
          veil: (t) => (t < swapAt ? Math.max(startVeil, smooth(span(t, 0, swapAt))) : 1 - smooth(span(t, swapAt + 0.02, 0.32))),
          update: (t) => {
            if (t < 0.4) {
              const k = easeInOut(span(t, 0, 0.4));
              lerp3(startPos, above, k, pos);
              lerp3(startLook, aboveLook, k, at);
            } else {
              const k = easeInOut(span(t, 0.4, 1));
              orbitBlend(above, aboveLook, target.pose, k, pos, at);
            }
            setFov(startFov + (target.fov - startFov) * easeInOut(t));
            apply(pos, at);
          },
        };
      }

      if (mode === "interior") {
        const points = spaceAt(layout, startPos.x, startPos.z) ? roomPath(layout, { x: startPos.x, y: startPos.y, z: startPos.z }, roomId ?? layout.entryRoom) : null;
        const route = points && points.length > 1 ? points : [{ x: startPos.x, y: startPos.y, z: startPos.z }, target.pose.position];
        const curve = new CatmullRomCurve3(route.map((point) => toV(point)), false, "centripetal");
        const length = polylineLength(route);
        const tangentLook = new Vector3();
        return {
          duration: Math.max(0.6, Math.min(0.9, 0.3 + length / 6)),
          veil: (t) => fadeIn(t, 0.2),
          update: (t) => {
            const k = easeInOut(t);
            curve.getPointAt(k, pos);
            const tangent = curve.getTangentAt(Math.min(0.999, k));
            tangentLook.set(pos.x + tangent.x * 2.5, layout.eyeHeight - 0.15, pos.z + tangent.z * 2.5);
            const startBlend = 1 - smooth(span(t, 0, 0.22));
            const endBlend = smooth(span(t, 0.6, 1));
            at.copy(tangentLook).lerp(startLook, startBlend).lerp(endLook, endBlend);
            pos.y = layout.eyeHeight;
            setFov(startFov + (target.fov - startFov) * k);
            apply(pos, at);
          },
        };
      }

      const duration = mode === "building" ? 1.25 : 0.85;
      return {
        duration,
        veil: (t) => fadeIn(t, 0.2),
        update: (t) => {
          const k = easeInOut(t);
          orbitBlend(startPos, startLook, target.pose, k, pos, at);
          setFov(startFov + (target.fov - startFov) * k);
          apply(pos, at);
        },
      };
    }

    let swapped = false;
    const step = (t: number) => {
      if (cancelled) return;
      if (plan.swap && !swapped && t >= (plan.swapAt ?? 0)) {
        swapped = true;
        plan.swap();
      }
      plan.update(t);
      if (plan.veil) veil.set(plan.veil(t));
    };
    const settle = () => {
      if (cancelled) return;
      step(1);
      if (plan.swap && !swapped) plan.swap();
      useExperience.getState().setPresentation(target.stage, target.cut);
      setFov(target.fov);
      apply(toV(target.pose.position), toV(target.pose.target));
      veil.set(0);
      if (mode === "interior") {
        syncWalkFromLook();
        useExperience.getState().setViewRoom(roomId);
      }
      const now = useExperience.getState();
      if (now.generation === startedGeneration && now.phase === "transitioning") dispatch({ type: "TRANSITION_FINISHED", generation: startedGeneration });
      finishControls();
    };
    const progress = { t: 0 };
    const duration = reducedMotion ? 0 : plan.duration;
    gsap.ticker.wake();
    const tween = gsap.to(progress, { t: 1, duration, ease: "none", onUpdate: () => step(progress.t), onComplete: settle });
    const backup = window.setTimeout(settle, duration * 1000 + 900);
    return () => {
      cancelled = true;
      window.clearTimeout(backup);
      tween.kill();
    };
  }, [mode, phase, generation, metrics, roomId, reducedMotion, layout, aspect, camera, dispatch, heroView]);

  useEffect(() => {
    const element = gl.domElement;
    let dragging: { x: number; y: number } | null = null;
    const walking = () => {
      const state = useExperience.getState();
      return state.mode === "interior" && state.phase === "ready";
    };
    const down = (event: PointerEvent) => {
      if (!walking()) return;
      dragging = { x: event.clientX, y: event.clientY };
    };
    const move = (event: PointerEvent) => {
      if (!dragging || !walking()) return;
      walk.current.yaw += (event.clientX - dragging.x) * 0.0042;
      walk.current.pitch = Math.max(-1.1, Math.min(1.1, walk.current.pitch + (event.clientY - dragging.y) * 0.0034));
      dragging = { x: event.clientX, y: event.clientY };
    };
    const up = () => {
      dragging = null;
    };
    const keyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      keys.current.add(event.key.toLowerCase());
    };
    const keyUp = (event: KeyboardEvent) => keys.current.delete(event.key.toLowerCase());
    const blur = () => keys.current.clear();
    element.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", blur);
    return () => {
      element.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", blur);
    };
  }, [gl]);

  const direction = useMemo(() => new Vector3(), []);
  useFrame((_, delta) => {
    const state = useExperience.getState();
    if (state.mode !== "interior" || state.phase !== "ready") return;
    const dt = Math.min(delta, 0.05);
    const pressed = keys.current;
    const forward = (pressed.has("w") || pressed.has("arrowup") ? 1 : 0) - (pressed.has("s") || pressed.has("arrowdown") ? 1 : 0) + walkInput.z;
    const strafe = (pressed.has("d") || pressed.has("arrowright") ? 1 : 0) - (pressed.has("a") || pressed.has("arrowleft") ? 1 : 0) + walkInput.x;
    walk.current.yaw -= walkInput.lookX;
    walk.current.pitch = Math.max(-1.1, Math.min(1.1, walk.current.pitch - walkInput.lookY));
    const { yaw, pitch } = walk.current;
    if (forward !== 0 || strafe !== 0) {
      const speed = 1.7 * dt;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const dx = (fx * forward + -fz * strafe) * speed;
      const dz = (fz * forward + fx * strafe) * speed;
      const next = slideMove(camera.position.x, camera.position.z, dx, dz, layout.bodyRadius, solids, 0.15, 1.7);
      camera.position.set(next.x, layout.eyeHeight, next.z);
      const room = roomAt(layout, next.x, next.z);
      if (room) state.setViewRoom(room);
    }
    direction.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    look.current.copy(camera.position).addScaledVector(direction, 3);
    camera.lookAt(look.current);
  });

  const limits = metrics ? orbitLimits(metrics.bounds) : { min: 8, max: 80 };
  const planDistance = planPose(layout, FOV.studio, aspect).position.y;
  const dollDistance = (() => {
    const pose = dollhousePose(layout, FOV.studio, aspect);
    return toV(pose.position).distanceTo(toV(pose.target));
  })();
  const orbit = phase === "ready" && (mode === "building" || mode === "plan" || mode === "dollhouse");
  const range =
    mode === "plan"
      ? { min: planDistance * 0.55, max: planDistance * 1.2, minPolar: 0, maxPolar: 0.001 }
      : mode === "dollhouse"
        ? { min: dollDistance * 0.5, max: dollDistance * 1.45, minPolar: 0.35, maxPolar: 1.18 }
        : { min: limits.min, max: limits.max, minPolar: 0.25, maxPolar: 1.36 };
  return (
    <OrbitControls
      ref={controls}
      makeDefault={false}
      enabled={orbit}
      enableRotate={mode !== "plan"}
      enablePan={mode === "building"}
      enableDamping
      dampingFactor={0.08}
      minPolarAngle={range.minPolar}
      maxPolarAngle={range.maxPolar}
      minDistance={range.min}
      maxDistance={range.max}
      onChange={() => {
        const api = controls.current;
        if (!api || !metrics || mode !== "building") return;
        const centerX = (metrics.bounds.minX + metrics.bounds.maxX) / 2;
        const centerZ = (metrics.bounds.minZ + metrics.bounds.maxZ) / 2;
        const dx = api.target.x - centerX;
        const dz = api.target.z - centerZ;
        const distance = Math.hypot(dx, dz);
        const maxRadius = Math.max(metrics.bounds.maxX - metrics.bounds.minX, metrics.bounds.maxZ - metrics.bounds.minZ) * 0.35;
        if (distance > maxRadius) {
          api.target.x = centerX + (dx / distance) * maxRadius;
          api.target.z = centerZ + (dz / distance) * maxRadius;
        }
        api.target.y = Math.min(metrics.bounds.maxY, Math.max(metrics.bounds.minY + 1, api.target.y));
      }}
    />
  );
}
