/**
 * Texture layer: grain maps generated off-thread (one shared worker), uploaded as DataTextures,
 * cached by (recipe, resolution); roughness/AO derived per shading; tiled clones per repeat.
 * Also the studio environment and the contact shadow. Textures are shared by the stage and the
 * thumbnail renderer (three keeps GPU copies per renderer).
 */
import * as THREE from "three";
import { generateGrain, mottlePixels, occlusionFromLevels, roughnessFromLevels, type GrainPixels, type GrainRecipe } from "./grain";
import type { Surface } from "./appearance";

/* ── Worker client ───────────────────────────────────────────────────── */

let worker: Worker | null | undefined;
let jobId = 0;
const pending = new Map<number, (g: GrainPixels) => void>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL("./grain.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<GrainPixels & { id: number }>) => {
      const done = pending.get(e.data.id);
      pending.delete(e.data.id);
      done?.(e.data);
    };
    worker.onerror = () => {
      // Fall back to the main thread for anything still queued.
      const w = worker;
      worker = null;
      w?.terminate();
    };
  } catch {
    worker = null;
  }
  return worker;
}

const pixelCache = new Map<string, Promise<GrainPixels>>();

function pixels(recipe: GrainRecipe, size: number): Promise<GrainPixels> {
  const key = `${recipe}@${size}`;
  let p = pixelCache.get(key);
  if (!p) {
    p = new Promise<GrainPixels>((resolve) => {
      const w = typeof window !== "undefined" ? getWorker() : null;
      if (w) {
        const id = ++jobId;
        const timer = setTimeout(() => {
          // Worker stalled (e.g. failed to load): generate here instead.
          if (pending.has(id)) { pending.delete(id); resolve(generateGrain(recipe, size)); }
        }, 8000);
        pending.set(id, (g) => { clearTimeout(timer); resolve(g); });
        w.postMessage({ id, recipe, size });
      } else {
        setTimeout(() => resolve(generateGrain(recipe, size)), 0);
      }
    });
    pixelCache.set(key, p);
  }
  return p;
}

/* ── DataTextures ────────────────────────────────────────────────────── */

/** px in image order (row 0 = top); DataTexture row 0 = v 0, so flip rows. */
export function makeDataTexture(px: Uint8Array, w: number, h: number, colorSpace: THREE.ColorSpace = THREE.NoColorSpace) {
  const flipped = new Uint8Array(px.length), row = w * 4;
  for (let y = 0; y < h; y++) flipped.set(px.subarray(y * row, (y + 1) * row), (h - 1 - y) * row);
  const t = new THREE.DataTexture(flipped, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.colorSpace = colorSpace;
  t.needsUpdate = true;
  return t;
}

interface Grain { size: number; level: Uint8Array; normal: THREE.DataTexture }
const grains = new Map<string, Grain>();
const derived = new Map<string, THREE.DataTexture>();

/** Resolve once the grain for every recipe is uploaded at `size` (or larger, if already present). */
export async function ensureGrains(recipes: GrainRecipe[], size: number): Promise<void> {
  await Promise.all(recipes.map(async (r) => {
    if (grainFor(r, size)) return;
    const g = await pixels(r, size);
    const key = `${r}@${size}`;
    if (!grains.has(key)) grains.set(key, { size, level: g.level, normal: makeDataTexture(g.normal, size, size) });
  }));
}

/** Best available grain for a recipe at ≥ size (the 512 maps serve thumbnails too). */
function grainFor(recipe: GrainRecipe, size: number): Grain | undefined {
  return grains.get(`${recipe}@${Math.max(size, 512)}`) ?? grains.get(`${recipe}@${size}`);
}

export function hasGrains(recipes: GrainRecipe[], size: number) {
  return recipes.every((r) => !!grainFor(r, size));
}

export interface SurfaceMaps { normal: THREE.Texture; roughness: THREE.Texture; ao: THREE.Texture }

export function surfaceMaps(s: Surface, size: number): SurfaceMaps {
  const g = grainFor(s.recipe, size);
  if (!g) throw new Error(`grain ${s.recipe} not ready`);
  const rk = `${s.recipe}@${g.size}|r${s.roughness}|${s.spread}`;
  let roughness = derived.get(rk);
  if (!roughness) { roughness = makeDataTexture(roughnessFromLevels(g.level, s.roughness, s.spread), g.size, g.size); derived.set(rk, roughness); }
  const ak = `${s.recipe}@${g.size}|ao${s.aoDepth}`;
  let ao = derived.get(ak);
  if (!ao) { ao = makeDataTexture(occlusionFromLevels(g.level, s.aoDepth), g.size, g.size); derived.set(ak, ao); }
  return { normal: g.normal, roughness, ao };
}

const tiledCache = new Map<string, THREE.Texture>();
/** Per-material repeat lives on the Texture, so clone (sharing the image source) per tiling. */
export function tiled(src: THREE.Texture, tiling: number): THREE.Texture {
  const key = `${src.uuid}:${tiling.toFixed(4)}`;
  let t = tiledCache.get(key);
  if (!t) {
    t = src.clone();
    t.repeat.set(tiling, tiling);
    t.needsUpdate = true;
    tiledCache.set(key, t);
  }
  return t;
}

const mottles = new Map<number, THREE.DataTexture>();
export function mottleTexture(amount: number) {
  const k = Math.round(amount * 1000) / 1000;
  let t = mottles.get(k);
  if (!t) { t = makeDataTexture(mottlePixels(256, 0.035 * k), 256, 256, THREE.SRGBColorSpace); mottles.set(k, t); }
  return t;
}

/* ── Studio environment (lighting only) ──────────────────────────────── */

export interface EnvParams { key: number; keyCore: number; rim: number; rimCore: number; top: number; ground: number }
export const ENV_DEFAULT: EnvParams = { key: 3.2, keyCore: 12, rim: 1.6, rimCore: 5, top: 1, ground: 0.22 };

const toLin = (c: number) => Math.pow(c, 2.2);

/**
 * 256×128 HDR equirect (half-float): warm-white top, grey horizon, dark ground, a key softbox
 * upper-left-front and a rim softbox behind-right. Unclamped so hardware gets real highlights.
 */
export function studioEnvironment(p: EnvParams = ENV_DEFAULT): THREE.DataTexture {
  const W = 256, H = 128;
  const data = new Uint16Array(W * H * 4);
  const top = [0.97, 0.97, 1.0].map(toLin).map((v) => v * p.top), horizon = [0.66, 0.66, 0.69].map(toLin), ground = [0.3, 0.28, 0.29].map(toLin).map((v) => v * p.ground / 0.22);
  const dirSK = (az: number, el: number) => [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
  const key = dirSK(-0.7, 0.65), rim = dirSK(2.3, 0.35);
  const ang = (d: number[], l: number[]) => Math.acos(Math.min(1, d[0] * l[0] + d[1] * l[1] + d[2] * l[2]));
  for (let j = 0; j < H; j++) {
    const el = ((j + 0.5) / H - 0.5) * Math.PI;
    for (let i = 0; i < W; i++) {
      const phi = ((i + 0.5) / W - 0.5) * 2 * Math.PI;
      const d = [Math.cos(el) * Math.cos(phi), Math.sin(el), Math.cos(el) * Math.sin(phi)];
      let c: number[];
      if (el > 0) { const t = Math.pow(el / (Math.PI / 2), 0.6); c = horizon.map((h, k) => h + (top[k] - h) * t); }
      else { const t = Math.pow(-el / (Math.PI / 2), 0.5); c = horizon.map((h, k) => h + (ground[k] - h) * t); }
      // Black flags left and right, and a dark band behind the camera: metals need something to reflect.
      const az = Math.atan2(d[0], d[2]);
      const side = Math.min(1, Math.max(0, (Math.abs(Math.abs(az) - Math.PI / 2) < 0.38 ? 1 : 0) * (el > -0.2 && el < 0.7 ? 1 : 0)));
      const front = Math.exp(-Math.pow(az / 0.5, 2)) * Math.exp(-Math.pow((el - 0.05) / 0.18, 2));
      const flag = Math.max(side * 0.85, front * 0.6);
      c = c.map((v) => v * (1 - flag));
      const ak = ang(d, key), ar = ang(d, rim);
      // Softboxes: broad falloff plus a flat-topped bright core (a real box reads as a shape in reflections).
      const kCore = 1 / (1 + Math.pow(ak / 0.13, 8));
      const rCore = 1 / (1 + Math.pow(ar / 0.09, 8));
      const k = Math.exp(-Math.pow(ak / 0.34, 2)) * p.key + kCore * p.keyCore;
      const r = Math.exp(-Math.pow(ar / 0.26, 2)) * p.rim + rCore * p.rimCore;
      const o = (j * W + i) * 4;
      const warm = [1.0, 0.985, 0.96];
      for (let ch = 0; ch < 3; ch++) data[o + ch] = THREE.DataUtils.toHalfFloat(c[ch] + k * warm[ch] + r * (ch === 2 ? 1.02 : 0.98));
      data[o + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.LinearSRGBColorSpace;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/* ── Contact shadow (bag space, under the feet) ──────────────────────── */

export const SHADOW_EXTENT: [number, number] = [1.05, 0.75]; // half extents of the plane in bag x / z

let shadowTex: THREE.DataTexture | undefined;
/** Footprint-shaped soft shadow: dark contact rim, a wide occlusion falloff, darker under the feet. */
export function contactShadowTexture(): THREE.DataTexture {
  if (shadowTex) return shadowTex;
  const W = 256, H = 168;
  const px = new Uint8Array(W * H * 4);
  const hx = 0.475, hz = 0.25, rr = 0.08;
  const feet = [[-0.41, -0.19], [0.41, -0.19], [-0.41, 0.19], [0.41, 0.19]];
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = ((i + 0.5) / W * 2 - 1) * SHADOW_EXTENT[0];
      const z = ((j + 0.5) / H * 2 - 1) * SHADOW_EXTENT[1];
      const qx = Math.abs(x) - (hx - rr), qz = Math.abs(z) - (hz - rr);
      const outside = Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
      const d = outside + Math.min(Math.max(qx, qz), 0) - rr;
      let a: number;
      if (d <= 0) a = 0.72 + 0.1 * Math.min(1, -d / 0.1);
      else a = 0.42 * Math.exp(-d / 0.012) + 0.22 * Math.exp(-d / 0.05) + 0.1 * Math.exp(-d / 0.13) + 0.04 * Math.exp(-d / 0.28);
      for (const [fx, fz] of feet) a += 0.22 * Math.exp(-((x - fx) ** 2 + (z - fz) ** 2) / (2 * 0.018 * 0.018));
      // Fade to nothing well before the plane's edge.
      const ex = 1 - Math.abs(x) / SHADOW_EXTENT[0], ez = 1 - Math.abs(z) / SHADOW_EXTENT[1];
      a *= Math.min(1, Math.max(0, Math.min(ex / 0.3, ez / 0.35)));
      const o = (j * W + i) * 4;
      px[o + 3] = Math.max(0, Math.min(255, Math.round(Math.min(0.85, a) * 255)));
    }
  const t = new THREE.DataTexture(px, W, H);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  shadowTex = t;
  return t;
}
