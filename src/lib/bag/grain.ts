/**
 * Procedural leather grain: height fields and the pixel maps derived from them.
 * Pure (no three, no DOM) so it runs in the texture worker and on the main thread alike.
 * Ported from Textures.swift via research/widget-port-spec.md §3; recipes beyond the
 * widget's nine (lizard, toile, wicker, tressage, felt, barenia) are derived here.
 */

/* ── 3.1 SplitMix64 (exact) ───────────────────────────────────────────── */
const MASK = (1n << 64n) - 1n;
export class SplitMix {
  private state: bigint;
  constructor(seed: number | bigint) {
    this.state = BigInt(seed) & MASK;
  }
  next(): bigint {
    this.state = (this.state + 0x9e3779b97f4a7c15n) & MASK;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK;
    return z ^ (z >> 31n);
  }
  /** [0, 1) with 53 bits. */
  unit(): number {
    return Number(this.next() >> 11n) / 9007199254740992;
  }
}

type Height = Float32Array;

/* ── 3.2 Height fields ────────────────────────────────────────────────── */

/** Tileable smooth value noise in 0…1 (smoothstep-interpolated lattice). */
export function valueNoise(size: number, cells: number, seed: number): Height {
  const rng = new SplitMix(seed);
  const lattice = new Float32Array(cells * cells);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rng.unit();
  const h = new Float32Array(size * size);
  const cs = size / cells;
  for (let y = 0; y < size; y++) {
    const fy = y / cs;
    const j0 = Math.trunc(fy) % cells, j1 = (j0 + 1) % cells;
    let ty = fy - Math.trunc(fy);
    ty = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < size; x++) {
      const fx = x / cs;
      const i0 = Math.trunc(fx) % cells, i1 = (i0 + 1) % cells;
      let tx = fx - Math.trunc(fx);
      tx = tx * tx * (3 - 2 * tx);
      const a = lattice[j0 * cells + i0], b = lattice[j0 * cells + i1];
      const c = lattice[j1 * cells + i0], d = lattice[j1 * cells + i1];
      const top = a + (b - a) * tx;
      h[y * size + x] = top + (c + (d - c) * tx - top) * ty;
    }
  }
  return h;
}

/** Worley noise: raised pebbles separated by creases (Togo-like). */
export function worleyPebbles(size: number, cells: number, seed: number, crease: number, dome: number, warp = 0): Height {
  const rng = new SplitMix(seed);
  const cs = size / cells;
  const px = new Float64Array(cells * cells), py = new Float64Array(cells * cells);
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      px[j * cells + i] = (i + 0.1 + rng.unit() * 0.8) * cs;
      py[j * cells + i] = (j + 0.1 + rng.unit() * 0.8) * cs;
    }
  const h = new Float32Array(size * size);
  const wx = valueNoise(size, 8, seed + 101);
  const wy = valueNoise(size, 8, seed + 202);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let qx = x + 0.5, qy = y + 0.5;
      if (warp > 0) {
        const i = y * size + x;
        qx += (wx[i] - 0.5) * cs * warp * 2;
        qy += (wy[i] - 0.5) * cs * warp * 2;
        qx = (qx + size) % size;
        qy = (qy + size) % size;
      }
      const ci = Math.min(cells - 1, Math.trunc(qx / cs)), cj = Math.min(cells - 1, Math.trunc(qy / cs));
      let f1 = Number.MAX_VALUE, f2 = f1;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          let ni = ci + di, nj = cj + dj, ox = 0, oy = 0;
          if (ni < 0) { ni += cells; ox = -size; } else if (ni >= cells) { ni -= cells; ox = size; }
          if (nj < 0) { nj += cells; oy = -size; } else if (nj >= cells) { nj -= cells; oy = size; }
          const ddx = qx - (px[nj * cells + ni] + ox), ddy = qy - (py[nj * cells + ni] + oy);
          const d = Math.sqrt(ddx * ddx + ddy * ddy);
          if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
        }
      const edge = Math.min(1, ((f2 - f1) / cs) * crease);
      const domeShape = 1 - dome * Math.min(1, (f1 / cs) * (f1 / cs));
      h[y * size + x] = Math.sqrt(edge) * domeShape;
    }
  return h;
}

const roundAway = (v: number) => (v < 0 ? -Math.round(-v) : Math.round(v));

/** Reptile belly scales: rows of irregular rectangular tiles, soft domes between creases. */
export function reptileScales(size: number, seed: number, rows: number, pores: boolean): Height {
  const rng = new SplitMix(seed);
  const S = size;
  let heights = Array.from({ length: rows }, () => 0.7 + rng.unit() * 0.6);
  const total = heights.reduce((s, v) => s + v, 0);
  heights = heights.map((v) => (v / total) * S);
  const points: [number, number][] = [];
  let y0 = 0;
  for (const rh of heights) {
    let x = rng.unit() * rh;
    const start = x;
    while (x < start + S - rh * 0.5) {
      const w = rh * (0.55 + rng.unit() * 1.1);
      const cy = y0 + rh * (0.5 + (rng.unit() - 0.5) * 0.3);
      if (w > rh * 1.25 && rng.unit() < 0.55) {
        const split = 0.35 + rng.unit() * 0.3;
        points.push([x + w * split * 0.5, cy + (rng.unit() - 0.5) * rh * 0.15]);
        points.push([x + w * (split + (1 - split) * 0.5), cy + (rng.unit() - 0.5) * rh * 0.15]);
      } else {
        points.push([x + w * 0.5 + (rng.unit() - 0.5) * w * 0.15, cy]);
      }
      x += w;
    }
    y0 += rh;
  }
  const pore = points.map(() => {
    const a = (rng.unit() - 0.5) * 0.4;
    const b = 0.15 + rng.unit() * 0.2;
    return [a, b] as [number, number];
  });
  const ptsX = new Float64Array(points.length), ptsY = new Float64Array(points.length);
  points.forEach(([x, y], k) => { ptsX[k] = x % S; ptsY[k] = y; });
  const warpA = valueNoise(size, 6, seed + 5), warpB = valueNoise(size, 6, seed + 9);
  const wrinkle = valueNoise(size, 64, seed + 3), fine = valueNoise(size, 160, seed + 13);
  const crease = (3.2 * S) / 256;
  const avgRow = S / rows;
  const rowLimit = avgRow * 2.2;
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let xi = 0; xi < size; xi++) {
      const i = y * size + xi;
      const qx = xi + (warpA[i] - 0.5) * 10, qy = y + (warpB[i] - 0.5) * 10;
      let f1 = Infinity, f2 = Infinity, best = 0;
      for (let k = 0; k < ptsX.length; k++) {
        let dy = qy - ptsY[k];
        dy -= S * roundAway(dy / S);
        if (Math.abs(dy) > rowLimit) continue;
        let dx = qx - ptsX[k];
        dx -= S * roundAway(dx / S);
        const ax = Math.abs(dx), ay = Math.abs(dy) * 1.15;
        const m = Math.cbrt(ax * ax * ax + ay * ay * ay);
        if (m < f1) { f2 = f1; f1 = m; best = k; } else if (m < f2) f2 = m;
      }
      const edge = (f2 - f1) * 0.5;
      const rise = Math.sqrt(Math.min(1, edge / crease));
      const top = 1 - Math.min(1, f1 / (avgRow * 0.7)) * 0.18;
      let v = rise * (0.8 + 0.2 * top);
      if (pores) {
        let dx = qx - ptsX[best], dy = qy - ptsY[best];
        dx -= S * roundAway(dx / S);
        dy -= S * roundAway(dy / S);
        const pd = Math.hypot(dx - pore[best][0] * avgRow, dy - pore[best][1] * avgRow);
        const r = (1.8 * S) / 256;
        if (pd < r) v -= 0.2 * (1 - pd / r);
      }
      v += wrinkle[i] * 0.05 + fine[i] * 0.025;
      h[i] = v;
    }
  return h;
}

/** Ostrich: sparse round quill bumps with a small dimple (count fixed at the 512 density). */
export function quills(size: number, seed: number): Height {
  const rng = new SplitMix(seed);
  const h = new Float32Array(size * size);
  // Smaller and a little denser than the widget's (follicles read ~3–4 mm on the hide).
  const count = 240;
  const radius = (5.2 * size) / 256;
  for (let q = 0; q < count; q++) {
    const cx = rng.unit() * size, cy = rng.unit() * size;
    const r = radius * (0.75 + rng.unit() * 0.5);
    const ri = Math.ceil(r) + 1;
    for (let oy = -ri; oy <= ri; oy++)
      for (let ox = -ri; ox <= ri; ox++) {
        const d = Math.sqrt(ox * ox + oy * oy) / r;
        if (!(d < 1)) continue;
        const x = (Math.trunc(cx) + ox + size) % size, y = (Math.trunc(cy) + oy + size) % size;
        let bump = Math.sqrt(1 - d * d);
        if (d < 0.22) bump -= 0.5 * (1 - d / 0.22);
        h[y * size + x] = Math.max(h[y * size + x], bump);
      }
  }
  return h;
}

/** Faint diagonal streaks (Epsom's pressed grain). */
export function streaks(size: number, seed: number): Height {
  const rng = new SplitMix(seed);
  const phases = [0, 1, 2, 3].map(() => rng.unit() * Math.PI * 2);
  const h = new Float32Array(size * size);
  const k = (2 * Math.PI) / size;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x + y) * k, v = (x - y) * k;
      const s = Math.sin(u * 24 + phases[0]) * 0.5 + Math.sin(v * 9 + phases[1]) * 0.3 + Math.sin(u * 41 + phases[2]) * 0.2;
      h[y * size + x] = s * 0.5 + 0.5;
    }
  return h;
}

/**
 * Woven height field. `threads` per tile in each direction; `over(i, j)` says whether the
 * warp (vertical) strand is on top at crossing (i, j). `gap` 0…0.5 is the dark gutter
 * between strands; `round` shapes the strand cross-section.
 */
function weave(size: number, threads: number, over: (i: number, j: number) => boolean, gap: number, round: number, seed: number, noise: number): Height {
  const n = valueNoise(size, Math.max(4, threads * 2), seed);
  const h = new Float32Array(size * size);
  const cell = size / threads;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const fx = x / cell, fy = y / cell;
      const i = Math.trunc(fx), j = Math.trunc(fy);
      const ux = fx - i, uy = fy - j;
      // Strand profiles across their width (0 at the gutter, 1 at the crown).
      const across = (u: number) => {
        const d = Math.abs(u - 0.5) * 2; // 0 centre, 1 edge
        const w = 1 - gap * 2;
        if (d > w) return 0;
        return Math.pow(1 - Math.pow(d / w, 2), round);
      };
      const warpOnTop = over(i % threads, j % threads);
      // Along-strand dip where it dives under the next crossing.
      const dive = (u: number) => 0.82 + 0.18 * Math.sin(u * Math.PI);
      const warp = across(ux) * dive(uy);
      const weft = across(uy) * dive(ux);
      const v = warpOnTop ? Math.max(warp, weft * 0.72) : Math.max(weft, warp * 0.72);
      h[y * size + x] = v + n[y * size + x] * noise;
    }
  return h;
}

/* ── 3.3 Recipes ──────────────────────────────────────────────────────── */

/** A height recipe = one generated map set. Several leathers share a recipe at different tiling. */
export type GrainRecipe =
  | "togo" | "epsom" | "clemence" | "swift" | "chevre" | "box"
  | "croc" | "alligator" | "ostrich" | "lizard"
  | "ostrich-smooth" | "toile" | "wicker" | "tressage" | "felt" | "sparkle";

const addH = (a: Height, b: Height, w: number) => {
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] + b[i] * w;
  return out;
};

export function heightFor(id: GrainRecipe, size: number): { h: Height; strength: number } {
  const k = size / 512; // keep slopes comparable at lower resolutions
  switch (id) {
    case "togo":
      return { h: addH(addH(worleyPebbles(size, 60, 11, 2.2, 0.45, 0.6), valueNoise(size, 128, 2), 0.12), valueNoise(size, Math.round(230 * k), 61), 0.05), strength: 5.2 * k };
    case "clemence":
      return { h: addH(addH(worleyPebbles(size, 38, 23, 1.4, 0.3, 0.8), valueNoise(size, 96, 4), 0.1), valueNoise(size, Math.round(230 * k), 62), 0.05), strength: 4 * k };
    case "epsom":
      return { h: addH(worleyPebbles(size, Math.round(128 * Math.max(k, 0.5)), 5, 3.2, 0.1, 0.15), streaks(size, 9), 0.3), strength: 4.4 * k };
    case "chevre":
      return { h: worleyPebbles(size, Math.round(92 * Math.max(k, 0.6)), 37, 3.0, 0.55, 0.5), strength: 5.2 * k };
    case "swift":
      return { h: addH(valueNoise(size, Math.round(192 * k), 31), valueNoise(size, 48, 8), 0.4), strength: 1.2 * k };
    case "box":
      return { h: valueNoise(size, 32, 12), strength: 0.3 * k };
    case "croc":
      return { h: reptileScales(size, 3, 7, true), strength: 6.4 * k };
    case "alligator":
      return { h: reptileScales(size, 11, 5, false), strength: 6.8 * k };
    case "lizard":
      // Small even scales: more rows, no pores; tiled tighter by the leather spec.
      return { h: reptileScales(size, 29, 12, false), strength: 5.0 * k };
    case "ostrich":
      return { h: addH(worleyPebbles(size, 104, 17, 1.6, 0.15, 0.4), quills(size, 41), 1.3), strength: 6 * k };
    case "ostrich-smooth":
      // Ostrich away from the crown: the fine pebble without quills (handles, flap, trim).
      return { h: worleyPebbles(size, 104, 17, 1.6, 0.15, 0.4), strength: 4 * k };
    case "toile": {
      // Twill canvas: 2/2 diagonal over-under.
      return { h: weave(size, 48, (i, j) => (i + j) % 4 < 2, 0.06, 0.6, 71, 0.12), strength: 3.2 * k };
    }
    case "wicker": {
      // Osier: plain weave of round rods, deep gutters.
      return { h: weave(size, 8, (i, j) => (i + j) % 2 === 0, 0.08, 0.45, 73, 0.08), strength: 9 * k };
    }
    case "tressage": {
      // Flat leather strips, basket weave, narrow gutters.
      return { h: weave(size, 6, (i, j) => (i + j) % 2 === 0, 0.03, 0.18, 79, 0.03), strength: 7 * k };
    }
    case "felt":
      return { h: addH(valueNoise(size, Math.round(256 * k), 83), valueNoise(size, 64, 84), 0.5), strength: 1.6 * k };
    case "sparkle": {
      // Pavé: tiny faceted stones, used as a metal normal map for diamond hardware.
      return { h: worleyPebbles(size, 24, 97, 3.5, 0.9, 0), strength: 9 * k };
    }
  }
}

/* ── 3.4 Height → pixels ─────────────────────────────────────────────── */

const byte = (v: number) => Math.max(0, Math.min(255, Math.trunc(v)));

export function normalPixels(h: Height, size: number, strength: number): Uint8Array {
  const px = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)], r = h[y * size + ((x + 1) % size)];
      const u = h[((y - 1 + size) % size) * size + x], d = h[((y + 1) % size) * size + x];
      let nx = (l - r) * strength, ny = (d - u) * strength, nz = 1;
      const L = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= L; ny /= L; nz /= L;
      const i = (y * size + x) * 4;
      px[i] = byte((nx * 0.5 + 0.5) * 255);
      px[i + 1] = byte((ny * 0.5 + 0.5) * 255);
      px[i + 2] = byte((nz * 0.5 + 0.5) * 255);
      px[i + 3] = 255;
    }
  return px;
}

/** Normalised height 0…255 in one byte per pixel. Roughness and AO are derived from it. */
export function levelBytes(h: Height): Uint8Array {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < h.length; i++) { const v = h[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const span = Math.max(1e-5, hi - lo);
  const out = new Uint8Array(h.length);
  for (let i = 0; i < h.length; i++) out[i] = Math.round(((h[i] - lo) / span) * 255);
  return out;
}

/** Raised tops polished, creases matte. Grey RGBA. `spread` 0.22 (0.06 for box). */
export function roughnessFromLevels(t: Uint8Array, base: number, spread: number): Uint8Array {
  const px = new Uint8Array(t.length * 4).fill(255);
  for (let i = 0; i < t.length; i++) {
    const r = Math.min(1, Math.max(0.05, base + (0.5 - t[i] / 255) * spread));
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = Math.trunc(r * 255);
  }
  return px;
}

/** Creases sit darker in ambient light. */
export function occlusionFromLevels(t: Uint8Array, depth: number): Uint8Array {
  const px = new Uint8Array(t.length * 4).fill(255);
  for (let i = 0; i < t.length; i++) {
    const s = 1 - t[i] / 255;
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = Math.trunc(Math.min(1, 1 - depth * s * s) * 255);
  }
  return px;
}

/** Faint large-scale colour variation (multiplied over the leather). */
export function mottlePixels(size = 256, amount = 0.035): Uint8Array {
  const a = valueNoise(size, 4, 91), b = valueNoise(size, 11, 92), c = valueNoise(size, 29, 93);
  const px = new Uint8Array(size * size * 4).fill(255);
  for (let i = 0; i < size * size; i++) {
    const n = a[i] * 0.55 + b[i] * 0.3 + c[i] * 0.15;
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = Math.trunc(Math.min(255, (1 - amount + amount * n) * 255));
  }
  return px;
}

export interface GrainPixels {
  recipe: GrainRecipe;
  size: number;
  normal: Uint8Array; // RGBA, image order (row 0 = top)
  level: Uint8Array;  // one byte per pixel
}

export function generateGrain(recipe: GrainRecipe, size: number): GrainPixels {
  const { h, strength } = heightFor(recipe, size);
  return { recipe, size, normal: normalPixels(h, size, strength), level: levelBytes(h) };
}
