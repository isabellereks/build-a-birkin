/**
 * buildRig(): the Birkin node hierarchy and parts (spec §1.4–1.5), parameterised by Shape
 * (size proportions, handle height, Sellier corners). World: floor at y = 0, +Z toward camera.
 * `root` is the turntable (yaw); `bag` carries the body scale and the jiggle squash.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Shape } from "./appearance";
import {
  add, bagBodyMesh, blendedGeometry, clamp01, cutPieceGeometry, loft, mul, normalize, pinched, ribbon, roundedRectPath,
  sec, smoothstep, spow, stitchesMesh, sub, toGeometry, tubeMesh, tubeShell, type RawMesh, type Section, type V3,
} from "./geom";
import { makeMaterials, type Materials, type ZoneShared } from "./materials";
import { SHADOW_EXTENT, contactShadowTexture } from "./textures";

export const HANDLE_TOP = 1.27;
export const DROP_TILT = -0.27;
export const WIDTH_SCALE = 0.93;
export const FRONT_ARC_ORIGIN: V3 = [0, 0.69, 0.05];
export const BACK_ARC_ORIGIN: V3 = [0, 0.655, -0.136];
export const HINGE_REST: V3 = [0, 0.744, -0.09];
const C27 = Math.cos(0.27), S27 = Math.sin(0.27);
export const SANGLE_REST: V3 = [0, 0.744 - 0.125 * C27, 0.098 + 0.125 * S27];
export const TOURET_REST: V3 = [0, 0.744 - 0.14 * C27, 0.098 + 0.14 * S27];
export const CLOCHE_REST_TILT = -0.38;
export const FOOT_DROP = 0.014;

export const width = (y: number) => 0.92 + 0.08 * Math.pow(1 - clamp01(y / 0.733), 1.6);
export const depth = (y: number) => 0.533 - (0.533 - 0.15) * clamp01(y / 0.733);
export const pinchAt = (y: number) => 0.05 * clamp01((y - 0.12) / (0.733 - 0.12));

export type NoteId = "touret" | "clochette" | "cadenas" | "poignees" | "sangles" | "clous" | "point-sellier";

export interface Rig {
  root: THREE.Group;
  bag: THREE.Group;
  M: Materials;
  shared: ZoneShared;
  shape: Shape;
  body: THREE.Mesh;
  morphMeshes: THREE.Mesh[];
  frontHandle: THREE.Group; frontArc: THREE.Group;
  backHandle: THREE.Group; backArc: THREE.Group;
  flapHinge: THREE.Group; dropHinge: THREE.Group; hingeStrip: THREE.Mesh;
  sangleFrame: THREE.Group;
  sangles: { node: THREE.Group; side: number; base: V3 }[];
  sangleTips: { node: THREE.Group; side: number }[];
  slotHoles: THREE.Mesh[];
  touret: THREE.Group; twistBar: THREE.Group;
  lockPivot: THREE.Group; clochePivot: THREE.Group;
  lockRest: V3; clocheRest: V3;
  hardware: THREE.Object3D[];
  anchors: Record<NoteId, THREE.Object3D>;
  occluders: THREE.Object3D[];
  /** World-space height of the handle top and half-width of the bag at rest (for framing). */
  extent: { height: number; halfWidth: number; halfDepth: number };
  dispose(): void;
}

/* ── body sections ───────────────────────────────────────────────────── */
function relief(p: V3): V3 {
  const y = p[1];
  if (!(y > 0.03 && y < 0.725)) return p;
  const edge = smoothstep(0.03, 0.09, y) * (1 - smoothstep(0.66, 0.725, y));
  const hw = Math.max(0.05, width(y) / 2), hd = Math.max(0.05, depth(y) / 2);
  const sideness = smoothstep(0.82, 0.97, Math.abs(p[0]) / hw);
  const q: V3 = [p[0], p[1], p[2]];
  if (sideness > 0) {
    const zf = Math.min(1, Math.abs(p[2]) / hd);
    const middle = 1 - zf * zf;
    const belly = 0.012 * Math.sin(Math.min(1, y / 0.62) * Math.PI) * (1 - smoothstep(0.35, 0.62, y) * 0.6) * middle;
    const az = Math.abs(p[2]);
    const rise = smoothstep(0.18, 0.7, y);
    const pleat = 0.011 * rise * (1 - smoothstep(0.02, 0.034, az));
    const ridge = 0.0035 * rise * Math.exp(-Math.pow((az - 0.037) / 0.009, 2));
    q[0] += (p[0] > 0 ? 1 : -1) * sideness * edge * (belly - (pleat - ridge));
  }
  const panel = 1 - sideness;
  if (panel > 0) {
    const u = p[0] / hw;
    const d1 = Math.exp(-(Math.pow((u - 0.35) / 0.3, 2) + Math.pow((y - 0.3) / 0.12, 2))) * 0.004;
    const d2 = Math.exp(-(Math.pow((u + 0.4) / 0.25, 2) + Math.pow((y - 0.42) / 0.09, 2))) * 0.003;
    q[2] -= (p[2] > 0 ? 1 : -1) * panel * edge * (d1 + d2) * (1 - smoothstep(0.85, 0.98, Math.abs(u)));
  }
  return q;
}

function sectionSets(n: number) {
  const closed: Section[] = [
    sec(0.0, width(0.02) - 0.022, depth(0.0) - 0.026, 10),
    sec(0.007, width(0.02) - 0.004, depth(0.007) - 0.005, n - 1),
    sec(0.02, width(0.02), depth(0.02), n),
    ...Array.from({ length: 23 }, (_, k) => {
      const y = Math.round((0.06 + 0.03 * k) * 1000) / 1000;
      return sec(y, width(y), depth(y), n, pinchAt(y), 0.007);
    }),
    sec(0.733, width(0.733), depth(0.733), n, pinchAt(0.733), 0.007),
  ];
  const full = closed.map((s) => {
    const swell = Math.sin(clamp01(s.y / 0.5) * Math.PI);
    return sec(s.y, s.w + 0.018 * swell, s.d + 0.1 * swell, s.n, s.pinch * 0.7, s.bulge + 0.022 * swell);
  });
  const open = closed.map((s) => {
    if (s.y < 0.42 - 1e-6) return s;
    const t = (s.y - 0.42) / (0.733 - 0.42);
    return sec(s.y, s.w + 0.004 * t, s.d + 0.06 * t, s.n, s.pinch * 0.75, s.bulge);
  });
  return { closed, open, full };
}

function seamPath(sections: Section[], sx: number, sz: number, part: 0 | 1) {
  const path: V3[] = [], normals: V3[] = [];
  for (const s of sections.slice(2)) {
    const c = Math.pow(0.5, 1 / s.n);
    const p = pinched(s, [(sx * s.w) / 2 * c, (sz * s.d) / 2 * c]);
    const out = normalize([p[0], 0, p[1]]);
    if (part === 0) { path.push(add([p[0], s.y, p[1]], mul(out, 0.004))); normals.push(out); }
    else { path.push([p[0] - sx * 0.016, s.y, p[1] + sz * (0.004 + s.bulge)]); normals.push([0, 0, sz]); }
  }
  return { path, normals };
}

function handlePath(side: 1 | -1, rise: number): V3[] {
  const path: V3[] = [];
  const top = (b: number) => b + (HANDLE_TOP - b) * rise;
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI;
    const base = side > 0 ? 0.69 : 0.655;
    const x = 0.167 * spow(Math.cos(a), 0.8);
    const y = base + (top(base) - base) * spow(Math.sin(a), 0.58);
    const z = side > 0
      ? 0.05 + 0.07 * smoothstep(0.672, 0.705, y) + 0.006 * Math.sin(a)
      : -(0.112 + 0.024 * (1 - smoothstep(0.655, 0.74, y)) + 0.008 * Math.sin(a));
    path.push([x, y, z]);
  }
  return path;
}

function lidShape(): THREE.Shape {
  const dpt = 0.196, half = 0.48;
  const s = new THREE.Shape();
  s.moveTo(-half, 0);
  s.lineTo(half, 0);
  s.lineTo(half, dpt - 0.075);
  s.lineTo(0.4, dpt);
  for (const [outer, inner] of [[0.31, 0.23], [-0.23, -0.31]]) {
    s.lineTo(outer, dpt);
    s.lineTo(outer, dpt - 0.045);
    s.bezierCurveTo(outer, dpt - 0.065, inner, dpt - 0.065, inner, dpt - 0.045);
    s.lineTo(inner, dpt);
  }
  s.lineTo(-0.4, dpt);
  s.lineTo(-half, dpt - 0.075);
  s.closePath();
  s.holes.push(roundedRectPath(-0.026, dpt - 0.034, 0.052, 0.012, 0.004));
  return s;
}

function dropShape(): THREE.Shape {
  const half = 0.48, band = -0.14, tabBottom = -0.255, cut = 0.024;
  const tabs: [number, number][] = [[-0.41, -0.215], [-0.125, 0.125], [0.215, 0.41]];
  const s = new THREE.Shape();
  s.moveTo(-half, 0);
  s.lineTo(-half, band + 0.02);
  s.lineTo(-half + 0.04, band);
  tabs.forEach(([x0, x1], index) => {
    if (index > 0) {
      const mid = (tabs[index - 1][1] + x0) / 2;
      s.lineTo(mid - 0.026, band);
      s.lineTo(mid, band - 0.05);
      s.lineTo(mid + 0.026, band);
    }
    s.lineTo(x0, band);
    s.lineTo(x0, tabBottom + cut);
    s.lineTo(x0 + cut, tabBottom);
    s.lineTo(x1 - cut, tabBottom);
    s.lineTo(x1, tabBottom + cut);
    s.lineTo(x1, band);
  });
  s.lineTo(half - 0.04, band);
  s.lineTo(half, band + 0.02);
  s.lineTo(half, 0);
  s.closePath();
  s.holes.push(roundedRectPath(-0.026, -0.166, 0.052, 0.052, 0.006));
  for (const cx of [-0.167, 0.167]) {
    const h = new THREE.Path();
    h.absellipse(cx, -0.04, 0.03, 0.028, 0, Math.PI * 2, false, 0);
    s.holes.push(h);
  }
  return s;
}

const bellSections = [
  sec(-0.078, 0.1, 0.034, 4.5), sec(-0.071, 0.106, 0.04, 4.5), sec(-0.055, 0.098, 0.038, 5),
  sec(-0.03, 0.082, 0.034, 6), sec(0.03, 0.073, 0.031, 6), sec(0.062, 0.071, 0.03, 6),
  sec(0.075, 0.064, 0.027, 5), sec(0.083, 0.048, 0.021, 4), sec(0.087, 0.022, 0.01, 3),
];

/* ── builder ─────────────────────────────────────────────────────────── */
export function buildRig(shape: Shape): Rig {
  const geometries: THREE.BufferGeometry[] = [];
  const shared: ZoneShared = { bagInv: { value: new THREE.Matrix4() } };
  const M = makeMaterials(shared);
  const hardware: THREE.Object3D[] = [];
  const occluders: THREE.Object3D[] = [];

  const G = <T extends THREE.BufferGeometry>(g: T) => { geometries.push(g); return g; };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[]) => {
    const x = new THREE.Mesh(G(g), m);
    x.castShadow = true;
    x.receiveShadow = true;
    return x;
  };
  const box = (w: number, h: number, l: number, r: number, m: THREE.Material, metal = false) =>
    mesh(new RoundedBoxGeometry(w, h, l, metal ? 4 : 2, r), m);
  const at = <T extends THREE.Object3D>(o: T, p: V3, rot?: V3) => { o.position.set(p[0], p[1], p[2]); if (rot) o.rotation.set(rot[0], rot[1], rot[2]); return o; };
  const hwScale = <T extends THREE.Object3D>(o: T): T => { o.scale.set(shape.hw[0], shape.hw[1], shape.hw[2]); return o; };

  const root = new THREE.Group();
  root.name = "turntable";
  const bag = new THREE.Group();
  bag.name = "bag";
  root.add(bag);

  // Body (+ open/full morphs).
  const sets = sectionSets(shape.cornerN);
  const bodyRaw = (s: Section[]) => bagBodyMesh(s, 256, 0.022, 0.42, relief);
  const body = mesh(blendedGeometry(bodyRaw(sets.closed), bodyRaw(sets.open), bodyRaw(sets.full)), [M.leather, M.interior]);
  body.frustumCulled = false;
  body.morphTargetInfluences = [0, 0];
  bag.add(body);
  occluders.push(body);
  const morphMeshes: THREE.Mesh[] = [body];

  // Seams.
  let stitchAnchor: V3 = [-0.45, 0.4, 0.2];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const edgeRaw = (s: Section[]) => tubeMesh(seamPath(s, sx, sz, 0).path, shape.seamRadius, 6);
      const stRaw = (s: Section[]) => { const p = seamPath(s, sx, sz, 1); return stitchesMesh(p.path, p.normals, { count: 54 }); };
      const e = mesh(blendedGeometry(edgeRaw(sets.closed), edgeRaw(sets.open), edgeRaw(sets.full)), M.edge);
      const t = mesh(blendedGeometry(stRaw(sets.closed), stRaw(sets.open), stRaw(sets.full)), M.thread);
      for (const m of [e, t]) { m.frustumCulled = false; m.morphTargetInfluences = [0, 0]; bag.add(m); morphMeshes.push(m); }
      if (sx === -1 && sz === 1) {
        const p = seamPath(sets.closed, sx, sz, 1);
        const q = p.path[12];
        stitchAnchor = [q[0], q[1], q[2] + 0.012];
      }
    }

  // Base stitching, feet.
  for (const sz of [-1, 1]) {
    const path: V3[] = [[-0.47, 0.028, sz * 0.2685], [0.47, 0.028, sz * 0.2685]];
    bag.add(mesh(toGeometry(stitchesMesh(path, [[0, 0, sz], [0, 0, sz]])), M.thread));
  }
  const feet: THREE.Mesh[] = [];
  for (const x of [-0.41, 0.41])
    for (const z of [-0.19, 0.19]) {
      const f = hwScale(at(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 32), M.metal), [x, -0.006, z]));
      bag.add(f); feet.push(f); hardware.push(f);
    }

  // Handles.
  const buildHandle = (side: 1 | -1) => {
    const group = new THREE.Group();
    const origin = side > 0 ? FRONT_ARC_ORIGIN : BACK_ARC_ORIGIN;
    const arc = at(new THREE.Group(), origin);
    const path = handlePath(side, shape.handleRise);
    const tube = at(mesh(toGeometry(tubeMesh(path, shape.handleRadius, 20)), M.handleLeather), mul(origin, -1));
    tube.renderOrder = 20;
    arc.add(tube);
    occluders.push(tube);
    group.add(arc);
    for (const x of [-0.17, 0.17]) {
      group.add(at(box(0.06, 0.075, 0.01, 0.004, M.trim), side > 0 ? [x, 0.69, 0.073] : [x, 0.662, -0.139]));
      for (const dy of [-0.018, 0.018]) {
        const stud = at(mesh(new THREE.SphereGeometry(0.0075, 12, 6), M.metal), side > 0 ? [x, 0.69 + dy, 0.078] : [x, 0.662 + dy, -0.144]);
        stud.scale.set(shape.hw[0], shape.hw[1], 0.5 * shape.hw[2]);
        group.add(stud);
        hardware.push(stud);
      }
    }
    bag.add(group);
    return { group, arc, path };
  };
  const front = buildHandle(1);
  const back = buildHandle(-1);

  // Clochette loop anchor on the front path.
  let loopCentre: V3 = front.path[40], loopAxis: V3 = [0, 1, 0];
  for (let i = 40; i >= 1; i--) {
    const lo = front.path[i], hi = front.path[i - 1];
    if (lo[0] > 0 || hi[0] > 0) continue;
    if (lo[1] <= 0.716 && 0.716 <= hi[1]) {
      const t = (0.716 - lo[1]) / Math.max(1e-5, hi[1] - lo[1]);
      loopCentre = add(lo, mul(sub(hi, lo), t));
      loopAxis = normalize(sub(hi, lo));
      break;
    }
  }
  const clocheRest = add(loopCentre, [-0.02, 0.006, -0.006]);
  const lockRest = add(loopCentre, [0.024, 0.006, -0.006]);

  // Handle loop (leather band round the left leg).
  const loop = at(mesh(G(tubeShell(0.0232 * shape.handleRadius / 0.023, 0.0262 * shape.handleRadius / 0.023, 0.02, 32)), M.trim), sub(loopCentre, FRONT_ARC_ORIGIN));
  const axis = loopAxis[1] < 0 ? mul(loopAxis, -1) : loopAxis;
  loop.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...axis));
  front.arc.add(loop);

  // Padlock.
  const lockPivot = new THREE.Group();
  lockPivot.add(at(box(0.01, 0.284, 0.0032, 0.0015, M.trim), [0, -0.142, 0.0345]));
  lockPivot.add(at(box(0.01, 0.284, 0.0032, 0.0015, M.trim), [0, -0.142, 0.0295]));
  lockPivot.add(at(mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.01, 16), M.trim), [0, -0.284, 0.032], [0, 0, Math.PI / 2]));
  const shacklePath: V3[] = [[0.018, -0.326, 0.03]];
  for (let i = 0; i <= 40; i++) { const a = (Math.PI * i) / 40; shacklePath.push([0.018 * Math.cos(a), -0.29 + 0.018 * Math.sin(a), 0.03]); }
  shacklePath.push([-0.018, -0.326, 0.03]);
  const lockMetal = new THREE.Group();
  lockMetal.add(mesh(toGeometry(tubeMesh(shacklePath, 0.0066, 24)), M.metal));
  const lockBody = at(box(0.064, 0.07, 0.03, 0.006, M.metal, true), [0, -0.355, 0.03]);
  lockMetal.add(lockBody);
  for (let i = 0; i < 6; i++) lockMetal.add(at(box(0.056, 0.0028, 0.003, 0.0012, M.metal, true), [0, -0.34 - i * 0.0062, 0.0455]));
  lockPivot.add(lockMetal);
  hwScale(lockPivot);
  front.arc.add(lockPivot);
  hardware.push(lockPivot);

  // Clochette + key.
  const clochePivot = new THREE.Group();
  for (const [dz, tilt] of [[0.004, -0.012], [-0.0015, 0.01]] as const)
    clochePivot.add(at(box(0.018, 0.23, 0.0032, 0.0015, M.trim), [0, -0.115, 0.03 + dz], [tilt, 0, 0]));
  const bellRaw = loft(bellSections, 32, 1);
  const bell = at(mesh(toGeometry(bellRaw), [M.leather, M.leather]), [0, -0.305, 0.03]);
  const bellStitch: V3[] = [[-0.033, -0.07, 0.0155], [-0.031, 0.03, 0.0145], [0, 0.07, 0.013], [0.031, 0.03, 0.0145], [0.033, -0.07, 0.0155]];
  bell.add(mesh(toGeometry(stitchesMesh(bellStitch, bellStitch.map(() => [0, 0, 1] as V3), { spacing: 0.01, length: 0.007 })), M.thread));
  clochePivot.add(bell);
  const key = at(new THREE.Group(), [0, -0.262, 0.03], [0, 0, 0.05]);
  key.scale.setScalar(1.25);
  key.add(at(mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.005, 40), M.metal), [0, -0.003, 0], [Math.PI / 2, 0, 0]));
  for (const [w, h, x, y, r] of [[0.0116, 0.014, 0, -0.024, 0.0015], [0.02, 0.0065, 0, -0.033, 0.0024], [0.0104, 0.058, 0, -0.064, 0.0024], [0.016, 0.009, 0.0105, -0.0815, 0.0016], [0.012, 0.008, 0.0085, -0.069, 0.0016]])
    key.add(at(mesh(new RoundedBoxGeometry(w, h, 0.005, 3, r), M.metal), [x, y, 0]));
  clochePivot.add(key);
  hwScale(clochePivot);
  front.arc.add(clochePivot);
  hardware.push(key);

  // Flap.
  const hingeStrip = at(box(0.97, 0.034, 0.03, 0.008, M.trim), add(HINGE_REST, [0, -0.012, 0.004]));
  bag.add(hingeStrip);
  const flapHinge = at(new THREE.Group(), HINGE_REST);
  const lid = mesh(cutPieceGeometry(lidShape(), shape.bevel), [M.flapInterior, M.flapTrim, M.flapTrim]);
  lid.rotation.x = Math.PI / 2;
  lid.renderOrder = 10;
  flapHinge.add(lid);
  occluders.push(lid);
  const lidPath: V3[] = [[-0.466, 0.0105, 0.15], [-0.466, 0.0105, 0.012], [0.466, 0.0105, 0.012], [0.466, 0.0105, 0.15]];
  const lidStitch = mesh(toGeometry(stitchesMesh(lidPath, lidPath.map(() => [0, 1, 0] as V3))), M.thread);
  lidStitch.renderOrder = 5;
  flapHinge.add(lidStitch);
  const dropHinge = at(new THREE.Group(), [0, 0, 0.188]);
  const drop = mesh(cutPieceGeometry(dropShape(), shape.bevel), [M.flapTrim, M.flapInterior, M.flapTrim]);
  drop.renderOrder = 10;
  dropHinge.add(drop);
  occluders.push(drop);
  const dropStitches: RawMesh[] = [];
  for (const cx of [-0.167, 0.167]) {
    const p: V3[] = [];
    for (let i = 0; i <= 28; i++) { const t = (i / 28) * 2 * Math.PI; p.push([cx + 0.043 * Math.cos(t), -0.04 + 0.04 * Math.sin(t), 0.0105]); }
    dropStitches.push(stitchesMesh(p, p.map(() => [0, 0, 1] as V3), { spacing: 0.011, length: 0.007 }));
  }
  const topPath: V3[] = [[-0.466, -0.012, 0.0105], [0.466, -0.012, 0.0105]];
  dropStitches.push(stitchesMesh(topPath, [[0, 0, 1], [0, 0, 1]]));
  for (const [x0, x1] of [[-0.41, -0.215], [-0.125, 0.125], [0.215, 0.41]]) {
    const i = 0.012, z = 0.0105, l = x0 + i, r = x1 - i, bottom = -0.255 + i, c = 0.024;
    const p: V3[] = [[l, -0.135, z], [l, bottom + c, z], [l + c, bottom, z], [r - c, bottom, z], [r, bottom + c, z], [r, -0.135, z]];
    dropStitches.push(stitchesMesh(p, p.map(() => [0, 0, 1] as V3)));
  }
  for (const raw of dropStitches) { const s = mesh(toGeometry(raw), M.thread); s.renderOrder = 5; dropHinge.add(s); }
  flapHinge.add(dropHinge);
  bag.add(flapHinge);

  // Sangles.
  const sangleFrame = at(new THREE.Group(), SANGLE_REST, [DROP_TILT, 0, 0]);
  const sangles: Rig["sangles"] = [], sangleTips: Rig["sangleTips"] = [], slotHoles: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const base: V3 = [side * 0.48, -0.015, 0.0145];
    const node = at(new THREE.Group(), base);
    node.add(at(box(0.46, 0.056, 0.008, 0.0035, M.trim), [side * -0.23, 0, 0]));
    node.add(at(box(0.008, 0.056, 0.04, 0.0035, M.trim), [side * -0.01, 0, -0.018]));
    for (const dy of [-0.021, 0.021]) {
      const p: V3[] = [[side * -0.43, dy, 0.0045], [side * -0.006, dy, 0.0045]];
      node.add(mesh(toGeometry(stitchesMesh(p, [[0, 0, 1], [0, 0, 1]], { spacing: 0.011, length: 0.0075 })), M.thread));
    }
    const tip = new THREE.Group();
    const plateZ = side > 0 ? 0.012 : 0.007;
    const plate = hwScale(at(box(0.098, 0.05, 0.0045, 0.002, M.metal, true), [side * -0.48, 0, plateZ]));
    tip.add(plate);
    hardware.push(plate);
    const hole = at(mesh(new RoundedBoxGeometry(0.03, 0.009, 0.001, 1, 0.0004), M.slot), [side * -0.48, 0, plateZ + 0.0025]);
    hole.castShadow = false;
    tip.add(hole);
    slotHoles.push(hole);
    node.add(tip);
    const bar = hwScale(at(box(0.015, 0.078, 0.01, 0.004, M.metal, true), [side * -0.18, 0.002, 0.008]));
    node.add(bar);
    hardware.push(bar);
    sangleFrame.add(node);
    sangles.push({ node, side, base });
    sangleTips.push({ node: tip, side });
  }
  bag.add(sangleFrame);

  // Touret.
  const touret = at(new THREE.Group(), TOURET_REST, [DROP_TILT, 0, 0]);
  const touretInner = hwScale(new THREE.Group());
  touretInner.add(at(box(0.04, 0.03, 0.05, 0.008, M.metal, true), [0, 0, -0.004]));
  touretInner.add(at(box(0.046, 0.05, 0.006, 0.003, M.metal, true), [0, 0, 0.014]));
  const twistBar = at(new THREE.Group(), [0, 0, 0.026]);
  twistBar.add(at(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.006, 32), M.metal), [0, 0, 0], [Math.PI / 2, 0, 0]));
  twistBar.add(at(box(0.036, 0.011, 0.011, 0.0045, M.metal, true), [0, 0, 0.007]));
  touretInner.add(twistBar);
  touret.add(touretInner);
  bag.add(touret);
  hardware.push(touretInner);

  // Side bands, pleat folds (static).
  {
    const y = 0.608, w = width(y) / 2, d = depth(y) / 2;
    const surfaceFlat = (z: number) => {
      const zf = Math.min(0.999, Math.abs(z) / d);
      return w * Math.pow(1 - Math.pow(zf, 14), 1 / 14);
    };
    for (const side of [-1, 1]) {
      const outer: V3[] = [], inner: V3[] = [];
      for (let i = 0; i <= 48; i++) {
        const z = (d + 0.004) * (1 - (2 * i) / 48);
        const x = surfaceFlat(Math.min(Math.abs(z), d - 0.001));
        outer.push([side * (x + 0.013), y, z]);
        inner.push([side * (x + 0.006), y, z]);
      }
      bag.add(mesh(toGeometry(ribbon(outer, inner, 0.056, [side, 0, 0])), M.trim));
      for (const dy of [-0.021, 0.021]) {
        const path = outer.map((p) => [p[0] + side * 0.0008, p[1] + dy, p[2]] as V3);
        bag.add(mesh(toGeometry(stitchesMesh(path, path.map(() => [side, 0, 0] as V3), { spacing: 0.011, length: 0.0075 })), M.thread));
      }
    }
    for (const side of [-1, 1])
      for (const sz of [-1, 1]) {
        const path: V3[] = [];
        const z = sz * 0.035;
        for (let i = 0; i <= 30; i++) {
          const t = i / 30;
          const yy = 0.715 - t * 0.42;
          const ww = width(yy) / 2, dd = depth(yy) / 2;
          const zf = Math.min(0.999, Math.abs(z) / dd);
          const round = Math.pow(1 - Math.pow(zf, 14), 1 / 14);
          const fold = Math.pow(Math.max(0, 1 - zf * zf), 1.5);
          const base = relief([side * ww * round * (1 - pinchAt(yy) * fold), yy, z]);
          const sink = 0.004 * smoothstep(0.55, 1, t);
          path.push([base[0] + side * (0.0015 - sink), base[1], base[2]]);
        }
        bag.add(mesh(toGeometry(tubeMesh(path, 0.0032, 8)), M.leather));
      }
  }

  // Contact shadow (bag space; scales with the footprint).
  const shadowMat = M.shadow;
  shadowMat.map = contactShadowTexture();
  const shadow = new THREE.Mesh(G(new THREE.PlaneGeometry(SHADOW_EXTENT[0] * 2, SHADOW_EXTENT[1] * 2)), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -FOOT_DROP + 0.0005;
  shadow.renderOrder = -10;
  bag.add(shadow);

  // Note anchors.
  const anchor = (parent: THREE.Object3D, p: V3) => { const o = at(new THREE.Object3D(), p); parent.add(o); return o; };
  const topLocal: V3 = [0, (HANDLE_TOP - 0.69) * shape.handleRise - shape.handleRadius * 0.4, 0.076 + shape.handleRadius * 0.6];
  const anchors: Record<NoteId, THREE.Object3D> = {
    touret: anchor(touret, [0, 0.042, 0.03]),
    clochette: anchor(bell, [-0.03, 0.01, 0.026]),
    cadenas: anchor(lockPivot, [0.022, -0.372, 0.05]),
    poignees: anchor(front.arc, topLocal),
    sangles: anchor(sangles[0].node, [0.16, 0, 0.012]),
    clous: anchor(feet[1], [0, -0.004, 0.03]),
    "point-sellier": anchor(bag, stitchAnchor),
  };

  // Scale and floor placement.
  bag.scale.set(WIDTH_SCALE * shape.sx, shape.sy, shape.sz);
  bag.position.y = FOOT_DROP * shape.sy;

  const handleTop = 0.69 + (HANDLE_TOP - 0.69) * shape.handleRise;
  const extent = {
    height: (handleTop + FOOT_DROP) * shape.sy,
    halfWidth: 0.5 * WIDTH_SCALE * shape.sx,
    halfDepth: 0.2665 * shape.sz,
  };

  return {
    root, bag, M, shared, shape, body, morphMeshes,
    frontHandle: front.group, frontArc: front.arc, backHandle: back.group, backArc: back.arc,
    flapHinge, dropHinge, hingeStrip, sangleFrame, sangles, sangleTips, slotHoles,
    touret, twistBar, lockPivot, clochePivot, lockRest, clocheRest,
    hardware, anchors, occluders, extent,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of Object.values(M)) m.dispose();
    },
  };
}

/** Show or hide hardware (Shadow Birkin: everything embossed, nothing applied). */
export function setHardwareVisible(r: Rig, visible: boolean) {
  for (const o of r.hardware) o.visible = visible;
  for (const h of r.slotHoles) h.userData.forceHidden = !visible;
  r.lockPivot.visible = visible;
  r.clochePivot.visible = visible;
}
