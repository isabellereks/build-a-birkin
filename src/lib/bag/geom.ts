/**
 * Mesh toolkit, ported from Mesh.swift via research/widget-port-spec.md §2.
 * Raw meshes are arrays of tuples; `toGeometry` makes a BufferGeometry with one group per element.
 */
import * as THREE from "three";

export type V2 = [number, number];
export type V3 = [number, number, number];

/* ── math ─────────────────────────────────────────────────────────────── */
export const spow = (v: number, e: number) => (v < 0 ? -Math.pow(-v, e) : Math.pow(v, e));
export function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: V3): V3 => {
  const l = len(a);
  return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
};
const lerp2 = (a: V2, b: V2, f: number): V2 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
const dist2 = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export interface RawMesh { pos: V3[]; nrm: V3[]; uv: V2[]; elements: number[][] }

/* ── Section ─────────────────────────────────────────────────────────── */
export interface Section { y: number; w: number; d: number; n: number; pinch: number; bulge: number }
export const sec = (y: number, w: number, d: number, n = 5, pinch = 0, bulge = 0): Section => ({ y, w, d, n, pinch, bulge });

export function sectionPoint(s: Section, t: number): V2 {
  const e = 2 / s.n;
  return [(s.w / 2) * spow(Math.cos(t), e), (s.d / 2) * spow(Math.sin(t), e)];
}

export function pinched(s: Section, p: V2): V2 {
  const x = p[0];
  let y = p[1];
  if (s.bulge > 0) {
    const across = Math.min(1, Math.abs(x) / (s.w / 2));
    const facing = Math.min(1, Math.abs(y) / (s.d / 2));
    y += (y < 0 ? -1 : 1) * s.bulge * (1 - Math.pow(across, 4)) * smoothstep(0.5, 0.9, facing);
  }
  if (!(s.pinch > 0)) return [x, y];
  const zf = Math.min(1, Math.abs(y) / (s.d / 2));
  const fold = Math.pow(Math.max(0, 1 - zf * zf), 1.5);
  return [x * (1 - s.pinch * fold), y];
}

/* ── helpers ─────────────────────────────────────────────────────────── */
export function orientOutward(idx: number[], pos: V3[], outward: (p: V3) => V3) {
  for (let t = 0; t < idx.length; t += 3) {
    const a = pos[idx[t]], b = pos[idx[t + 1]], c = pos[idx[t + 2]];
    const centroid: V3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    if (dot(cross(sub(b, a), sub(c, a)), outward(centroid)) < 0) {
      const tmp = idx[t + 1];
      idx[t + 1] = idx[t + 2];
      idx[t + 2] = tmp;
    }
  }
}

export function orientByNormals(idx: number[], pos: V3[], nrm: V3[]) {
  for (let t = 0; t < idx.length; t += 3) {
    const ia = idx[t], ib = idx[t + 1], ic = idx[t + 2];
    const face = cross(sub(pos[ib], pos[ia]), sub(pos[ic], pos[ia]));
    if (dot(face, add(add(nrm[ia], nrm[ib]), nrm[ic])) < 0) {
      idx[t + 1] = ic;
      idx[t + 2] = ib;
    }
  }
}

/** Area-weighted smooth normals, welded across seams by position. */
export function smoothNormals(pos: V3[], idx: number[]): V3[] {
  const acc: V3[] = pos.map(() => [0, 0, 0]);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const n = cross(sub(pos[b], pos[a]), sub(pos[c], pos[a]));
    for (const i of [a, b, c]) { acc[i][0] += n[0]; acc[i][1] += n[1]; acc[i][2] += n[2]; }
  }
  // Numeric weld key (|coord| < 2 units → 80001 buckets per axis; product < 2^53).
  const B = 80001, H = 40000;
  const key = (p: V3) => ((Math.round(p[0] * 20000) + H) * B + (Math.round(p[1] * 20000) + H)) * B + (Math.round(p[2] * 20000) + H);
  const welded = new Map<number, V3>();
  pos.forEach((p, i) => {
    const k = key(p);
    const w = welded.get(k) ?? [0, 0, 0];
    welded.set(k, [w[0] + acc[i][0], w[1] + acc[i][1], w[2] + acc[i][2]]);
  });
  return pos.map((p) => {
    const n = welded.get(key(p)) ?? [0, 0, 0];
    return len(n) > 1e-9 ? normalize(n) : [0, 1, 0];
  });
}

function resample(pts: V2[], segments: number) {
  const dense = pts.length - 1;
  const lengths = [0];
  for (let i = 1; i <= dense; i++) lengths.push(lengths[i - 1] + dist2(pts[i], pts[i - 1]));
  const perimeter = lengths[dense];
  const out: { p: V2; target: number }[] = [];
  let j = 0;
  for (let c = 0; c <= segments; c++) {
    const target = (c / segments) * perimeter;
    while (j < dense - 1 && lengths[j + 1] < target) j++;
    const span = Math.max(1e-6, lengths[j + 1] - lengths[j]);
    const f = Math.min(1, Math.max(0, (target - lengths[j]) / span));
    out.push({ p: lerp2(pts[j], pts[j + 1], f), target });
  }
  return { out, lengths };
}

/* ── loft (clochette bell) ───────────────────────────────────────────── */
export function loft(sections: Section[], segments: number, uvScale = 1): RawMesh {
  const pos: V3[] = [], uv: V2[] = [];
  const cols = segments + 1;
  for (const s of sections) {
    const dense = 720;
    const ringPts: V2[] = [];
    for (let i = 0; i <= dense; i++) ringPts.push(pinched(s, sectionPoint(s, (i / dense) * 2 * Math.PI)));
    for (const { p, target } of resample(ringPts, segments).out) {
      pos.push([p[0], s.y, p[1]]);
      uv.push([target * uvScale, s.y * uvScale]);
    }
  }
  const side: number[] = [];
  for (let r = 0; r < sections.length - 1; r++)
    for (let c = 0; c < segments; c++) {
      const a = r * cols + c, b = a + 1, c2 = a + cols, d = c2 + 1;
      side.push(a, b, c2, b, d, c2);
    }
  orientOutward(side, pos, (p) => [p[0], 0, p[2]]);
  const nrm = smoothNormals(pos, side);
  const cap = (ringIdx: number, up: number) => {
    const s = sections[ringIdx];
    const center = pos.length;
    pos.push([0, s.y, 0]); nrm.push([0, up, 0]); uv.push([0, 0]);
    const start = pos.length;
    for (let c = 0; c <= segments; c++) {
      const p = pos[ringIdx * cols + c];
      pos.push([p[0], p[1], p[2]]); nrm.push([0, up, 0]); uv.push([p[0] * uvScale, p[2] * uvScale]);
    }
    const idx: number[] = [];
    for (let c = 0; c < segments; c++) idx.push(center, start + c, start + c + 1);
    orientOutward(idx, pos, () => [0, up, 0]);
    return idx;
  };
  const bottom = cap(0, -1);
  const top = cap(sections.length - 1, 1);
  return { pos, nrm, uv, elements: [[...side, ...bottom], top] };
}

/* ── ring (exactly closed; U from the middle of the front panel) ─────── */
export function ring(s: Section, segments: number): { p: V2; u: number }[] {
  const dense = 720;
  const pts: V2[] = [];
  for (let i = 0; i <= dense; i++) pts.push(i === dense ? pts[0] : pinched(s, sectionPoint(s, (i / dense) * 2 * Math.PI)));
  const { out, lengths } = resample(pts, segments);
  const frontMid = lengths[dense / 4];
  return out.map(({ p, target }) => ({ p, u: target - frontMid }));
}

export function panelU(x: number, z: number, halfWidth: number): number {
  const D = 0.3, W = 0.5;
  const front = D + W - x;
  const back = 3 * D + 2 * W + x + W;
  const panel = z >= 0 ? front : back;
  let side: number;
  if (x >= 0) side = z >= 0 ? z : 4 * D + 4 * W + z;
  else side = 2 * D + 2 * W - z;
  const t = Math.min(1, Math.max(0, (Math.abs(x) / Math.max(1e-4, halfWidth) - 0.8) / 0.17));
  const w = t * t * (3 - 2 * t);
  return panel + (side - panel) * w;
}

/* ── bag body: shell + rim + lining + floors ─────────────────────────── */
export function bagBodyMesh(sections: Section[], segments: number, inset: number, liningFrom: number, relief?: (p: V3) => V3): RawMesh {
  const cols = segments + 1;
  const pos: V3[] = [], uv: V2[] = [];
  const addRings = (list: Section[]) => {
    const start = pos.length;
    for (const s of list)
      for (const { p } of ring(s, segments)) {
        pos.push([p[0], s.y, p[1]]);
        uv.push([panelU(p[0], p[1], s.w / 2), s.y]);
      }
    return start;
  };
  const grid = (start: number, rows: number) => {
    const idx: number[] = [];
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < segments; c++) {
        const a = start + r * cols + c, b = a + 1, c2 = a + cols, d = c2 + 1;
        idx.push(a, b, c2, b, d, c2);
      }
    return idx;
  };
  const outerStart = addRings(sections);
  if (relief) for (let i = outerStart; i < pos.length; i++) pos[i] = relief(pos[i]);
  const outer = grid(outerStart, sections.length);
  orientOutward(outer, pos, (p) => [p[0], 0, p[2]]);

  const lining = sections.filter((s) => s.y >= liningFrom - 1e-6).map((s) => sec(s.y, s.w - 2 * inset, s.d - 2 * inset, s.n, s.pinch, 0));
  const liningStart = addRings(lining);
  const inner = grid(liningStart, lining.length);
  orientOutward(inner, pos, (p) => [-p[0], 0, -p[2]]);

  const nrm: V3[] = pos.map(() => [0, 1, 0]);
  const outerN = smoothNormals(pos, outer);
  const innerN = smoothNormals(pos, inner);
  for (let i = outerStart; i < liningStart; i++) nrm[i] = outerN[i];
  for (let i = liningStart; i < pos.length; i++) nrm[i] = innerN[i];

  const copyRing = (start: number, normal: V3) => {
    const s = pos.length;
    for (let c = 0; c <= segments; c++) {
      const p = pos[start + c];
      pos.push([p[0], p[1], p[2]]); uv.push([p[0], p[2]]); nrm.push(normal);
    }
    return s;
  };
  const fan = (ringStart: number, normal: V3) => {
    const center = pos.length;
    pos.push([0, pos[ringStart][1], 0]); uv.push([0, 0]); nrm.push(normal);
    const idx: number[] = [];
    for (let c = 0; c < segments; c++) idx.push(center, ringStart + c, ringStart + c + 1);
    orientOutward(idx, pos, () => normal);
    return idx;
  };
  const bottom = fan(copyRing(outerStart, [0, -1, 0]), [0, -1, 0]);
  const rimOuter = copyRing(outerStart + (sections.length - 1) * cols, [0, 1, 0]);
  const rimInner = copyRing(liningStart + (lining.length - 1) * cols, [0, 1, 0]);
  const rim: number[] = [];
  for (let c = 0; c < segments; c++) {
    const a = rimOuter + c, b = a + 1, i = rimInner + c, j = i + 1;
    rim.push(a, b, i, b, j, i);
  }
  orientOutward(rim, pos, () => [0, 1, 0]);
  const floor = fan(copyRing(liningStart, [0, 1, 0]), [0, 1, 0]);
  return { pos, nrm, uv, elements: [[...outer, ...bottom], [...rim, ...inner, ...floor]] };
}

/* ── saddle stitches ─────────────────────────────────────────────────── */
export interface StitchOpts { spacing?: number; length?: number; width?: number; height?: number; slant?: number; count?: number }
export function stitchesMesh(path: V3[], normals: V3[], o: StitchOpts = {}): RawMesh {
  const spacing = o.spacing ?? 0.013, length = o.length ?? 0.0105, width = o.width ?? 0.0038;
  const height = o.height ?? 0.003, slant = o.slant ?? 0.4;
  const pos: V3[] = [], nrm: V3[] = [], idx: number[] = [];
  const lengths = [0];
  for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1] + len(sub(path[i], path[i - 1])));
  const total = lengths[lengths.length - 1] ?? 0;
  const count = o.count ?? Math.max(1, Math.trunc(total / spacing));
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const target = ((k + 0.5) * total) / count;
    while (seg < path.length - 2 && lengths[seg + 1] < target) seg++;
    const span = Math.max(1e-6, lengths[seg + 1] - lengths[seg]);
    const f = (target - lengths[seg]) / span;
    const p = add(path[seg], mul(sub(path[seg + 1], path[seg]), f));
    const n = normalize(add(normals[seg], mul(sub(normals[seg + 1], normals[seg]), f)));
    let t = normalize(sub(path[seg + 1], path[seg]));
    t = normalize(sub(t, mul(n, dot(t, n))));
    const b = cross(n, t);
    const d = add(mul(t, Math.cos(slant)), mul(b, Math.sin(slant)));
    const side = cross(n, d);
    const base = pos.length;
    const halfD = mul(d, length / 2), halfS = mul(side, width / 2), top = mul(n, height);
    const points: V3[] = [sub(p, halfD), sub(p, halfS), add(p, halfD), add(p, halfS), add(p, top)];
    const dirs: V3[] = [mul(d, -1), mul(side, -1), d, side, n];
    points.forEach((q, i) => { pos.push(q); nrm.push(normalize(add(mul(n, 0.6), dirs[i]))); });
    const b1 = base + 1, b2 = base + 2, b3 = base + 3, b4 = base + 4;
    const tri = [base, b1, b4, b1, b2, b4, b2, b3, b4, b3, base, b4];
    orientByNormals(tri, pos, nrm);
    for (const v of tri) idx.push(v);
  }
  return { pos, nrm, uv: pos.map(() => [0, 0] as V2), elements: [idx] };
}

/* ── swept tube ──────────────────────────────────────────────────────── */
export function tubeMesh(path: V3[], radius: number, sides: number, uvScale = 1): RawMesh {
  const pos: V3[] = [], nrm: V3[] = [], uv: V2[] = [];
  const n = path.length;
  const tangents: V3[] = [];
  for (let i = 0; i < n; i++) tangents.push(normalize(sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)])));
  let normal = normalize(cross(tangents[0], Math.abs(tangents[0][2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  let length = 0;
  for (let i = 0; i < n; i++) {
    const t = tangents[i];
    normal = normalize(sub(normal, mul(t, dot(normal, t))));
    const binormal = cross(t, normal);
    if (i > 0) length += len(sub(path[i], path[i - 1]));
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * 2 * Math.PI;
      const dir = add(mul(normal, Math.cos(a)), mul(binormal, Math.sin(a)));
      pos.push(add(path[i], mul(dir, radius)));
      nrm.push(dir);
      uv.push([length * uvScale, (k / sides) * radius * 6.3 * uvScale]);
    }
  }
  const idx: number[] = [];
  const cols = sides + 1;
  for (let i = 0; i < n - 1; i++)
    for (let k = 0; k < sides; k++) {
      const a = i * cols + k, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  orientByNormals(idx, pos, nrm);
  return { pos, nrm, uv, elements: [idx] };
}

/* ── ribbon (flat strap along a curve) ───────────────────────────────── */
export function ribbon(outer: V3[], inner: V3[], height: number, outward: V3): RawMesh {
  const verts: V3[] = [], norms: V3[] = [], idx: number[] = [];
  const h = height / 2, up: V3 = [0, 1, 0];
  const strip = (a: V3[], b: V3[], normal: (i: number) => V3) => {
    const base = verts.length;
    a.forEach((_, i) => { verts.push(a[i], b[i]); norms.push(normal(i), normal(i)); });
    for (let i = 0; i < a.length - 1; i++) {
      const k = base + i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  };
  const faceNormal = (i: number): V3 => {
    const j = Math.min(i + 1, outer.length - 1), k = Math.max(i - 1, 0);
    let nn = normalize(cross(sub(outer[j], outer[k]), up));
    if (dot(nn, outward) < 0) nn = mul(nn, -1);
    return nn;
  };
  const top = outer.map((p) => add(p, mul(up, h))), bottom = outer.map((p) => sub(p, mul(up, h)));
  const itop = inner.map((p) => add(p, mul(up, h))), ibottom = inner.map((p) => sub(p, mul(up, h)));
  strip(top, bottom, faceNormal);
  strip(itop, top, () => up);
  strip(bottom, ibottom, () => [0, -1, 0]);
  strip(ibottom, itop, (i) => mul(faceNormal(i), -1));
  return { pos: verts, nrm: norms, uv: verts.map(() => [0, 0] as V2), elements: [idx] };
}

/* ── BufferGeometry conversion, morphing, cut pieces ─────────────────── */
function flat3(list: V3[]) {
  const out = new Float32Array(list.length * 3);
  for (let i = 0; i < list.length; i++) { out[i * 3] = list[i][0]; out[i * 3 + 1] = list[i][1]; out[i * 3 + 2] = list[i][2]; }
  return out;
}

export function toGeometry(m: RawMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(flat3(m.pos), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(flat3(m.nrm), 3));
  const uv = new Float32Array(m.uv.length * 2);
  for (let i = 0; i < m.uv.length; i++) { uv[i * 2] = m.uv[i][0]; uv[i * 2 + 1] = m.uv[i][1]; }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  const total = m.elements.reduce((s, e) => s + e.length, 0);
  const index = m.pos.length > 65535 ? new Uint32Array(total) : new Uint16Array(total);
  let start = 0;
  m.elements.forEach((el, i) => {
    for (let k = 0; k < el.length; k++) index[start + k] = el[k];
    g.addGroup(start, el.length, i);
    start += el.length;
  });
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  return g;
}

export function blendedGeometry(a: RawMesh, b: RawMesh, c?: RawMesh): THREE.BufferGeometry {
  const g = toGeometry(a);
  const delta = (m: RawMesh, key: "pos" | "nrm") => {
    const out = new Float32Array(a[key].length * 3);
    for (let i = 0; i < a[key].length; i++)
      for (let k = 0; k < 3; k++) out[i * 3 + k] = m[key][i][k] - a[key][i][k];
    return new THREE.BufferAttribute(out, 3);
  };
  const targets = c ? [b, c] : [b];
  g.morphTargetsRelative = true;
  g.morphAttributes.position = targets.map((m) => delta(m, "pos"));
  g.morphAttributes.normal = targets.map((m) => delta(m, "nrm"));
  g.computeBoundingSphere();
  return g;
}

/** Flat leather piece cut from an outline and extruded to leather thickness (groups: +Z, −Z, edge). */
export function cutPieceGeometry(shape: THREE.Shape, bevel = 0.005): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.02 - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel,
    bevelSegments: 2, curveSegments: 24,
  });
  geo.translate(0, 0, -(0.02 - bevel * 2) / 2);
  const regrouped = regroupByFacing(geo);
  geo.dispose();
  return regrouped;
}

function regroupByFacing(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src;
  const pos = g.getAttribute("position");
  const buckets: number[][] = [[], [], []];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
  for (let t = 0; t < pos.count / 3; t++) {
    a.fromBufferAttribute(pos, t * 3); b.fromBufferAttribute(pos, t * 3 + 1); c.fromBufferAttribute(pos, t * 3 + 2);
    n.subVectors(b, a).cross(e.subVectors(c, a)).normalize();
    buckets[n.z > 0.5 ? 0 : n.z < -0.5 ? 1 : 2].push(t);
  }
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(g.attributes)) {
    const attr = g.getAttribute(name) as THREE.BufferAttribute;
    const size = attr.itemSize;
    const arr = new Float32Array(attr.count * size);
    let o = 0;
    for (const bucket of buckets) for (const t of bucket) for (let v = 0; v < 3; v++) for (let k = 0; k < size; k++) arr[o++] = attr.array[(t * 3 + v) * size + k];
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  let start = 0;
  buckets.forEach((bucket, i) => { out.addGroup(start, bucket.length * 3, i); start += bucket.length * 3; });
  out.computeBoundingSphere();
  if (g !== src) g.dispose();
  return out;
}

export function roundedRectPath(x: number, y: number, w: number, h: number, r: number): THREE.Path {
  const p = new THREE.Path();
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y); p.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  p.lineTo(x + w, y + h - r); p.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  p.lineTo(x + r, y + h); p.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(x, y + r); p.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return p;
}

export function tubeShell(rIn: number, rOut: number, h: number, segs: number) {
  const pts = [new THREE.Vector2(rIn, -h / 2), new THREE.Vector2(rOut, -h / 2), new THREE.Vector2(rOut, h / 2), new THREE.Vector2(rIn, h / 2), new THREE.Vector2(rIn, -h / 2)];
  return new THREE.LatheGeometry(pts, segs);
}
