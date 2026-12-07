/**
 * BirkinConfig → everything the renderer needs: surfaces per part, colours, zone shading,
 * hardware, and shape parameters. Pure data; no three.
 */
import { getColour, getHardware, getLeather, getSize, getStitching } from "@/lib/catalogue";
import type { BirkinConfig, TextureKind } from "@/lib/types";
import type { GrainRecipe } from "./grain";

export type RGB = [number, number, number];

export const hexRGB = (hex: string | undefined | null, fallback: RGB = [0.5, 0.5, 0.5]): RGB => {
  if (!hex) return fallback;
  const h = hex.replace("#", "");
  if (h.length !== 6) return fallback;
  const n = parseInt(h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const mix = (a: RGB, b: RGB, f: number): RGB => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
export const WHITE: RGB = [1, 1, 1];
export const BLACK: RGB = [0, 0, 0];
const luminance = (c: RGB) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

function rotateHue(c: RGB, deg: number): RGB {
  const [r, g, b] = c;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  const d = max - min;
  if (d < 1e-4) return c;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = ((h * 60 + deg) % 360 + 360) % 360 / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const hue = (t: number) => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [hue(h + 1 / 3), hue(h), hue(h - 1 / 3)];
}

/* ── Surfaces: grain recipe + shading per leather texture ──────────────── */

export interface Surface {
  recipe: GrainRecipe;
  tiling: number;        // repeats per scene unit (30 cm)
  roughness: number;     // baked into the roughness map
  spread: number;        // roughness variation, tops vs creases
  aoDepth: number;
  clearcoat: number;
  clearcoatRoughness: number;
  normal: number;        // normalScale
  mottle: number;        // 0…1 multiplier on the colour variation strength
  sheen?: number;
}

const S = (recipe: GrainRecipe, roughness: number, clearcoat: number, normal: number, tiling: number, extra: Partial<Surface> = {}): Surface => ({
  recipe, tiling, roughness, clearcoat, normal,
  spread: recipe === "box" ? 0.06 : 0.22,
  aoDepth: recipe === "croc" || recipe === "alligator" || recipe === "lizard" ? 0.5 : recipe === "box" || recipe === "swift" ? 0.06 : 0.16,
  clearcoatRoughness: 0.12,
  mottle: 1,
  ...extra,
});

/** The widget's nine, exact; the rest derived. */
export const SURFACES: Record<TextureKind | "wicker" | "tressage" | "felt" | "ostrich-smooth", Surface> = {
  togo: S("togo", 0.84, 0, 0.5, 3.2),
  epsom: S("epsom", 0.72, 0, 0.36, 4.5),
  clemence: S("clemence", 0.88, 0, 0.42, 2.6),
  swift: S("swift", 0.62, 0.08, 0.12, 8),
  chevre: S("chevre", 0.66, 0, 0.45, 4.5),
  box: S("box", 0.36, 0.5, 0.04, 8),
  croc: S("croc", 0.3, 0.55, 0.75, 2.6),
  alligator: S("alligator", 0.6, 0.08, 0.8, 1.9),
  ostrich: S("ostrich", 0.72, 0, 0.42, 2.4),
  // Derived
  lizard: S("lizard", 0.42, 0.3, 0.55, 6.5, { aoDepth: 0.35 }),
  barenia: S("swift", 0.5, 0.18, 0.16, 5, { mottle: 2.6, spread: 0.3 }),
  evercolor: S("clemence", 0.84, 0, 0.34, 3.8),
  novillo: S("togo", 0.86, 0, 0.36, 3),
  fjord: S("clemence", 0.9, 0, 0.5, 2),
  vache: S("swift", 0.55, 0.06, 0.1, 6, { mottle: 1.8 }),
  toile: S("toile", 0.92, 0, 0.55, 2.2, { aoDepth: 0.28, mottle: 0.6 }),
  wicker: S("wicker", 0.7, 0.05, 1, 2.6, { aoDepth: 0.65, spread: 0.3 }),
  tressage: S("tressage", 0.6, 0.06, 0.8, 2.2, { aoDepth: 0.4 }),
  "ostrich-smooth": S("ostrich-smooth", 0.7, 0, 0.35, 2.4),
  felt: S("felt", 0.98, 0, 0.35, 5, { aoDepth: 0.1, spread: 0.08 }),
};

export interface PartLook { surface: Surface; color: RGB }

export interface Shape {
  sx: number; sy: number; sz: number;  // body scale vs Birkin 30
  handleRise: number;                  // multiplier on handle height above its base
  handleRadius: number;
  cornerN: number;                     // superellipse exponent of the body section
  seamRadius: number;
  bevel: number;                       // cut-piece edge chamfer
  hw: [number, number, number];        // hardware counter-scale (local, per axis)
}

export interface Appearance {
  body: PartLook;
  trim: PartLook;
  flap: PartLook;
  handles: PartLook;
  interior: RGB;
  flapInterior: RGB;
  edge: RGB;
  thread: RGB;
  metal: { color: RGB; roughness: number; metalness: number; sparkle: boolean };
  hideHardware: boolean;
  /** 0 none, 1 vertical gradient (A→B by bag-space y), 2 gussets in B, 3 colour blocks A|B. */
  zone: { mode: 0 | 1 | 2 | 3; b: RGB; range: [number, number]; allParts: boolean };
  shape: Shape;
  /** Recipes this look needs, for prefetching. */
  recipes: GrainRecipe[];
}

const FAUVE: RGB = hexRGB("#A8703C");
const OSIER: RGB = hexRGB("#B48A57");

function surfaceFor(kind: TextureKind | undefined, finish: string | undefined): Surface {
  const base = SURFACES[kind ?? "togo"] ?? SURFACES.togo;
  if (!finish) return base;
  if (finish === "shiny") return { ...base, roughness: Math.min(base.roughness, 0.26), clearcoat: Math.max(base.clearcoat, 0.75), clearcoatRoughness: 0.06 };
  if (finish === "matte") return { ...base, roughness: Math.max(base.roughness, 0.62), clearcoat: 0.04, clearcoatRoughness: 0.4 };
  return base;
}

function brightenMetal(c: RGB): RGB {
  const max = Math.max(...c);
  const f = 1 + 0.25 * Math.min(1, Math.max(0, (max - 0.55) / 0.2));
  return [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)];
}

function shapeFor(config: BirkinConfig, sellier: boolean): Shape {
  const size = getSize(config.size);
  const w = size?.widthCm ?? 42, h = size?.heightCm ?? 30, d = size?.depthCm ?? 22;
  const sx = w / 30, sy = h / 22, sz = d / 16;
  const hac = config.size.startsWith("hac") || config.model.startsWith("hac");
  const shoulder = config.size.startsWith("shoulder") || config.model.includes("shoulder");
  const g = Math.cbrt(sx * sy * sz);
  const hwS = Math.sqrt(g);
  return {
    sx, sy, sz,
    handleRise: shoulder ? 2.5 : hac ? 1.32 : 1,
    handleRadius: shoulder ? 0.017 : 0.023,
    cornerN: sellier ? 26 : 14,
    seamRadius: sellier ? 0.0058 : 0.0035,
    bevel: sellier ? 0.0022 : 0.005,
    hw: [hwS / sx, hwS / sy, hwS / sz],
  };
}

export function appearanceFor(config: BirkinConfig): Appearance {
  const leather = getLeather(config.leather);
  const model = config.model;
  const pattern = config.pattern;
  const finish = config.finish ?? (config.leather.includes("shiny") ? "shiny" : config.leather.includes("matte") ? "matte" : undefined);
  const A: RGB = hexRGB(getColour(config.colour)?.hex, [0.95, 0.8, 0.82]);
  const second = getColour(config.secondaryColour);
  const B: RGB | undefined = second ? hexRGB(second.hex) : undefined;

  const sellier = model === "sellier" || model === "faubourg";
  let kind: TextureKind = leather?.texture ?? "togo";
  // Model-implied leathers.
  if (model === "himalaya") kind = "croc";
  if (model === "ombre-lizard" && leather?.category !== "exotic") kind = "lizard";
  if (model === "so-black" && leather?.category !== "exotic") kind = "box";
  if (model === "vibrato" && leather?.category !== "exotic") kind = "swift";
  const himalaya = config.leather === "himalaya-niloticus" || model === "himalaya" || pattern === "himalaya-gradient" || config.colour === "himalaya";
  const bodySurface = surfaceFor(kind, himalaya ? "matte" : finish);

  let body: PartLook = { surface: bodySurface, color: A };
  let trim: PartLook = { surface: { ...bodySurface }, color: A };
  let flap: PartLook = { surface: { ...bodySurface }, color: A };
  let handles: PartLook = { surface: { ...bodySurface }, color: A };
  let interior: RGB = mix(mix(A, [0.42, 0.38, 0.4], 0.5), BLACK, 0.3);
  let flapInterior: RGB = mix([0.36, 0.33, 0.34], A, 0.12);
  let edge: RGB = mix(A, BLACK, 0.18);
  let zone: Appearance["zone"] = { mode: 0, b: A, range: [0, 1], allParts: false };
  let hideHardware = false;

  const smoothTrim = (c: RGB): PartLook => ({ surface: SURFACES.swift, color: c });
  const canvasTrimColour = () => B ?? (luminance(A) > 0.45 ? FAUVE : mix(A, BLACK, 0.25));

  if (kind === "ostrich") {
    // Quills live on the crown of the hide: the body panels. Handles, flap and trim are cut from smoother skin.
    const smooth = SURFACES["ostrich-smooth"];
    trim = { surface: smooth, color: A }; flap = { surface: smooth, color: A }; handles = { surface: smooth, color: A };
  }

  // Canvas / felt / wicker bodies with leather trim.
  const isCargo = model === "cargo" || pattern === "cargo";
  const isToile = kind === "toile" || model === "toile-leather" || pattern === "toile-leather" || model === "fray-fray" || pattern === "fray-fray" || isCargo;
  const isPicnic = model === "picnic" || pattern === "picnic-wicker" || config.leather === "osier-wicker";
  const isFelt = config.leather === "felt-feutre" || model === "felt-feutre";
  if (isPicnic) {
    body = { surface: SURFACES.wicker, color: OSIER };
    const leatherColour = config.leather === "osier-wicker" ? B ?? A : A;
    trim = smoothTrim(leatherColour);
    flap = smoothTrim(leatherColour);
    handles = smoothTrim(leatherColour);
    edge = mix(leatherColour, BLACK, 0.18);
    interior = mix(OSIER, BLACK, 0.35);
  } else if (isFelt) {
    body = { surface: SURFACES.felt, color: A };
    const t = canvasTrimColour();
    trim = smoothTrim(t); flap = smoothTrim(t); handles = smoothTrim(t);
    edge = mix(t, BLACK, 0.18);
  } else if (isToile) {
    body = { surface: SURFACES.toile, color: A };
    if (isCargo) {
      trim = { surface: SURFACES.toile, color: A };
      flap = { surface: SURFACES.toile, color: A };
      handles = { surface: SURFACES.vache, color: mix(A, BLACK, 0.12) };
      edge = mix(A, BLACK, 0.3);
    } else {
      const t = canvasTrimColour();
      trim = { surface: SURFACES.vache, color: t };
      flap = { surface: SURFACES.vache, color: t };
      handles = { surface: SURFACES.vache, color: t };
      edge = mix(t, BLACK, 0.2);
    }
    interior = mix(A, BLACK, 0.2);
  } else if (model === "tressage" || pattern === "tressage") {
    body = { surface: SURFACES.tressage, color: A };
    trim = smoothTrim(A); flap = smoothTrim(A); handles = smoothTrim(A);
  }

  // Colour patterns.
  if (himalaya) {
    const base: RGB = [0.46, 0.45, 0.44], top: RGB = [0.96, 0.95, 0.92];
    body.color = trim.color = flap.color = handles.color = base;
    zone = { mode: 1, b: top, range: [0.06, 0.66], allParts: true };
    interior = [0.82, 0.8, 0.77];
    flapInterior = [0.86, 0.84, 0.8];
    edge = [0.6, 0.59, 0.57];
  } else if (pattern === "ombre" || model === "ombre-lizard") {
    zone = { mode: 1, b: B ?? mix(A, WHITE, 0.6), range: [0.02, 0.78], allParts: true };
  } else if (pattern === "bi-color" || model === "bi-tri-color-special-order-hss") {
    const b = B ?? (luminance(A) > 0.5 ? mix(A, BLACK, 0.55) : mix(A, WHITE, 0.6));
    zone = { mode: 2, b, range: [0, 1], allParts: false };
    trim.color = b; flap.color = b; handles.color = b;
  } else if (pattern === "tri-color") {
    const b = B ?? (luminance(A) > 0.5 ? mix(A, BLACK, 0.55) : mix(A, WHITE, 0.6));
    const c = luminance(b) > 0.5 ? mix(b, BLACK, 0.55) : mix(b, WHITE, 0.62);
    zone = { mode: 2, b, range: [0, 1], allParts: false };
    flap.color = b; trim.color = c; handles.color = c; edge = mix(c, BLACK, 0.18);
  } else if (pattern === "casaque" || model === "casaque") {
    const b = B ?? rotateHue(A, 150);
    zone = { mode: 3, b, range: [0, 1], allParts: false };
    flap.color = b; trim.color = A; handles.color = b;
  } else if (pattern === "colormatic" || model === "colormatic") {
    const b = B ?? rotateHue(A, 120);
    zone = { mode: 2, b, range: [0, 1], allParts: false };
    flap.color = rotateHue(A, 240); trim.color = b; handles.color = rotateHue(A, 60);
    edge = mix(rotateHue(A, 240), BLACK, 0.2);
  } else if (model === "club") {
    const b = B ?? (luminance(A) > 0.5 ? mix(A, BLACK, 0.6) : [0.95, 0.93, 0.88]);
    handles.color = b; edge = b;
  }

  if (pattern === "verso" || model === "verso") {
    const v = B ?? rotateHue(A, 180);
    interior = mix(v, BLACK, 0.12);
    flapInterior = v;
  }
  if (pattern === "touch" || model === "touch" || model === "lizard-touch") {
    const exotic = model === "lizard-touch" ? SURFACES.lizard : surfaceFor("croc", "shiny");
    const c = B ?? A;
    flap = { surface: exotic, color: c };
    handles = { surface: exotic, color: c };
  }
  if (pattern === "shadow" || model === "shadow") hideHardware = true;
  if (model === "fray-fray" || pattern === "fray-fray") edge = hexRGB("#EDE4CF");

  // Hardware.
  const hwId = model === "so-black" ? "so-black" : config.hardware;
  const hw = getHardware(hwId);
  let metalColor = brightenMetal(hexRGB(hw?.hex, [0.79, 0.65, 0.36]));
  let metalRough = hw?.roughness ?? 0.25;
  let metalness = 1;
  const sparkle = hwId.startsWith("diamond");
  if (sparkle) metalRough = 0.07;
  if (hwId === "so-black") { metalColor = [0.07, 0.07, 0.075]; metalRough = 0.42; }
  if (hwId === "lizard-hardware") { metalness = 0.15; metalRough = 0.5; metalColor = hexRGB(hw?.hex); }
  if (hwId === "ruthenium") metalColor = [0.3, 0.31, 0.33];

  // Thread.
  const st = getStitching(config.stitching);
  let thread: RGB;
  if (config.stitching === "tonal" || !st) thread = himalaya ? [0.9, 0.89, 0.86] : mix(A, WHITE, 0.12 + 0.26 * Math.min(1, luminance(A) * 2.2));
  else if (config.stitching === "contrast-color") thread = B ?? (luminance(A) > 0.5 ? [0.13, 0.12, 0.12] : [0.95, 0.93, 0.88]);
  else thread = hexRGB(st.hex, [0.95, 0.93, 0.88]);

  const shape = shapeFor(config, sellier);
  const recipes = Array.from(new Set<GrainRecipe>([body.surface.recipe, trim.surface.recipe, flap.surface.recipe, handles.surface.recipe, "chevre", ...(sparkle ? (["sparkle"] as GrainRecipe[]) : [])]));
  return {
    body, trim, flap, handles, interior, flapInterior, edge, thread,
    metal: { color: metalColor, roughness: metalRough, metalness, sparkle },
    hideHardware, zone, shape, recipes,
  };
}

/** Key for things that need the rig rebuilt (geometry). */
export const shapeKey = (s: Shape) => [s.sx, s.sy, s.sz, s.handleRise, s.handleRadius, s.cornerN, s.seamRadius, s.bevel].map((v) => v.toFixed(3)).join("|");
