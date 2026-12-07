import * as THREE from "three";
import { appearanceFor, shapeKey } from "@/lib/bag/appearance";
import { applyAppearance } from "@/lib/bag/materials";
import { applyFrame, BagPhysics } from "@/lib/bag/motion";
import { buildRig, setHardwareVisible, type Rig } from "@/lib/bag/rig";
import { createStudio, framingFor, LIGHTING, placeCamera, SEAMLESS, type Studio } from "@/lib/bag/studio";
import { ensureGrains, studioEnvironment } from "@/lib/bag/textures";
import type { BirkinConfig } from "@/lib/types";

/**
 * Renders a BirkinConfig to a still (blob URL, WebP) at a fixed three-quarter front angle on the
 * seamless, 3:4. One shared offscreen WebGLRenderer and scene for every thumbnail, a queue of
 * one, and an in-memory cache by lot key. Grain maps at 256² (the stage's 512² are reused if warm).
 */

const THUMB_RES = 256;
const THUMB_YAW = 0.42;
const THUMB_ELEVATION = 0.13;
const MAX_RIGS = 6;

interface Ctx {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  studio: Studio;
  rigs: Map<string, Rig>;
  physics: BagPhysics;
}

let ctx: Ctx | null | undefined;

function getCtx(): Ctx | null {
  if (ctx !== undefined) return ctx;
  try {
    const canvas = document.createElement("canvas");
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: "low-power" });
    renderer.setPixelRatio(1);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = LIGHTING.exposure;
    // No shadow-map pass for thumbnails: the contact shadow is a texture, self-shadowing is lost at this size.
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(new THREE.Color(SEAMLESS), 1);
    const scene = new THREE.Scene();
    scene.environment = studioEnvironment();
    scene.environmentIntensity = LIGHTING.env;
    const studio = createStudio(256);
    studio.key.castShadow = false;
    scene.add(studio.group);
    const camera = new THREE.PerspectiveCamera(LIGHTING.fov, 3 / 4, 0.1, 40);
    const physics = new BagPhysics(THUMB_YAW);
    physics.idleSettle = false;
    ctx = { renderer, scene, camera, studio, rigs: new Map(), physics };
    canvas.addEventListener("webglcontextlost", () => { ctx = undefined; });
  } catch {
    ctx = null;
  }
  return ctx;
}

function rigFor(c: Ctx, shape: Parameters<typeof buildRig>[0]): Rig {
  const key = shapeKey(shape);
  let rig = c.rigs.get(key);
  if (rig) {
    c.rigs.delete(key); // refresh LRU order
    c.rigs.set(key, rig);
    return rig;
  }
  rig = buildRig(shape);
  c.rigs.set(key, rig);
  if (c.rigs.size > MAX_RIGS) {
    const [oldKey, old] = c.rigs.entries().next().value as [string, Rig];
    c.rigs.delete(oldKey);
    old.dispose();
  }
  return rig;
}

const cache = new Map<string, Promise<string | null>>();
let queue: Promise<unknown> = Promise.resolve();

const lotKey = (c: BirkinConfig, size: number) =>
  `${c.size}/${c.model}/${c.leather}/${c.finish ?? ""}/${c.colour}/${c.secondaryColour ?? ""}/${c.pattern}/${c.hardware}/${c.stitching}@${size}`;

let lastMs = 0;
/** Synchronous main-thread cost of the most recent thumbnail render, in ms (for profiling). */
export const lastThumbnailMs = () => lastMs;

async function render(config: BirkinConfig, size: number): Promise<string | null> {
  const c = getCtx();
  if (!c) return null;
  const ap = appearanceFor(config);
  await ensureGrains(ap.recipes, THUMB_RES);
  const t0 = performance.now();
  const rig = rigFor(c, ap.shape);
  for (const r of c.rigs.values()) {
    if (r !== rig && r.root.parent) c.scene.remove(r.root);
  }
  if (!rig.root.parent) c.scene.add(rig.root);
  applyAppearance(rig.M, ap, THUMB_RES);
  setHardwareVisible(rig, !ap.hideHardware);
  rig.root.visible = true;

  const ph = c.physics;
  ph.handleScale = ap.shape.handleRise;
  ph.flapTarget = 0;
  ph.yaw.set(THUMB_YAW);
  ph.yawHome = THUMB_YAW;
  ph.snap();
  applyFrame(rig, ph);
  c.studio.fit(rig);

  const w = Math.round(size), h = Math.round((size * 4) / 3);
  const cur = c.renderer.getSize(new THREE.Vector2());
  if (cur.x !== w || cur.y !== h) c.renderer.setSize(w, h, false);
  c.camera.aspect = w / h;
  placeCamera(c.camera, framingFor(rig, w / h, { fill: 0.66, lift: 0.02 }), THUMB_ELEVATION);
  c.renderer.render(c.scene, c.camera);

  const canvas = c.renderer.domElement;
  const blobPromise = new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.9));
  lastMs = performance.now() - t0; // synchronous main-thread cost (encoding happens off-thread)
  const blob = await blobPromise;
  return blob ? URL.createObjectURL(blob) : canvas.toDataURL("image/png");
}

export async function renderThumbnail(config: BirkinConfig, size = 480): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const key = lotKey(config, size);
  const hit = cache.get(key);
  if (hit) return hit;
  const job = queue.then(() => render(config, size)).catch(() => null);
  queue = job;
  cache.set(key, job);
  job.then((r) => { if (r === null) cache.delete(key); });
  return job;
}
