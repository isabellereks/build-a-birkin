/**
 * The studio: key/rim/fill lights (spec §4.3), the procedural environment, and camera framing.
 * Shared by the live stage and the thumbnail renderer so both read the same.
 */
import * as THREE from "three";
import type { Rig } from "./rig";
import { col } from "./materials";
import { studioEnvironment } from "./textures";

export const SEAMLESS = "#E8E5E0";

export const LIGHTING = {
  exposure: 1.0,
  key: 3.0,
  rim: 1.8,
  fill: 0.06,
  env: 0.9,
  shadowIntensity: 0.5,
  fov: 20,
};

export interface Studio {
  group: THREE.Group;
  key: THREE.DirectionalLight;
  rim: THREE.DirectionalLight;
  fill: THREE.AmbientLight;
  target: THREE.Object3D;
  /** Fit shadow camera and light targets to the rig. */
  fit(rig: Rig): void;
  dispose(): void;
}

const KEY_DIR = new THREE.Vector3(-1.6, 5.5, 3.5).normalize();
const RIM_DIR = new THREE.Vector3(3, 2.5, -4).normalize();

export function createStudio(shadowMapSize = 2048): Studio {
  const group = new THREE.Group();
  group.name = "studio";
  const target = new THREE.Object3D();
  group.add(target);

  const key = new THREE.DirectionalLight(col([1.0, 0.985, 0.965]), LIGHTING.key);
  key.castShadow = true;
  key.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.006;
  key.shadow.radius = 6;
  key.shadow.intensity = LIGHTING.shadowIntensity;
  key.target = target;
  group.add(key);

  const rim = new THREE.DirectionalLight(col([0.95, 0.97, 1]), LIGHTING.rim);
  rim.target = target;
  group.add(rim);

  const fill = new THREE.AmbientLight(0xffffff, LIGHTING.fill);
  group.add(fill);

  const fit = (rig: Rig) => {
    const h = rig.extent.height;
    const r = Math.max(rig.extent.halfWidth, rig.extent.halfDepth, h * 0.6) * 1.15;
    target.position.set(0, Math.min(h, 1.2 * rig.shape.sy) * 0.45, 0);
    key.position.copy(target.position).addScaledVector(KEY_DIR, 6);
    rim.position.copy(target.position).addScaledVector(RIM_DIR, 6);
    const cam = key.shadow.camera;
    cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r;
    cam.near = 0.5; cam.far = 12;
    cam.updateProjectionMatrix();
    target.updateMatrixWorld();
  };

  return {
    group, key, rim, fill, target, fit,
    dispose() { key.shadow.map?.dispose(); key.dispose(); rim.dispose(); fill.dispose(); },
  };
}

export interface Framing { target: THREE.Vector3; distance: number }

/**
 * Fit the bag in a portrait-or-landscape frame. Size differences stay legible: the camera
 * pulls back only partway as the bag grows (a 40 reads larger than a 25, but both fit).
 */
export function framingFor(rig: Rig, aspect: number, opts: { fill?: number; lift?: number; fov?: number } = {}): Framing {
  const fov = THREE.MathUtils.degToRad(opts.fov ?? LIGHTING.fov);
  const fill = opts.fill ?? 0.62;
  const h = rig.extent.height;
  const radial = Math.hypot(rig.extent.halfWidth, rig.extent.halfDepth * 0.85);
  const tanV = Math.tan(fov / 2), tanH = tanV * aspect;
  const need = (height: number, rad: number) => Math.max(height / (2 * tanV * fill), rad / (tanH * fill));
  // Reference: a Birkin 30 at the same aspect.
  const ref = need(1.284, Math.hypot(0.465, 0.2665 * 0.85));
  const actual = need(h, radial);
  const distance = ref * Math.pow(actual / ref, 0.72);
  const target = new THREE.Vector3(0, h * 0.5 - (opts.lift ?? 0) * h, 0);
  return { target, distance };
}

export function placeCamera(camera: THREE.PerspectiveCamera, f: Framing, elevation: number) {
  camera.position.set(0, f.target.y + Math.sin(elevation) * f.distance, Math.cos(elevation) * f.distance);
  camera.lookAt(f.target);
  camera.near = Math.max(0.05, f.distance * 0.2);
  camera.far = f.distance * 4;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(); // notes project against this frame's camera, before render
}

/** Install the procedural environment and tone mapping; returns a cleanup. */
export function installEnvironment(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const env = studioEnvironment();
  scene.environment = env;
  scene.environmentIntensity = LIGHTING.env;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = LIGHTING.exposure;
  return () => {
    scene.environment = null;
    env.dispose();
  };
}
