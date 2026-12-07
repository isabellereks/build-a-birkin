# Birkin widget → web (Next.js + React Three Fiber) porting spec

Source: `/Users/isabellereksopuro/projects/birkin-widget/Sources/Birkin/*.swift` (SceneKit, macOS). Do not modify it.
Target: `/Users/isabellereksopuro/projects/build-a-birkin` (Next 16.5, React 19.3; add `three`, `@react-three/fiber@9`, `@react-three/drei`).

Everything below is copied from the Swift. Numbers are exact unless marked *(derived)* or *(tune)*. Code is TypeScript for three.js (r165+). It is meant to be dropped in close to as-is.

Suggested file layout:

```
src/bag/math.ts         vector helpers, smoothstep, spow
src/bag/rng.ts          SplitMix64 (exact port)
src/bag/mesh.ts         Section, loft, ring, bagBodyMesh, stitches, cloth, tube, ribbon, toGeometry, blendedGeometry, cutPiece
src/bag/textures.ts     height fields, normal/roughness/AO/mottle/cotton maps, environment, swatch previews
src/bag/catalog.ts      leathers, textures, hardware, stitching, scale
src/bag/materials.ts    material set + applyAppearance()
src/bag/rig.ts          buildBag(): node hierarchy, parts
src/bag/pose.ts         pose(), setDust()
src/bag/physics.ts      Spring, Pendulum, BagPhysics (web subset)
src/components/BagCanvas.tsx, Studio.tsx
```

---

## 1. Architecture

### 1.1 Units, axes, scale

- **1 scene unit = 30 cm**. The model is a Birkin 30.
- Axes are **right-handed, +Y up, +Z toward the camera/viewer (front of the bag), +X to the viewer's right**. This is the same as three.js, so no axis conversion is needed.
- SceneKit `simdEulerAngles = [x, y, z]` applies Z first, then Y, then X. That is three.js `Euler` order `'XYZ'`, the default, so use `obj.rotation.set(x, y, z)` directly.
- `simd_quatf` products `qA * qB` apply qB first. three's `qA.clone().multiply(qB)` has the same meaning.
- Front/back face winding is counter-clockwise in both engines.
- Bag-space y = 0 is the **bottom of the bag**. The base ring sits at y=0 and the feet go slightly below it, to y = −0.014.
- **Overall size** (bag space, before the 0.93 width scale):
  - Body height: 0.733 (22 cm).
  - Width: 1.00 at the base, tapering to 0.92 at the top.
  - Depth: 0.533 at the base, falling to 0.15 at the top.
  - Handle top: 1.27 (38 cm).
- `widthScale = 0.93` is applied as a non-uniform scale on the `bag` node: `(0.93, 1, 1)`. It makes the bag look closer to a real B30.
- **User "Size"** (`BagScale`):
  - Range 0.45…2.2, default 1.0.
  - In the widget it only resized the **window**: base 400×380 pt times the scale. The 3D scene did not change. The camera kept the same framing, so the bag simply looked bigger.
  - On the web, map it to the canvas element's CSS size, or to a uniform scale on `pivot` (see §5).
  - The physics also uses `scale` to scale pendulum lengths (§5).

### 1.2 Constants (from `BagRig`)

```ts
export const HANDLE_TOP = 1.27;                      // bottom of bag → top of handles
export const PIVOT_BASE: V3 = [0, 0.5, 0];           // pivot position in world
export const DROP_TILT = -0.27;                      // front of flap tilts back (rad, about X)
export const WIDTH_SCALE = 0.93;
export const HANDLE_BASE = 0.69;
export const HANDLE_BASE_Z = 0.05;
export const FRONT_ARC_ORIGIN: V3 = [0, 0.69, 0.05];
export const HINGE_REST: V3 = [0, 0.744, -0.09];     // flap hinge
const C27 = Math.cos(0.27), S27 = Math.sin(0.27);
export const SANGLE_REST: V3 = [0, 0.744 - 0.125 * C27, 0.098 + 0.125 * S27]; // ≈ (0, 0.62353, 0.13134)
export const TOURET_REST: V3 = [0, 0.744 - 0.14 * C27, 0.098 + 0.14 * S27];   // ≈ (0, 0.60907, 0.13534)
export const CLOCHE_REST_TILT = -0.38;
// Computed in buildHandles from the front handle path (see §1.5). Derived values:
// loopCentre ≈ (-0.166919, 0.716, 0.095784), loopAxis ≈ (0.003028, 0.974182, 0.225744)
// clocheRest = loopCentre + (-0.02, 0.006, -0.006); lockRest = loopCentre + (0.024, 0.006, -0.006)
```

### 1.3 Body profile functions

```ts
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Width at height y: flares ~8% wider at the base on a curve. */
export const width = (y: number) => 0.92 + 0.08 * Math.pow(1 - clamp01(y / 0.733), 1.6);
/** Depth at height y: straight line 0.533 → 0.15 (gusset reads as a triangle). */
export const depth = (y: number) => 0.533 - (0.533 - 0.15) * clamp01(y / 0.733);
/** Gusset pinch (fraction the sides pull in). */
export const pinchAt = (y: number) => 0.05 * clamp01((y - 0.12) / (0.733 - 0.12));
```

### 1.4 Node hierarchy

Positions are relative to the parent. "rotX(a)" means `rotation.x = a`. Material names refer to §4.

```
scene  (background transparent; environment = procedural studio env, intensity 1.05)
├─ camera        pos (0, 0.62, 6), rotX −atan(0.67/6) ≈ −0.111206; vertical FOV 20°, near 0.1, far 30
│                (equivalently lookAt(0, −0.05, 0))
├─ key light     Directional, pos (−1.6, 5.5, 3.5) → target (0, 0.2, 0), shadows
├─ rim light     Directional, pos (3, 2.5, −4)   → target (0, 0.2, 0), no shadows
├─ fill light    Ambient
└─ pivot         pos PIVOT_BASE + (0, bob + hop*0.12, 0);
   │             quaternion = qZ(roll) · qX(pitch) · qY(yaw + drift)
   └─ bag        pos (0, −1.27, 0); scale (grow*(1+sq*0.5)*0.93, grow*(1−sq), grow*(1+sq*0.5))
      ├─ body                       morph mesh [leather | interior]
      ├─ seamEdge ×4 (sx,sz ∈ ±1)   morph tube [edge]
      ├─ seamStitch ×4              morph stitches [thread]
      ├─ baseStitch ×2 (front/back) [thread]
      ├─ foot ×4                    cylinder [metal]
      ├─ frontHandle                pos (0,0, 0.03*mouth)
      │  ├─ frontArc                pos (0, 0.69, 0.05), rotX frontHandleTilt
      │  │  ├─ handleTube           pos −(0, 0.69, 0.05), renderOrder 20 [handleLeather]
      │  │  ├─ lockPivot            padlock (see §1.5.8)
      │  │  ├─ clochePivot          clochette + key (see §1.5.9)
      │  │  └─ handleLoop           leather band round the left leg [trim]
      │  ├─ tab ×2                  [trim]
      │  └─ stud ×4                 [metal]
      ├─ backHandle                 pos (0,0, −0.03*mouth)
      │  ├─ backArc                 pos (0, 0.655, −0.136), rotX backHandleTilt
      │  │  └─ handleTube           pos −(0, 0.655, −0.136), renderOrder 20 [handleLeather]
      │  ├─ tab ×2, stud ×4
      ├─ flapHinge                  pos HINGE_REST + (0,0,−0.03*mouth); rotX lidAngle(a) + flapFlex*(1−lift)
      │  ├─ lid                     rotX π/2; cut piece, renderOrder 10 [outer flapTrim / inner flapInterior]
      │  ├─ lidStitch               renderOrder 5 [thread]
      │  └─ dropHinge               pos (0, 0, 0.188), rotX dropAngle
      │     ├─ drop                 cut piece, renderOrder 10
      │     ├─ ringStitch ×2, tabStitch ×3, dropStitch   renderOrder 5 [thread]
      ├─ hingeStrip                 pos HINGE_REST + (0, −0.012, 0.004 − 0.03*mouth) [trim]
      ├─ sangleFrame                pos SANGLE_REST + (0,0, 0.02*mouth − 0.008*settle); rotX panelTilt
      │  └─ sangle ×2 (side ±1)     pos base=(side*0.48, −0.015, 0.0145) + (0,0,0.03*up); rotY side*0.26*up
      │     ├─ frontStrap, wrap, stitchRow ×2, bar
      │     └─ tip                  pos (side*0.1*aside, 0, 0)
      │        ├─ plate [metal]
      │        └─ hole [slot]       visible only when aside ≥ 0.35
      ├─ touret                     pos TOURET_REST + (0,0,0.02*mouth); rotX DROP_TILT*(1−0.35*mouth)
      │  ├─ post, plate
      │  └─ twistBar                pos (0,0,0.026); rotZ π/2*(1−twist)
      │     ├─ knobBase (cyl), toggle (box)
      ├─ sideBand ×2 + sideBandStitch ×4   [trim]/[thread]  (static)
      ├─ pleatFold ×4                       [leather]          (static)
      ├─ dustBag                    scale/pos/opacity from setDust
      │  ├─ cloth                   morph mesh [cotton]
      │  └─ cordPivot ×2 → cord (cyl) + knot (sphere) [cotton]
      └─ contactShadow              plane under the bag, renderOrder −10
```

(The widget also had an `icons` group for dropped file icons. That is not needed on the web.)

### 1.5 Parts list (exact)

Primitive mapping:

| SceneKit | three.js |
|---|---|
| `SCNBox(w,h,l, chamferRadius r)` | `RoundedBoxGeometry(w, h, l, segments, r)` from `three/examples/jsm/geometries/RoundedBoxGeometry.js`. SceneKit used `chamferSegmentCount` 8 for metal and 4 otherwise; use segments 4 / 2 |
| `SCNCylinder(r, h)` (Y-axis) | `CylinderGeometry(r, r, h, radialSegments)` (SceneKit default 48 radial) |
| `SCNSphere(r)` | `SphereGeometry(r, seg, seg/2)` (default 48; studs use 12) |
| `SCNTube(rIn, rOut, h)` | `LatheGeometry` of a rectangle profile (code below) |
| `SCNPlane(w,h)` | `PlaneGeometry(w,h)` |
| `SCNShape(path, extrusionDepth, chamferRadius)` | `ExtrudeGeometry` via `cutPiece()` (§2.10) |

#### 1.5.1 Body

- Built with `bagBodyMesh(sections, segments 256, inset 0.022, liningFrom 0.42, relief)`.
- There are three shapes (closed / open / full). They are blended with morph targets: `[open, full]`, with influences `[mouth, fullness]`.
- Material groups: 0 = leather (outer shell + bottom), 1 = interior (rim + lining + lining floor).

Sections:

```ts
const sec = (y: number, w: number, d: number, n = 5, pinch = 0, bulge = 0): Section => ({ y, w, d, n, pinch, bulge });

export const closedSections: Section[] = [
  sec(0.000, width(0.02) - 0.022, depth(0.0) - 0.026, 10),
  sec(0.007, width(0.02) - 0.004, depth(0.007) - 0.005, 13),
  sec(0.020, width(0.02), depth(0.02), 14),
  // stride(from: 0.06, through: 0.733, by: 0.03) → 23 rows: 0.06, 0.09, …, 0.72
  ...Array.from({ length: 23 }, (_, k) => {
    const y = Math.round((0.06 + 0.03 * k) * 1000) / 1000;
    return sec(y, width(y), depth(y), 14, pinchAt(y), 0.007);
  }),
  sec(0.733, width(0.733), depth(0.733), 14, pinchAt(0.733), 0.007),
]; // 27 rows total

/** Stuffed: swells through the lower/middle body, top stays slim. */
export const fullSections = closedSections.map((s) => {
  const swell = Math.sin(clamp01(s.y / 0.5) * Math.PI);
  return sec(s.y, s.w + 0.018 * swell, s.d + 0.1 * swell, s.n, s.pinch * 0.7, s.bulge + 0.022 * swell);
});

/** Open: gussets unfold and the mouth widens (only rows y ≥ 0.42 change). */
export const openSections = closedSections.map((s) => {
  if (s.y < 0.42 - 1e-6) return s;
  const t = (s.y - 0.42) / (0.733 - 0.42);
  return sec(s.y, s.w + 0.004 * t, s.d + 0.06 * t, s.n, s.pinch * 0.75, s.bulge);
});
```

> Float note: in Swift float32, `0.06 + 12*0.03` equals `Float(0.42)` exactly, so the row at y=0.42 **is included** both in the lining (`y >= liningFrom`) and in the open-shape change. Use `>= 0.42 - 1e-6` in JS. The lining then has 12 rows: 0.42…0.72 and 0.733.

Relief is baked into the outer shell only (not the lining, not the seams):

```ts
export function relief(p: V3): V3 {
  const y = p[1];
  if (!(y > 0.03 && y < 0.725)) return p;
  const edge = smoothstep(0.03, 0.09, y) * (1 - smoothstep(0.66, 0.725, y));
  const hw = Math.max(0.05, width(y) / 2), hd = Math.max(0.05, depth(y) / 2);
  const sideness = smoothstep(0.82, 0.97, Math.abs(p[0]) / hw);
  const q: V3 = [p[0], p[1], p[2]];
  if (sideness > 0) {
    const zf = Math.min(1, Math.abs(p[2]) / hd);
    const middle = 1 - zf * zf;
    // Belly: the lower gusset sags outward.
    const belly = 0.012 * Math.sin(Math.min(1, y / 0.62) * Math.PI) * (1 - smoothstep(0.35, 0.62, y) * 0.6) * middle;
    const az = Math.abs(p[2]);
    const rise = smoothstep(0.18, 0.7, y);
    // Shallow flat-bottomed pleat channel between two crisp fold ridges.
    const pleat = 0.011 * rise * (1 - smoothstep(0.02, 0.034, az));
    const ridge = 0.0035 * rise * Math.exp(-Math.pow((az - 0.037) / 0.009, 2));
    const creases = pleat - ridge;
    q[0] += (p[0] > 0 ? 1 : -1) * sideness * edge * (belly - creases);
  }
  const panel = 1 - sideness;
  if (panel > 0) {
    // Two broad shallow dents on the front/back panels.
    const u = p[0] / hw;
    const d1 = Math.exp(-(Math.pow((u - 0.35) / 0.3, 2) + Math.pow((y - 0.3) / 0.12, 2))) * 0.004;
    const d2 = Math.exp(-(Math.pow((u + 0.4) / 0.25, 2) + Math.pow((y - 0.42) / 0.09, 2))) * 0.003;
    q[2] -= (p[2] > 0 ? 1 : -1) * panel * edge * (d1 + d2) * (1 - smoothstep(0.85, 0.98, Math.abs(u)));
  }
  return q;
}
```

#### 1.5.2 Seams (4 corners × 2 parts)

For each `sx ∈ {−1, 1}` and `sz ∈ {−1, 1}`, build two meshes. Each is built three times (closed/open/full sections) and blended like the body. The path uses `sections.slice(2)`, which is 25 rows from y = 0.02 up.

```ts
function seamPath(sections: Section[], sx: number, sz: number, part: 0 | 1) {
  const path: V3[] = [], normals: V3[] = [];
  for (const s of sections.slice(2)) {
    const c = Math.pow(0.5, 1 / s.n);                    // superellipse 45° corner
    const p = pinched(s, [sx * s.w / 2 * c, sz * s.d / 2 * c]);
    const out = normalize([p[0], 0, p[1]]);
    if (part === 0) {
      path.push(add([p[0], s.y, p[1]], mul(out, 0.004)));
      normals.push(out);
    } else {                                              // just inside the seam on the panel face
      path.push([p[0] - sx * 0.016, s.y, p[1] + sz * (0.004 + s.bulge)]);
      normals.push([0, 0, sz]);
    }
  }
  return { path, normals };
}
// part 0: tubeMesh(path, 0.0035, 6)                 material edge
// part 1: stitchesMesh(path, normals, {count: 54})  material thread (all other stitch params default)
```

#### 1.5.3 Base stitching, feet

- **Base stitching:** for `sz ∈ ±1`, stitches along `[(−0.47, 0.028, sz*0.2685), (0.47, 0.028, sz*0.2685)]`, normals `(0, 0, sz)`, default params. Material thread.
- **Feet:** at `x ∈ {−0.41, 0.41}`, `z ∈ {−0.19, 0.19}`. Each is a cylinder, r 0.022, h 0.016, centred at `(x, −0.006, z)`. Material metal.

#### 1.5.4 Handles (rolled tubes)

```ts
function handlePath(side: 1 | -1): V3[] {
  const path: V3[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI;
    const base = side > 0 ? 0.69 : 0.655;
    const x = 0.167 * spow(Math.cos(a), 0.8);
    const y = base + (HANDLE_TOP - base) * spow(Math.sin(a), 0.58);
    const z = side > 0
      ? 0.05 + 0.07 * smoothstep(0.672, 0.705, y) + 0.006 * Math.sin(a)
      : -(0.112 + 0.024 * (1 - smoothstep(0.655, 0.74, y)) + 0.008 * Math.sin(a));
    path.push([x, y, z]);
  }
  return path;
}
// tubeMesh(path, radius 0.023, sides 20), material handleLeather, renderOrder 20
// Arc pivot: front (0, 0.69, 0.05); back (0, 0.655, -0.136). handleMesh.position = -pivot.
```

**Clochette loop anchor.** Compute this from the front path. Walk from the end (`i = 40` down to `1`) over points with `x ≤ 0`. Find the segment `lo = path[i]`, `hi = path[i-1]` with `lo.y ≤ 0.716 ≤ hi.y`. Then:

- `t = (0.716 − lo.y) / max(1e−5, hi.y − lo.y)`
- `loopCentre = lerp(lo, hi, t)`
- `loopAxis = normalize(hi − lo)`

The defaults, if nothing is found, are `path[40]` and `(0, 1, 0)`. Derived result: see §1.2.

**Tabs and studs.** These are children of `frontHandle`/`backHandle`, not of the arc, so they don't flop. For `x ∈ {−0.17, 0.17}`:

- **Tab:** box 0.06 × 0.075 × 0.01, chamfer 0.004, material trim. Position: front `(x, 0.69, 0.073)`, back `(x, 0.662, −0.139)`.
- **Studs:** for `dy ∈ {−0.018, 0.018}`, a sphere r 0.0075 (12 segments), scale `(1, 1, 0.5)`, material metal. Position: front `(x, 0.69+dy, 0.078)`, back `(x, 0.662+dy, −0.144)`.

#### 1.5.5 Flap (rabat)

**Hinge strip.** Box 0.97 × 0.034 × 0.03, chamfer 0.008, material trim, inside `hingeStrip` at `HINGE_REST + (0, −0.012, 0.004)`.

**Lid.** Drawn in 2D as (x, distance from hinge), then rotated `rotX π/2`. That maps shape-y to +z (forward) and the extrusion to −y, so the +Z face points down (the underside).

- Constants: `depth = 0.196`, `half = 0.48`.
- `outerIsPositiveZ = false`: the outer material (flapTrim) is on top and flapInterior is underneath.

```ts
function lidShape(): THREE.Shape {
  const depth = 0.196, half = 0.48;
  const s = new THREE.Shape();
  s.moveTo(-half, 0);
  s.lineTo(half, 0);
  s.lineTo(half, depth - 0.075);          // right ear, angled up into the front edge
  s.lineTo(0.4, depth);
  for (const [outer, inner] of [[0.31, 0.23], [-0.23, -0.31]]) {  // right notch, centre tab, left notch
    s.lineTo(outer, depth);
    s.lineTo(outer, depth - 0.045);
    s.bezierCurveTo(outer, depth - 0.065, inner, depth - 0.065, inner, depth - 0.045);
    s.lineTo(inner, depth);
  }
  s.lineTo(-0.4, depth);                  // left ear
  s.lineTo(-half, depth - 0.075);
  s.closePath();
  s.holes.push(roundedRectPath(-0.026, depth - 0.034, 0.052, 0.012, 0.004)); // touret slot
  return s;
}
```

**Lid stitch.** Stitches in `flapHinge` space along `(−0.466, 0.0105, 0.15) → (−0.466, 0.0105, 0.012) → (0.466, 0.0105, 0.012) → (0.466, 0.0105, 0.15)`. Normals are `(0, 1, 0)`. Default params, renderOrder 5.

**Drop (front of the flap).**

- `dropHinge` is at `(0, 0, 0.196 − 0.008 = 0.188)` in flapHinge space.
- `outerIsPositiveZ = true`.
- Shape y is negative (hangs down). No extra rotation.

```ts
function dropShape(): THREE.Shape {
  const half = 0.48, band = -0.14, tabBottom = -0.255, cut = 0.024;
  const tabs: [number, number][] = [[-0.41, -0.215], [-0.125, 0.125], [0.215, 0.41]];
  const s = new THREE.Shape();
  s.moveTo(-half, 0);
  s.lineTo(-half, band + 0.02);
  s.lineTo(-half + 0.04, band);
  tabs.forEach(([x0, x1], index) => {
    if (index > 0) {                       // pointed leather tab under each handle hole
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
  s.holes.push(roundedRectPath(-0.026, -0.166, 0.052, 0.052, 0.006));        // touret window
  for (const cx of [-0.167, 0.167]) {                                         // handle holes
    const h = new THREE.Path();
    h.absellipse(cx, -0.04, 0.03, 0.028, 0, Math.PI * 2, false, 0);           // ovalIn(cx-0.03, -0.068, 0.06, 0.056)
    s.holes.push(h);
  }
  return s;
}

function roundedRectPath(x: number, y: number, w: number, h: number, r: number): THREE.Path {
  const p = new THREE.Path();
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y);  p.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  p.lineTo(x + w, y + h - r); p.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  p.lineTo(x + r, y + h);  p.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(x, y + r);      p.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return p;
}
```

**Drop stitches.** All of these are in dropHinge space, use material thread, and have renderOrder 5.

- **Ring stitches** around each handle hole, `cx ∈ ±0.167`: 29 points `(cx + 0.043 cos t, −0.04 + 0.04 sin t, 0.0105)` for `t = i/28 · 2π`, `i = 0…28`. Normals `(0, 0, 1)`. Spacing 0.011, length 0.007.
- **Top stitch:** `(−0.466, −0.012, 0.0105) → (0.466, −0.012, 0.0105)`, defaults.
- **Tab stitches**, one per tab `(x0, x1)`:
  - `i = 0.012`, `z = 0.0105`, `l = x0 + i`, `r = x1 − i`, `bottom = −0.255 + i`, `c = 0.024`.
  - Path: `(l,−0.135,z) → (l,bottom+c,z) → (l+c,bottom,z) → (r−c,bottom,z) → (r,bottom+c,z) → (r,−0.135,z)`.
  - Normals `(0, 0, 1)`, defaults.

#### 1.5.6 Sangles (straps)

- `sangleFrame` is at `SANGLE_REST`, rotX `DROP_TILT`.
- The slot material is unlit, colour 0.06 grey: `MeshBasicMaterial`, sRGB (0.06, 0.06, 0.06).

For `side ∈ {−1, 1}`:

| piece | geometry | position (in sangle) | material |
|---|---|---|---|
| sangle node | — | base `(side*0.48, −0.015, 0.0145)` | — |
| front strap | box 0.46 × 0.056 × 0.008, chamfer 0.0035 | `(side*−0.23, 0, 0)` | trim |
| wrap (round the corner) | box 0.008 × 0.056 × 0.04, chamfer 0.0035 | `(side*−0.01, 0, −0.018)` | trim |
| stitch rows (dy = ±0.021) | stitches `(side*−0.43, dy, 0.0045) → (side*−0.006, dy, 0.0045)`, normals +Z, spacing 0.011, length 0.0075 | — | thread |
| tip node | — | `(side*0.1*aside, 0, 0)` (animated) | — |
| ↳ plate | box 0.098 × 0.05 × 0.0045, chamfer 0.002 | `(side*−0.48, 0, plateZ)`; `plateZ = side>0 ? 0.012 : 0.007` | metal |
| ↳ slot hole | box 0.03 × 0.009 × 0.001, chamfer 0.0004 | `(side*−0.48, 0, plateZ + 0.0025)` | slot |
| bar | box 0.015 × 0.078 × 0.01, chamfer 0.004 | `(side*−0.18, 0.002, 0.008)` | metal |

#### 1.5.7 Side bands, pleat folds (static, bag space)

The side bands are where the sangles continue round the sides.

```ts
function buildSideBands(): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const y = 0.608, w = width(y) / 2, d = depth(y) / 2;
  const surfaceFlat = (z: number) => {               // flat:true → pinch ignored
    const zf = Math.min(0.999, Math.abs(z) / d);
    const round = Math.pow(1 - Math.pow(zf, 14), 1 / 14);
    return w * round;
  };
  for (const side of [-1, 1]) {
    const outer: V3[] = [], inner: V3[] = [];
    const n = 48;
    for (let i = 0; i <= n; i++) {
      const z = (d + 0.004) * (1 - (2 * i) / n);
      const x = surfaceFlat(Math.min(Math.abs(z), d - 0.001));
      outer.push([side * (x + 0.013), y, z]);
      inner.push([side * (x + 0.006), y, z]);
    }
    out.push(mesh(toGeometry(ribbon(outer, inner, 0.056, [side, 0, 0])), M.trim));
    for (const dy of [-0.021, 0.021]) {
      const path = outer.map((p) => [p[0] + side * 0.0008, p[1] + dy, p[2]] as V3);
      out.push(mesh(toGeometry(stitchesMesh(path, path.map(() => [side, 0, 0] as V3), { spacing: 0.011, length: 0.0075 })), M.thread));
    }
  }
  return out;
}

function buildPleatFolds(): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  for (const side of [-1, 1]) for (const sz of [-1, 1]) {
    const path: V3[] = [];
    const z = sz * 0.035;
    for (let i = 0; i <= 30; i++) {
      const t = i / 30;
      const y = 0.715 - t * 0.42;
      const w = width(y) / 2, d = depth(y) / 2;
      const zf = Math.min(0.999, Math.abs(z) / d);
      const round = Math.pow(1 - Math.pow(zf, 14), 1 / 14);
      const fold = Math.pow(Math.max(0, 1 - zf * zf), 1.5);
      const base = relief([side * w * round * (1 - pinchAt(y) * fold), y, z]);
      const sink = 0.004 * smoothstep(0.55, 1, t);
      path.push([base[0] + side * (0.0015 - sink), base[1], base[2]]);
    }
    out.push(mesh(toGeometry(tubeMesh(path, 0.0032, 8)), M.leather));
  }
  return out;
}
```

#### 1.5.8 Touret (turn-lock) and cadenas (padlock)

**Touret** is at `TOURET_REST`, rotX `DROP_TILT`. All parts are metal.

| piece | geometry | position (touret space) |
|---|---|---|
| post | box 0.04 × 0.03 × 0.05, chamfer 0.008 | `(0, 0, −0.004)` |
| plate | box 0.046 × 0.05 × 0.006, chamfer 0.003 | `(0, 0, 0.014)` |
| twistBar (node) | — | `(0, 0, 0.026)`, rotZ animated |
| ↳ knob base | cylinder r 0.012, h 0.006, 32 radial, rotX π/2 | `(0,0,0)` |
| ↳ toggle | box 0.036 × 0.011 × 0.011, chamfer 0.0045 | `(0, 0, 0.007)` |

**Padlock.** `lockPivot` is a child of **frontArc**, at `lockRest − FRONT_ARC_ORIGIN`.

| piece | geometry | position (lockPivot) | material |
|---|---|---|---|
| strap layer A | box 0.01 × 0.284 × 0.0032, chamfer 0.0015 | `(0, −0.142, 0.0345)` | trim |
| strap layer B | same | `(0, −0.142, 0.0295)` | trim |
| strap fold | cylinder r 0.0045, h 0.01, 16 radial, rotZ π/2 | `(0, −0.284, 0.032)` | trim |
| shackle | `tubeMesh(shacklePath, 0.0066, 24)` | — | metal |
| body | box 0.064 × 0.07 × 0.03, chamfer 0.006 | `(0, −0.355, 0.03)` | metal |
| ridge ×6 (i=0..5) | box 0.056 × 0.0028 × 0.003, chamfer 0.0012 | `(0, −0.34 − i*0.0062, 0.0455)` | metal |

```ts
const shacklePath: V3[] = [[0.018, -0.326, 0.03]];
for (let i = 0; i <= 40; i++) {
  const a = (Math.PI * i) / 40;
  shacklePath.push([0.018 * Math.cos(a), -0.29 + 0.018 * Math.sin(a), 0.03]);
}
shacklePath.push([-0.018, -0.326, 0.03]);
```

#### 1.5.9 Handle loop, clochette and key

**Handle loop.** A tube with rIn 0.0232, rOut 0.0262, h 0.02, 32 radial, material trim.

- It is a child of frontArc, at `loopCentre − FRONT_ARC_ORIGIN`.
- Orientation: `quaternion.setFromUnitVectors((0,1,0), axis)`, where `axis = loopAxis.y < 0 ? −loopAxis : loopAxis`.

```ts
function tubeShell(rIn: number, rOut: number, h: number, segs: number) {
  const pts = [new THREE.Vector2(rIn, -h / 2), new THREE.Vector2(rOut, -h / 2),
               new THREE.Vector2(rOut, h / 2), new THREE.Vector2(rIn, h / 2), new THREE.Vector2(rIn, -h / 2)];
  return new THREE.LatheGeometry(pts, segs);
}
```

**Clochette.** `clochePivot` is a child of frontArc, at `clocheRest − FRONT_ARC_ORIGIN`.

- **Strap layers.** Two boxes, each 0.018 × 0.23 × 0.0032, chamfer 0.0015, material trim, both at `(0, −0.115, 0.03 + dz)`:

  | layer | dz | rotX (tilt) |
  |---|---|---|
  | 1 | 0.004 | −0.012 |
  | 2 | −0.0015 | 0.01 |

- **Bell.** `loft(sections, 32, 1)` with both groups in leather, at `(0, −0.305, 0.03)`:

```ts
const bellSections = [
  sec(-0.078, 0.1,   0.034, 4.5), sec(-0.071, 0.106, 0.04, 4.5), sec(-0.055, 0.098, 0.038, 5),
  sec(-0.03,  0.082, 0.034, 6),   sec( 0.03,  0.073, 0.031, 6),  sec( 0.062, 0.071, 0.03, 6),
  sec( 0.075, 0.064, 0.027, 5),   sec( 0.083, 0.048, 0.021, 4),  sec( 0.087, 0.022, 0.01, 3),
];
```

- **Bell stitch.** In bell space along `(−0.033,−0.07,0.0155) → (−0.031,0.03,0.0145) → (0,0.07,0.013) → (0.031,0.03,0.0145) → (0.033,−0.07,0.0155)`. Normals +Z, spacing 0.01, length 0.007. Material thread.
- **Key.** A group at `(0, −0.262, 0.03)`, rotZ 0.05, scale 1.25. All parts metal:
  - **bow:** cylinder r 0.017, h 0.005, 40 radial, rotX π/2, at `(0, −0.003, 0)`.
  - **Bars** (RoundedBox, depth 0.005, 6 chamfer segments):

  | part | w | h | x | y | chamfer |
  |---|---|---|---|---|---|
  | neck | 0.0116 | 0.014 | 0 | −0.024 | 0.0015 |
  | collar | 0.02 | 0.0065 | 0 | −0.033 | 0.0024 |
  | blade | 0.0104 | 0.058 | 0 | −0.064 | 0.0024 |
  | bit, lower tooth | 0.016 | 0.009 | 0.0105 | −0.0815 | 0.0016 |
  | bit, upper tooth | 0.012 | 0.008 | 0.0085 | −0.069 | 0.0016 |

#### 1.5.10 Contact shadow

- Geometry: `PlaneGeometry(1.35, 0.8)`, rotX −π/2, at `(0, −0.035, 0)`, renderOrder −10.
- Shadows: `castShadow = false`, `receiveShadow = false`.
- Material: `MeshBasicMaterial({ color: 0x000000, map: shadowTex, transparent: true, depthWrite: false, side: DoubleSide })`.

```ts
function contactShadowTexture(): THREE.DataTexture {
  const size = 128, px = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = ((x + 0.5) / size) * 2 - 1, dy = ((y + 0.5) / size) * 2 - 1;
    const r = Math.min(1, Math.hypot(dx, dy));
    px[(y * size + x) * 4 + 3] = Math.trunc(Math.pow(1 - r, 2.2) * 0.55 * 255);
  }
  const t = new THREE.DataTexture(px, size, size); t.needsUpdate = true; return t;
}
```

#### 1.5.11 Dust bag

This is a cream cotton drawstring bag that the user unwraps.

- **Cotton material:** sRGB (0.93, 0.9, 0.84), roughness 0.95, metalness 0. Normal map = cotton, normalScale 0.5, repeat 10. Double-sided.
- **Cloth:** `clothMesh(rows → sec(y, w, d, 4), gathers, folds 13, segments 200)`. It is blended from `wrapped` to `loose` with a single morph target.

```ts
// (y, width, depth, fold depth). Cinched at ~0.8 around the handle bases, ruffle above.
const wrapped: [number, number, number, number][] = [
  [-0.05, 1.02, 0.56, 0.008], [-0.012, 1.19, 0.68, 0.014], [0.2, 1.23, 0.7, 0.018],
  [0.45, 1.22, 0.69, 0.022], [0.62, 1.2, 0.66, 0.026], [0.72, 1.16, 0.6, 0.03],
  [0.775, 1.07, 0.52, 0.03], [0.805, 0.84, 0.44, 0.026], [0.828, 0.6, 0.38, 0.016],
  [0.846, 0.54, 0.36, 0.01], [0.872, 0.6, 0.4, 0.016], [0.9, 0.67, 0.44, 0.02],
  [0.922, 0.71, 0.46, 0.014],
];
const loose = wrapped.map(([y, w, d, g]) => {
  const t = smoothstep(0.75, 0.92, y);
  return [y, w + (0.98 - w) * t, d + (0.5 - d) * t, g * (1 - 0.25 * t)] as [number, number, number, number];
});
const clothRaw = (rows: typeof wrapped) =>
  clothMesh(rows.map(([y, w, d]) => sec(y, w, d, 4)), rows.map((r) => r[3]), 13, 200);
```

- **Cords:** for `x ∈ {−0.035, 0.035}`, add a `cordPivot` at `(x, 0.838, 0.19)` containing:
  - cord: cylinder r 0.0075, h 0.26, at `(0, −0.13, 0)`;
  - knot: sphere r 0.017, at `(0, −0.265, 0)`.

---

## 2. Mesh toolkit (`mesh.ts`) — real TypeScript

All functions return a `RawMesh` (arrays of tuples). `toGeometry` converts it to `BufferGeometry` and makes one material group per element.

```ts
import * as THREE from 'three';

export type V2 = [number, number];
export type V3 = [number, number, number];

// ---------- math ----------
export const spow = (v: number, e: number) => (v < 0 ? -Math.pow(-v, e) : Math.pow(v, e));
export function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: V3): V3 => { const l = len(a); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };
const lerp2 = (a: V2, b: V2, f: number): V2 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
const dist2 = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export interface RawMesh { pos: V3[]; nrm: V3[]; uv: V2[]; elements: number[][] }

// ---------- 2.1 Section (superellipse cross-section in x/z) ----------
export interface Section {
  y: number; w: number; d: number;
  n: number;      // superellipse exponent (default 5)
  pinch: number;  // pulls the middle of each side in (gussets folding)
  bulge: number;  // front/back panels bow outwards by this much
}
export const sec = (y: number, w: number, d: number, n = 5, pinch = 0, bulge = 0): Section => ({ y, w, d, n, pinch, bulge });

/** Point on the outline at angle t (before pinching). Returns (x, z). */
export function sectionPoint(s: Section, t: number): V2 {
  const e = 2 / s.n;
  return [(s.w / 2) * spow(Math.cos(t), e), (s.d / 2) * spow(Math.sin(t), e)];
}

export function pinched(s: Section, p: V2): V2 {
  let x = p[0], y = p[1];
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

// ---------- helpers ----------
export function orientOutward(idx: number[], pos: V3[], outward: (p: V3) => V3) {
  for (let t = 0; t < idx.length; t += 3) {
    const a = pos[idx[t]], b = pos[idx[t + 1]], c = pos[idx[t + 2]];
    const centroid: V3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    if (dot(cross(sub(b, a), sub(c, a)), outward(centroid)) < 0) {
      const tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp;
    }
  }
}

export function orientByNormals(idx: number[], pos: V3[], nrm: V3[]) {
  for (let t = 0; t < idx.length; t += 3) {
    const ia = idx[t], ib = idx[t + 1], ic = idx[t + 2];
    const face = cross(sub(pos[ib], pos[ia]), sub(pos[ic], pos[ia]));
    if (dot(face, add(add(nrm[ia], nrm[ib]), nrm[ic])) < 0) {
      idx[t + 1] = ic; idx[t + 2] = ib;
    }
  }
}

/** Area-weighted smooth normals, welded across seams by position (key = round(p*20000)). */
export function smoothNormals(pos: V3[], idx: number[]): V3[] {
  const acc: V3[] = pos.map(() => [0, 0, 0]);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const n = cross(sub(pos[b], pos[a]), sub(pos[c], pos[a]));
    for (const i of [a, b, c]) { acc[i][0] += n[0]; acc[i][1] += n[1]; acc[i][2] += n[2]; }
  }
  const key = (p: V3) => `${Math.round(p[0] * 20000)},${Math.round(p[1] * 20000)},${Math.round(p[2] * 20000)}`;
  const welded = new Map<string, V3>();
  pos.forEach((p, i) => {
    const k = key(p); const w = welded.get(k) ?? [0, 0, 0];
    welded.set(k, [w[0] + acc[i][0], w[1] + acc[i][1], w[2] + acc[i][2]]);
  });
  return pos.map((p) => {
    const n = welded.get(key(p)) ?? [0, 0, 0];
    return len(n) > 1e-9 ? normalize(n) : [0, 1, 0];
  });
}

/** Even arc-length resampling of a dense 720-sample superellipse. */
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

// ---------- 2.2 loft (closed body, used for the clochette bell) ----------
/** Element 0 = sides + bottom cap, element 1 = top cap. */
export function loft(sections: Section[], segments: number, uvScale = 1): RawMesh {
  const pos: V3[] = [], uv: V2[] = [];
  const cols = segments + 1;
  for (const s of sections) {
    const dense = 720;
    const ring: V2[] = [];
    for (let i = 0; i <= dense; i++) ring.push(pinched(s, sectionPoint(s, (i / dense) * 2 * Math.PI))); // NB: not force-closed (faithful)
    for (const { p, target } of resample(ring, segments).out) {
      pos.push([p[0], s.y, p[1]]);
      uv.push([target * uvScale, s.y * uvScale]);
    }
  }
  const side: number[] = [];
  for (let r = 0; r < sections.length - 1; r++) for (let c = 0; c < segments; c++) {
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

// ---------- 2.3 ring (exactly closed; U measured from the middle of the front panel) ----------
export function ring(s: Section, segments: number): { p: V2; u: number }[] {
  const dense = 720;
  const pts: V2[] = [];
  for (let i = 0; i <= dense; i++) {
    // Close exactly: sin(2π) ≠ 0 in floating point and the superellipse power amplifies it into a seam.
    pts.push(i === dense ? pts[0] : pinched(s, sectionPoint(s, (i / dense) * 2 * Math.PI)));
  }
  const { out, lengths } = resample(pts, segments);
  const frontMid = lengths[dense / 4]; // t = π/2 → (0, +d/2) = middle of the front panel
  return out.map(({ p, target }) => ({ p, u: target - frontMid }));
}

// ---------- 2.4 panelU (body texture U, laid flat per face, blended through corners) ----------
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

// ---------- 2.5 bag body: shell + rim + lining + floors ----------
/** Element 0 = outside leather (shell + bottom), element 1 = inside (rim + lining + lining floor).
 *  Same topology for every parameter set, so shapes can be morphed. */
export function bagBodyMesh(sections: Section[], segments: number, inset: number, liningFrom: number,
                            relief?: (p: V3) => V3): RawMesh {
  const cols = segments + 1;
  const pos: V3[] = [], uv: V2[] = [];

  const addRings = (list: Section[]) => {
    const start = pos.length;
    for (const s of list) for (const { p } of ring(s, segments)) {
      pos.push([p[0], s.y, p[1]]);
      uv.push([panelU(p[0], p[1], s.w / 2), s.y]);
    }
    return start;
  };
  const grid = (start: number, rows: number) => {
    const idx: number[] = [];
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < segments; c++) {
      const a = start + r * cols + c, b = a + 1, c2 = a + cols, d = c2 + 1;
      idx.push(a, b, c2, b, d, c2);
    }
    return idx;
  };

  // Outer shell (UVs computed before relief, as in Swift).
  const outerStart = addRings(sections);
  if (relief) for (let i = outerStart; i < pos.length; i++) pos[i] = relief(pos[i]);
  const outer = grid(outerStart, sections.length);
  orientOutward(outer, pos, (p) => [p[0], 0, p[2]]);

  // Lining, inset from the shell. Note: no bulge on the lining.
  const lining = sections.filter((s) => s.y >= liningFrom - 1e-6)
    .map((s) => sec(s.y, s.w - 2 * inset, s.d - 2 * inset, s.n, s.pinch, 0));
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

// ---------- 2.6 saddle stitches ----------
export interface StitchOpts { spacing?: number; length?: number; width?: number; height?: number; slant?: number; count?: number }
/** A row of tiny slanted pyramids (4 base verts + apex) following `path`.
 *  Defaults: spacing 0.013, length 0.0105, width 0.0038, height 0.003, slant 0.4 rad.
 *  `count` fixes the number (needed when morphing). UVs are all zero. */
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
    idx.push(...tri);
  }
  return { pos, nrm, uv: pos.map(() => [0, 0] as V2), elements: [idx] };
}

// ---------- 2.7 cloth (dust bag) ----------
/** Lofted sections with gathered folds (depth per section). Open at the top, closed bottom fan. */
export function clothMesh(sections: Section[], gathers: number[], folds: number, segments: number): RawMesh {
  const cols = segments + 1;
  const pos: V3[] = [], uv: V2[] = [];
  sections.forEach((s, r) => {
    const rg = ring(s, segments);
    // Faithful quirk: "perimeter" is the LAST u value (= perimeter − frontMid offset), not the true perimeter.
    const perimeter = rg[rg.length - 1]?.u ?? 1;
    for (const { p, u } of rg) {
      const theta = (u / perimeter) * 2 * Math.PI;
      const y = s.y;
      // Two out-of-step waves so the gathers don't look machined.
      const wave = 0.5 * Math.sin(folds * theta + y * 1.5)
        + 0.32 * Math.sin(folds * 0.46 * theta + 1.1 + y * 2.2)
        + 0.18 * Math.sin(folds * 2.3 * theta + 2.3);
      let ox = p[0] / (s.w * s.w), oz = p[1] / (s.d * s.d);
      const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
      pos.push([p[0] + ox * wave * gathers[r], s.y, p[1] + oz * wave * gathers[r]]);
      uv.push([u, s.y]);
    }
  });
  const idx: number[] = [];
  for (let r = 0; r < sections.length - 1; r++) for (let c = 0; c < segments; c++) {
    const a = r * cols + c, b = a + 1, c2 = a + cols, d = c2 + 1;
    idx.push(a, b, c2, b, d, c2);
  }
  orientOutward(idx, pos, (p) => [p[0], 0, p[2]]);
  const nrm = smoothNormals(pos, idx);
  const center = pos.length;
  pos.push([0, sections[0].y, 0]); nrm.push([0, -1, 0]); uv.push([0, 0]);
  const bottom: number[] = [];
  for (let c = 0; c < segments; c++) bottom.push(center, c, c + 1);
  orientOutward(bottom, pos, () => [0, -1, 0]);
  return { pos, nrm, uv, elements: [[...idx, ...bottom]] };
}

// ---------- 2.8 swept tube ----------
/** Sweeps a circle along a path with a parallel-transported frame. Open ends (no caps). */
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
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
    const a = i * cols + k, b = a + 1, c = a + cols, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  orientByNormals(idx, pos, nrm);
  return { pos, nrm, uv, elements: [idx] };
}

// ---------- 2.9 ribbon (flat strap along a curve: outer face, top/bottom edges, inner face) ----------
/** Every strip is emitted with BOTH windings (as in Swift), so it renders from either side. */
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

// ---------- 2.10 BufferGeometry conversion, morphing, cut pieces ----------
export function toGeometry(m: RawMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos.flat(), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(m.nrm.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv.flat(), 2));
  const index: number[] = [];
  let start = 0;
  m.elements.forEach((el, i) => {
    for (const v of el) index.push(v);       // avoid push(...big) stack overflow
    g.addGroup(start, el.length, i);
    start += el.length;
  });
  g.setIndex(index);                          // three picks Uint32 when > 65535 verts
  return g;
}

/** Replaces Swift `BlendedMesh`: pos = a + w·(b−a) + f·(c−a), normals likewise then normalised.
 *  Use mesh.morphTargetInfluences = [w, f]. Requires identical topology. */
export function blendedGeometry(a: RawMesh, b: RawMesh, c?: RawMesh): THREE.BufferGeometry {
  const g = toGeometry(a);
  const delta = (m: RawMesh, key: 'pos' | 'nrm') =>
    new THREE.Float32BufferAttribute(m[key].flatMap((v, i) => [v[0] - a[key][i][0], v[1] - a[key][i][1], v[2] - a[key][i][2]]), 3);
  const targets = c ? [b, c] : [b];
  g.morphTargetsRelative = true;
  g.morphAttributes.position = targets.map((m) => delta(m, 'pos'));
  g.morphAttributes.normal = targets.map((m) => delta(m, 'nrm'));
  g.computeBoundingSphere();
  return g;
}
// When creating the Mesh: mesh.frustumCulled = false (morphs can exceed the base bounds a little).

/** Flat leather piece cut from an outline and extruded to leather thickness.
 *  SceneKit: SCNShape(extrusionDepth 0.02, chamferRadius 0.005), centred on z=0, chamfer inset
 *  (silhouette at mid-thickness = path). Materials: +Z face, −Z face, edge. */
export function cutPiece(shape: THREE.Shape, outer: THREE.Material, inner: THREE.Material, outerIsPositiveZ: boolean) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.01, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelOffset: -0.005,
    bevelSegments: 2, curveSegments: 24,      // SceneKit flatness 0.002
  });
  geo.translate(0, 0, -0.005);                // z range −0.01 … +0.01
  const regrouped = regroupByFacing(geo);     // 0: +Z (incl. front chamfer), 1: −Z (incl. back chamfer), 2: edge
  const front = outerIsPositiveZ ? outer : inner;
  const back = outerIsPositiveZ ? inner : outer;
  const m = new THREE.Mesh(regrouped, [front, back, outer]);
  m.renderOrder = 10;
  return m;
}

function regroupByFacing(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src;
  const pos = g.getAttribute('position');
  const buckets: number[][] = [[], [], []];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let t = 0; t < pos.count / 3; t++) {
    a.fromBufferAttribute(pos, t * 3); b.fromBufferAttribute(pos, t * 3 + 1); c.fromBufferAttribute(pos, t * 3 + 2);
    n.subVectors(b, a).cross(c.clone().sub(a)).normalize();
    buckets[n.z > 0.5 ? 0 : n.z < -0.5 ? 1 : 2].push(t);
  }
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(g.attributes)) {
    const attr = g.getAttribute(name) as THREE.BufferAttribute;
    const size = attr.itemSize;
    const arr = new Float32Array(attr.count * size);
    let o = 0;
    for (const bucket of buckets) for (const t of bucket) for (let v = 0; v < 3; v++) for (let k = 0; k < size; k++)
      arr[o++] = attr.array[(t * 3 + v) * size + k];
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  let start = 0;
  buckets.forEach((bucket, i) => { out.addGroup(start, bucket.length * 3, i); start += bucket.length * 3; });
  return out;
}
```

Notes:

- **Winding.** Both engines treat counter-clockwise as front-facing. The `orient*` helpers flip triangles so that `(b−a)×(c−a)` points outward. That gives correct three.js front faces.
- **UV units.** UVs are in scene units:
  - body: (panelU, y);
  - tubes: (arc length, circumference × ~1);
  - cut pieces: three's WorldUVGenerator, i.e. shape coordinates.

  The material's `texture.repeat` (the "tiling" below) gives repeats per scene unit. SceneKit's SCNShape/SCNBox UVs were probably 0…1 per face. The flap and boxes are about 1 unit wide or smaller, so the difference is small. Adjust trim tiling *(tune)* if the flap grain looks off.
- **Stitches and ribbons** have zero UVs. With a normal map bound they get a constant normal perturbation, which is harmless. Thread has no normal map anyway, and trim on ribbons samples a single texel. That matches SceneKit.

---

## 3. Procedural textures (`textures.ts`) — real TypeScript

These are generated once and cached per texture id. Every map tiles seamlessly.

Generation cost: 512² normal maps take 100–800 ms each in JS; reptile scales are the slowest.

- Generate lazily on first use.
- Ideally do it in a Web Worker: return the `Uint8Array`s and build the `DataTexture`s on the main thread.
- Pre-warm the default (togo) on load.

### 3.1 RNG (exact SplitMix64)

```ts
const MASK = (1n << 64n) - 1n;
export class SplitMix {
  private state: bigint;
  constructor(seed: number | bigint) { this.state = BigInt(seed) & MASK; }
  next(): bigint {
    this.state = (this.state + 0x9e3779b97f4a7c15n) & MASK;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK;
    return z ^ (z >> 31n);
  }
  /** [0, 1) with 53 bits. */
  unit(): number { return Number(this.next() >> 11n) / 9007199254740992; }
}
```

(Swift `seed &+ 101` is plain `seed + 101` here, since the seeds are small.)

### 3.2 Height fields

```ts
type Height = Float32Array;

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
    let ty = fy - Math.trunc(fy); ty = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < size; x++) {
      const fx = x / cs;
      const i0 = Math.trunc(fx) % cells, i1 = (i0 + 1) % cells;
      let tx = fx - Math.trunc(fx); tx = tx * tx * (3 - 2 * tx);
      const a = lattice[j0 * cells + i0], b = lattice[j0 * cells + i1];
      const c = lattice[j1 * cells + i0], d = lattice[j1 * cells + i1];
      const top = a + (b - a) * tx;
      h[y * size + x] = top + ((c + (d - c) * tx) - top) * ty;
    }
  }
  return h;
}

/** Worley noise: raised pebbles separated by creases (Togo-like). */
export function worleyPebbles(size: number, cells: number, seed: number, crease: number, dome: number, warp = 0): Height {
  const rng = new SplitMix(seed);
  const cs = size / cells;
  const px = new Float64Array(cells * cells), py = new Float64Array(cells * cells);
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    px[j * cells + i] = (i + 0.1 + rng.unit() * 0.8) * cs;   // x drawn before y
    py[j * cells + i] = (j + 0.1 + rng.unit() * 0.8) * cs;
  }
  const h = new Float32Array(size * size);
  const wx = valueNoise(size, 8, seed + 101);   // always computed (doesn't touch rng)
  const wy = valueNoise(size, 8, seed + 202);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let qx = x + 0.5, qy = y + 0.5;
    if (warp > 0) {                               // domain warp → irregular pebbles
      const i = y * size + x;
      qx += (wx[i] - 0.5) * cs * warp * 2;
      qy += (wy[i] - 0.5) * cs * warp * 2;
      qx = (qx + size) % size;
      qy = (qy + size) % size;
    }
    const ci = Math.min(cells - 1, Math.trunc(qx / cs)), cj = Math.min(cells - 1, Math.trunc(qy / cs));
    let f1 = Number.MAX_VALUE, f2 = f1;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      let ni = ci + di, nj = cj + dj, ox = 0, oy = 0;
      if (ni < 0) { ni += cells; ox = -size; } else if (ni >= cells) { ni -= cells; ox = size; }
      if (nj < 0) { nj += cells; oy = -size; } else if (nj >= cells) { nj -= cells; oy = size; }
      const d = Math.hypot(qx - (px[nj * cells + ni] + ox), qy - (py[nj * cells + ni] + oy));
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    const edge = Math.min(1, ((f2 - f1) / cs) * crease);
    const domeShape = 1 - dome * Math.min(1, (f1 / cs) * (f1 / cs));
    h[y * size + x] = Math.sqrt(edge) * domeShape;
  }
  return h;
}

const roundAway = (v: number) => (v < 0 ? -Math.round(-v) : Math.round(v)); // Swift .rounded()

/** Reptile belly scales: rows of irregular rectangular tiles (some split), squarish-metric Voronoi,
 *  soft flat-topped domes between narrow creases, fine wrinkles, optional follicle pore. */
export function reptileScales(size: number, seed: number, rows: number, pores: boolean): Height {
  const rng = new SplitMix(seed);
  const S = size;
  let heights = Array.from({ length: rows }, () => 0.7 + rng.unit() * 0.6);
  const total = heights.reduce((s, v) => s + v, 0);
  heights = heights.map((v) => (v / total) * S);
  const points: V2[] = [];
  let y0 = 0;
  for (const rh of heights) {
    let x = rng.unit() * rh;
    const start = x;
    while (x < start + S - rh * 0.5) {
      const w = rh * (0.55 + rng.unit() * 1.1);
      const cy = y0 + rh * (0.5 + (rng.unit() - 0.5) * 0.3);
      if (w > rh * 1.25 && rng.unit() < 0.55) {   // short-circuit: rng only drawn when w is wide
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
  const pore: V2[] = points.map(() => { const a = (rng.unit() - 0.5) * 0.4; const b = 0.15 + rng.unit() * 0.2; return [a, b]; });
  const pts: V2[] = points.map(([x, y]) => [x % S, y]);
  const warpA = valueNoise(size, 6, seed + 5), warpB = valueNoise(size, 6, seed + 9);
  const wrinkle = valueNoise(size, 64, seed + 3), fine = valueNoise(size, 160, seed + 13);
  const crease = (3.2 * S) / 256;
  const avgRow = S / rows;
  const metric = (dx: number, dy: number) => Math.cbrt(Math.abs(dx) ** 3 + (Math.abs(dy) * 1.15) ** 3);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let xi = 0; xi < size; xi++) {
    const i = y * size + xi;
    const qx = xi + (warpA[i] - 0.5) * 10, qy = y + (warpB[i] - 0.5) * 10;
    let f1 = Infinity, f2 = Infinity, best = 0;
    for (let k = 0; k < pts.length; k++) {
      let dx = qx - pts[k][0], dy = qy - pts[k][1];
      dx -= S * roundAway(dx / S); dy -= S * roundAway(dy / S);
      if (Math.abs(dy) > avgRow * 2.2) continue;
      const m = metric(dx, dy);
      if (m < f1) { f2 = f1; f1 = m; best = k; } else if (m < f2) f2 = m;
    }
    const edge = (f2 - f1) * 0.5;
    const rise = Math.sqrt(Math.min(1, edge / crease));
    const top = 1 - Math.min(1, f1 / (avgRow * 0.7)) * 0.18;
    let v = rise * (0.8 + 0.2 * top);
    if (pores) {
      let dx = qx - pts[best][0], dy = qy - pts[best][1];
      dx -= S * roundAway(dx / S); dy -= S * roundAway(dy / S);
      const pd = Math.hypot(dx - pore[best][0] * avgRow, dy - pore[best][1] * avgRow);
      const r = (1.8 * S) / 256;
      if (pd < r) v -= 0.2 * (1 - pd / r);
    }
    v += wrinkle[i] * 0.05 + fine[i] * 0.025;
    h[i] = v;
  }
  return h;
}

/** Ostrich: sparse round quill bumps with a small dimple in the middle (max-blended). */
export function quills(size: number, seed: number): Height {
  const rng = new SplitMix(seed);
  const h = new Float32Array(size * size);
  const count = 42 * Math.trunc(size / 256) * Math.trunc(size / 256);   // 168 at 512
  const radius = (9 * size) / 256;
  for (let q = 0; q < count; q++) {
    const cx = rng.unit() * size, cy = rng.unit() * size;
    const r = radius * (0.75 + rng.unit() * 0.5);
    const ri = Math.ceil(r) + 1;
    for (let oy = -ri; oy <= ri; oy++) for (let ox = -ri; ox <= ri; ox++) {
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
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + y) * k, v = (x - y) * k;
    const s = Math.sin(u * 24 + phases[0]) * 0.5 + Math.sin(v * 9 + phases[1]) * 0.3 + Math.sin(u * 41 + phases[2]) * 0.2;
    h[y * size + x] = s * 0.5 + 0.5;
  }
  return h;
}

const addH = (a: Height, b: Height, w: number) => a.map((v, i) => v + b[i] * w) as Height;
```

`porosusScales()` exists in the Swift but is **unused**, so don't port it. Croc uses `reptileScales(rows 7, pores true)`.

### 3.3 Per-texture recipes (size 512)

| id | height field | normal strength |
|---|---|---|
| togo | `add(add(worley(cells 60, seed 11, crease 2.2, dome 0.45, warp 0.6), value(128, seed 2), 0.12), value(230, seed 61), 0.05)` | 5.2 |
| clemence | `add(add(worley(38, 23, 1.4, 0.3, 0.8), value(96, 4), 0.1), value(230, 62), 0.05)` | 4 |
| epsom | `add(worley(128, 5, 3.2, 0.1, 0.15), streaks(seed 9), 0.3)` | 4.4 |
| chevre | `worley(92, 37, 3.0, 0.55, 0.5)` | 5.2 |
| swift | `add(value(192, 31), value(48, 8), 0.4)` | 1.2 |
| box | `value(32, 12)` | 0.3 |
| croc | `reptileScales(seed 3, rows 7, pores true)` | 6.4 |
| alligator | `reptileScales(seed 11, rows 5, pores false)` | 6.8 |
| ostrich | `add(worley(104, 17, 1.6, 0.15, 0.4), quills(seed 41), 1.3)` | 6 |

```ts
export type TextureId = 'togo' | 'epsom' | 'clemence' | 'swift' | 'chevre' | 'box' | 'croc' | 'alligator' | 'ostrich';

export function heightFor(id: TextureId, size = 512): { h: Height; strength: number } {
  switch (id) {
    case 'togo': return { h: addH(addH(worleyPebbles(size, 60, 11, 2.2, 0.45, 0.6), valueNoise(size, 128, 2), 0.12), valueNoise(size, 230, 61), 0.05), strength: 5.2 };
    case 'clemence': return { h: addH(addH(worleyPebbles(size, 38, 23, 1.4, 0.3, 0.8), valueNoise(size, 96, 4), 0.1), valueNoise(size, 230, 62), 0.05), strength: 4 };
    case 'epsom': return { h: addH(worleyPebbles(size, 128, 5, 3.2, 0.1, 0.15), streaks(size, 9), 0.3), strength: 4.4 };
    case 'chevre': return { h: worleyPebbles(size, 92, 37, 3.0, 0.55, 0.5), strength: 5.2 };
    case 'swift': return { h: addH(valueNoise(size, 192, 31), valueNoise(size, 48, 8), 0.4), strength: 1.2 };
    case 'box': return { h: valueNoise(size, 32, 12), strength: 0.3 };
    case 'croc': return { h: reptileScales(size, 3, 7, true), strength: 6.4 };
    case 'alligator': return { h: reptileScales(size, 11, 5, false), strength: 6.8 };
    case 'ostrich': return { h: addH(worleyPebbles(size, 104, 17, 1.6, 0.15, 0.4), quills(size, 41), 1.3), strength: 6 };
  }
}
```

### 3.4 Height → normal / roughness / AO pixels

All pixel arrays are RGBA `Uint8Array`s in **image order** (row 0 = top). Swift's `UInt8(x)` truncates, so use `Math.trunc`.

```ts
const byte = (v: number) => Math.max(0, Math.min(255, Math.trunc(v)));

/** Central differences with wrap. n = normalize((l−r)·s, (d−u)·s, 1), where d is the row below.
 *  Uploaded with rows flipped (makeDataTexture), this is OpenGL/three convention (+Y = +v). */
export function normalPixels(h: Height, size: number, strength: number): Uint8Array {
  const px = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const l = h[y * size + ((x - 1 + size) % size)], r = h[y * size + ((x + 1) % size)];
    const u = h[((y - 1 + size) % size) * size + x], d = h[((y + 1) % size) * size + x];
    let nx = (l - r) * strength, ny = (d - u) * strength, nz = 1;
    const L = Math.hypot(nx, ny, nz); nx /= L; ny /= L; nz /= L;
    const i = (y * size + x) * 4;
    px[i] = byte((nx * 0.5 + 0.5) * 255); px[i + 1] = byte((ny * 0.5 + 0.5) * 255);
    px[i + 2] = byte((nz * 0.5 + 0.5) * 255); px[i + 3] = 255;
  }
  return px;
}

const minMax = (h: Height) => { let lo = Infinity, hi = -Infinity; for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };

/** Raised pebble tops are polished (lower roughness); creases stay matte. Grey in R=G=B. */
export function roughnessPixels(h: Height, baseRoughness: number, id: TextureId): Uint8Array {
  const [lo, hi] = minMax(h);
  const spread = id === 'box' ? 0.06 : 0.22;
  const px = new Uint8Array(h.length * 4).fill(255);
  for (let i = 0; i < h.length; i++) {
    const t = (h[i] - lo) / Math.max(1e-5, hi - lo);
    const r = Math.min(1, Math.max(0.05, baseRoughness + (0.5 - t) * spread));
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = Math.trunc(r * 255);
  }
  return px;
}

/** Creases sit darker in ambient light. */
export function occlusionPixels(h: Height, id: TextureId): Uint8Array {
  const [lo, hi] = minMax(h);
  const depth = id === 'croc' || id === 'alligator' ? 0.5 : id === 'box' || id === 'swift' ? 0.06 : 0.16;
  const px = new Uint8Array(h.length * 4).fill(255);
  for (let i = 0; i < h.length; i++) {
    const t = (h[i] - lo) / Math.max(1e-5, hi - lo);
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = Math.trunc(Math.min(1, 1 - depth * Math.pow(1 - t, 2)) * 255);
  }
  return px;
}

/** Faint large-scale colour variation (multiplied over the leather). 256². */
export function mottlePixels(): Uint8Array {
  const size = 256;
  const a = valueNoise(size, 4, 91), b = valueNoise(size, 11, 92), c = valueNoise(size, 29, 93);
  const px = new Uint8Array(size * size * 4).fill(255);
  for (let i = 0; i < size * size; i++) {
    const n = a[i] * 0.55 + b[i] * 0.3 + c[i] * 0.15;
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = Math.trunc(Math.min(255, (0.965 + 0.035 * n) * 255));
  }
  return px;
}

/** Plain-weave cotton normal map for the dust bag. 256², strength 1.4. */
export function cottonNormalPixels(): Uint8Array {
  const size = 256, threads = 64;
  const noise = valueNoise(size, 32, 77);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * threads * 2 * Math.PI, v = (y / size) * threads * 2 * Math.PI;
    const over = Math.sin(u / 2) * Math.sin(v / 2) > 0;          // warp/weft over-under
    const thread = over ? 0.5 + 0.5 * Math.cos(v) : 0.5 + 0.5 * Math.cos(u);
    h[y * size + x] = thread * 0.8 + noise[y * size + x] * 0.25;
  }
  return normalPixels(h, size, 1.4);
}
```

### 3.5 Upload to three

```ts
/** px in image order (row 0 = top). DataTexture uses row 0 = v=0 (bottom), so flip rows. */
export function makeDataTexture(px: Uint8Array, w: number, h: number, colorSpace: THREE.ColorSpace = THREE.NoColorSpace) {
  const flipped = new Uint8Array(px.length), row = w * 4;
  for (let y = 0; y < h; y++) flipped.set(px.subarray(y * row, (y + 1) * row), (h - 1 - y) * row);
  const t = new THREE.DataTexture(flipped, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;                 // or renderer.capabilities.getMaxAnisotropy()
  t.colorSpace = colorSpace;        // normal/roughness/AO/mottle: NoColorSpace (data)
  t.needsUpdate = true;
  return t;
}

/** Cached per texture id: { normal, roughness, ao } (512²). Plus singletons mottle (256²) and cotton (256²). */
export interface GrainMaps { normal: THREE.Texture; roughness: THREE.Texture; ao: THREE.Texture; normalPx: Uint8Array }
const grainCache = new Map<TextureId, GrainMaps>();
export function grainMaps(id: TextureId): GrainMaps {
  const hit = grainCache.get(id); if (hit) return hit;
  const { h, strength } = heightFor(id);
  const normalPx = normalPixels(h, 512, strength);
  const maps = {
    normal: makeDataTexture(normalPx, 512, 512),
    roughness: makeDataTexture(roughnessPixels(h, TEXTURES[id].roughness, id), 512, 512),
    ao: makeDataTexture(occlusionPixels(h, id), 512, 512),
    normalPx,
  };
  grainCache.set(id, maps);
  return maps;
}
```

**Per-material tiling.** three keeps `repeat` on the Texture object. Each material therefore needs its own `texture.clone()`; clones share the GPU source. Then set `clone.repeat.set(tiling, tiling)`. Cache clones by `(id, map, tiling)`.

```ts
const tiledCache = new Map<string, THREE.Texture>();
export function tiled(src: THREE.Texture, tiling: number): THREE.Texture {
  const key = `${src.uuid}:${tiling}`;
  let t = tiledCache.get(key);
  if (!t) { t = src.clone(); t.repeat.set(tiling, tiling); t.needsUpdate = true; tiledCache.set(key, t); }
  return t;
}
let mottleTex: THREE.Texture | undefined;
export const mottleTexture = () => (mottleTex ??= makeDataTexture(mottlePixels(), 256, 256));
let cottonTex: THREE.Texture | undefined;
export const cottonTexture = () => (cottonTex ??= makeDataTexture(cottonNormalPixels(), 256, 256)); // repeat 10 via tiled()

// Catalog lookups used below (values in §4.1):
// TEXTURES[id] = { name, subtitle, roughness, clearCoat, normalIntensity, tiling }
// HARDWARE[id] = { name, color: RGB (sRGB), roughness }
// const X = new THREE.Vector3(1,0,0), Y = new THREE.Vector3(0,1,0), Z = new THREE.Vector3(0,0,1);
```

### 3.6 Studio environment (lighting only, not the background)

This is a 256×128 equirect:

- warm-white top, grey horizon, dark ground;
- a key softbox at azimuth −0.7 / elevation 0.65;
- a rim softbox at azimuth 2.3 / elevation 0.35.

Directions are defined in world space, so generate directly in **three's** equirect convention, `u = atan2(dir.z, dir.x)/2π + 0.5` and `v = asin(dir.y)/π + 0.5`. That makes the axis-convention mismatch impossible.

```ts
export function studioEnvironment(): THREE.DataTexture {
  const W = 256, H = 128, px = new Uint8Array(W * H * 4);
  const top = [0.97, 0.97, 1.0], horizon = [0.8, 0.8, 0.84], ground = [0.3, 0.28, 0.29];
  const dirSK = (az: number, el: number): V3 => [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
  const key = dirSK(-0.7, 0.65), rim = dirSK(2.3, 0.35);   // key ≈ (−0.51, 0.61, 0.61): upper-left-front
  const ang = (d: V3, l: V3) => Math.acos(Math.min(1, dot(d, l)));
  for (let j = 0; j < H; j++) {                 // DataTexture row j = v (bottom→top), no flip needed
    const el = ((j + 0.5) / H - 0.5) * Math.PI;
    for (let i = 0; i < W; i++) {
      const phi = ((i + 0.5) / W - 0.5) * 2 * Math.PI;
      const d: V3 = [Math.cos(el) * Math.cos(phi), Math.sin(el), Math.cos(el) * Math.sin(phi)];
      let c: number[];
      if (el > 0) { const t = Math.pow(el / (Math.PI / 2), 0.6); c = horizon.map((h, k) => h + (top[k] - h) * t); }
      else { const t = Math.pow(-el / (Math.PI / 2), 0.5); c = horizon.map((h, k) => h + (ground[k] - h) * t); }
      const k = Math.exp(-Math.pow(ang(d, key) / 0.32, 2)) * 1.1 + Math.exp(-Math.pow(ang(d, key) / 0.1, 2)) * 1.6;
      const r = Math.exp(-Math.pow(ang(d, rim) / 0.25, 2)) * 0.6 + Math.exp(-Math.pow(ang(d, rim) / 0.08, 2)) * 1.0;
      const o = (j * W + i) * 4;
      for (let ch = 0; ch < 3; ch++) px[o + ch] = Math.trunc(Math.min(255, (c[ch] + k + r) * 255));
      px[o + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(px, W, H);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;   // SceneKit image was tagged sRGB
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;   // scene.environment = t (three PMREMs it automatically), scene.environmentIntensity = 1.05
}
```

To check the convention, render a polished palladium sphere. The bright softbox highlight should sit **upper-left, facing the camera**. If it is mirrored, negate `d[2]`.

*(Option)* The Swift clamps at 255, so the softboxes clip to white. If you want punchier hardware highlights, write a `HalfFloatType` texture without clamping. That is a deviation from the original.

### 3.7 Studio swatch previews (texture chips)

The studio UI's texture chips are small lit swatches drawn from the normal map. Port this to a 96×96 `<canvas>`, or produce a data URL.

```ts
/** Reproduces TexturePreview: normal map drawn into 256×256, top-left 96×96 used. */
export function texturePreview(id: TextureId, leatherHex: number): HTMLCanvasElement {
  const { normalPx } = grainMaps(id);
  // Downsample 512→256 (2×2 box filter; CoreGraphics used bilinear).
  const src = new Uint8Array(256 * 256 * 4);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) for (let c = 0; c < 3; c++) {
    let s = 0; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s += normalPx[((y * 2 + dy) * 512 + x * 2 + dx) * 4 + c];
    src[(y * 256 + x) * 4 + c] = s / 4;
  }
  const base = [(leatherHex >> 16 & 255) / 255, (leatherHex >> 8 & 255) / 255, (leatherHex & 255) / 255]; // sRGB, not linearised
  const L = normalize([-0.45, 0.55, 0.7]), Hh = normalize(add(L, [0, 0, 1]));
  const gloss = 1 - TEXTURES[id].roughness, bump = TEXTURES[id].normalIntensity;
  const size = 96, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!, img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * 256 + x) * 4;
    let n: V3 = [src[i] / 127.5 - 1, src[i + 1] / 127.5 - 1, src[i + 2] / 127.5 - 1];
    n = normalize([n[0] * bump, n[1] * bump, n[2]]);
    const fx = x / size - 0.35, fy = y / size - 0.3;
    const vignette = 1 - 0.35 * (fx * fx + fy * fy);
    const diffuse = 0.45 + 0.6 * Math.max(0, dot(n, L));
    const spec = Math.pow(Math.max(0, dot(n, Hh)), 8 + gloss * 60) * (0.1 + gloss * 0.6);
    const o = (y * size + x) * 4;
    for (let c = 0; c < 3; c++) img.data[o + c] = byte((base[c] * diffuse * vignette + spec) * 255);
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;   // shown clipped to a circle
}
```

---

## 4. Materials, lighting, camera

### 4.1 Catalog (`Catalog.swift`)

**Leathers.** Colours are sRGB hex. The default is **rose-sakura**. Display order:

| id | name | hex |
|---|---|---|
| noir | Noir | 0x1B1A1A |
| gold | Gold | 0xA9703C |
| etoupe | Etoupe | 0x8C7E73 |
| etain | Étain | 0x77726B |
| gris-tourterelle | Gris Tourterelle | 0xA59E95 |
| craie | Craie | 0xEAE4D6 |
| nata | Nata | 0xF2ECDF |
| biscuit | Biscuit | 0xD2B48D |
| trench | Trench | 0xC7B69B |
| chocolat | Chocolat | 0x4A2E22 |
| bleu-nuit | Bleu Nuit | 0x222A41 |
| bleu-jean | Bleu Jean | 0x7C9AC0 |
| bleu-royal | Bleu Royal | 0x2B4C9E |
| vert-cypres | Vert Cyprès | 0x2E3D33 |
| rouge-h | Rouge H | 0x6B2026 |
| rouge-casaque | Rouge Casaque | 0xC3202E |
| orange | Orange | 0xE66A2C |
| vert-criquet | Vert Criquet | 0x7FAD49 |
| rose-sakura | Rose Sakura | 0xF2CBD0 |
| rose-confetti | Rose Confetti | 0xF0A2B8 |
| rose-shocking | Rose Shocking | 0xE2509A |

**Leather textures.** The default is **togo**. Order is as listed.

- **Tiling** is repeats per scene unit, applied to the normal, roughness and AO maps.
- **Normal intensity** maps to three's `normalScale = (v, v)`.

| id | name | subtitle | roughness | clearcoat | normal intensity | tiling |
|---|---|---|---|---|---|---|
| togo | Togo | Pebbled | 0.84 | 0 | 0.4 | 8 |
| epsom | Epsom | Embossed | 0.72 | 0 | 0.3 | 8 |
| clemence | Clemence | Soft grain | 0.88 | 0 | 0.34 | 4.5 |
| swift | Swift | Smooth | 0.62 | 0.08 | 0.12 | 8 |
| chevre | Chèvre | Goatskin | 0.66 | 0 | 0.4 | 8 |
| box | Box | Glazed | 0.36 | 0.5 | 0.04 | 8 |
| croc | Porosus | Shiny crocodile | 0.3 | 0.55 | 0.75 | 2.6 |
| alligator | Alligator | Matte alligator | 0.6 | 0.08 | 0.8 | 1.9 |
| ostrich | Ostrich | Quill bumps | 0.74 | 0 | 0.45 | 2.2 |

**Hardware.** The default is **gold**. Colours are sRGB floats; all hardware has metalness 1.

| id | name | color (sRGB) | roughness |
|---|---|---|---|
| gold | Gold | (1.0, 0.80, 0.47) | 0.18 |
| brushedGold | Brushed Gold | (0.95, 0.78, 0.5) | 0.46 |
| roseGold | Rose Gold | (0.96, 0.72, 0.62) | 0.18 |
| permabrass | Permabrass | (0.86, 0.72, 0.48) | 0.28 |
| palladium | Palladium | (0.86, 0.86, 0.88) | 0.18 |
| brushedPalladium | Brushed Palladium | (0.8, 0.8, 0.82) | 0.46 |
| ruthenium | Ruthenium | (0.36, 0.36, 0.38) | 0.28 |
| black | So Black | (0.12, 0.12, 0.13) | 0.55 |

**Stitching** (thread colour). The default is **toneOnTone**.

| id | name | color |
|---|---|---|
| toneOnTone | Tone on tone | `mix(leather, white, 0.38)` (sRGB component mix) |
| craie | Craie contrast | (0.95, 0.93, 0.88) |
| noir | Noir contrast | (0.13, 0.12, 0.12) |
| gold | Gold thread | (0.83, 0.66, 0.36) |

**Scale:** range 0.45…2.2, default 1.0.

`NSColor.blended(withFraction:of:)` is a per-component linear interpolation **in sRGB space**. Do all colour mixing on sRGB tuples, then build `new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace)`.

### 4.2 Material set

```ts
type RGB = [number, number, number];
const hexRGB = (h: number): RGB => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
const mix = (a: RGB, b: RGB, f: number): RGB => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const col = (c: RGB) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
const WHITE: RGB = [1, 1, 1], BLACK: RGB = [0, 0, 0];

export function makeMaterials() {
  return {
    leather: new THREE.MeshPhysicalMaterial({ metalness: 0 }),        // body shell, bell, pleat folds
    trim: new THREE.MeshPhysicalMaterial({ metalness: 0 }),           // straps, tabs, hinge strip, side bands, loops
    flapTrim: new THREE.MeshPhysicalMaterial({ metalness: 0 }),       // = trim, separate so depthWrite can toggle
    handleLeather: new THREE.MeshStandardMaterial({ metalness: 0 }),
    interior: new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.85, side: THREE.DoubleSide }),
    flapInterior: new THREE.MeshStandardMaterial({ metalness: 0 }),
    edge: new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.35 }),
    thread: new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.75 }),
    metal: new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.2 }),
    cotton: new THREE.MeshStandardMaterial({ color: col([0.93, 0.9, 0.84]), roughness: 0.95, metalness: 0, side: THREE.DoubleSide }),
    slot: new THREE.MeshBasicMaterial({ color: col([0.06, 0.06, 0.06]) }),
  };
}
export type Materials = ReturnType<typeof makeMaterials>;

/** Port of BagRig.apply(leather:texture:hardware:stitching:). */
export function applyAppearance(M: Materials, leatherHex: number, tex: TextureId, hw: HardwareId, st: StitchingId) {
  const T = TEXTURES[tex], g = grainMaps(tex), mottle = mottleTexture();
  const color = hexRGB(leatherHex);

  for (const [m, tiling] of [[M.leather, T.tiling], [M.trim, T.tiling * 0.3], [M.flapTrim, T.tiling * 0.3]] as const) {
    m.color = col(color);
    m.roughness = 1;                                    // the map carries the absolute roughness
    m.roughnessMap = tiled(g.roughness, tiling);
    m.aoMap = tiled(g.ao, tiling);                      // three ≥ r152: uses the 'uv' channel by default
    m.aoMapIntensity = 1;
    m.map = tiled(mottle, tiling * 0.12);               // SceneKit "multiply" → albedo map × color
    m.normalMap = tiled(g.normal, tiling);
    m.normalScale.set(T.normalIntensity, T.normalIntensity);
    m.clearcoat = T.clearCoat;
    m.clearcoatRoughness = 0.12;
    m.needsUpdate = true;
  }

  // Interior lining: leather colour pushed toward a mauve-grey, then darkened.
  M.interior.color = col(mix(mix(color, [0.42, 0.38, 0.4], 0.5), BLACK, 0.3));
  M.interior.normalMap = tiled(g.normal, T.tiling * 0.3);
  M.interior.normalScale.set(T.normalIntensity * 0.7, T.normalIntensity * 0.7);

  M.edge.color = col(mix(color, BLACK, 0.18));          // painted edge (tranche)
  M.thread.color = col(stitchColor(st, color));
  M.metal.color = col(HARDWARE[hw].color);
  M.metal.roughness = HARDWARE[hw].roughness;

  // Handles: dry, matte, deeper grain so it reads on the thin rolls. No sheen.
  const ht = T.tiling * 1.25;
  M.handleLeather.color = col(color);
  M.handleLeather.map = tiled(mottle, T.tiling * 0.12);  // multiply keeps leather's transform
  M.handleLeather.normalMap = tiled(g.normal, ht);
  M.handleLeather.normalScale.setScalar(Math.min(1, T.normalIntensity * 1.9));
  M.handleLeather.roughnessMap = null;
  M.handleLeather.roughness = 0.97;
  M.handleLeather.aoMap = tiled(g.ao, ht);

  // Flap underside: chèvre lining in a deeper shade, own fine grain whatever the outside leather.
  const ch = grainMaps('chevre'), lt = TEXTURES.chevre.tiling * 0.35;   // 2.8
  M.flapInterior.color = col(mix([0.36, 0.33, 0.34], color, 0.12));
  M.flapInterior.normalMap = tiled(ch.normal, lt);
  M.flapInterior.normalScale.setScalar(0.6);
  M.flapInterior.aoMap = tiled(ch.ao, lt);
  M.flapInterior.roughness = 0.55;

  for (const m of Object.values(M)) m.needsUpdate = true;
}

function stitchColor(st: StitchingId, leather: RGB): RGB {
  switch (st) {
    case 'toneOnTone': return mix(leather, WHITE, 0.38);
    case 'craie': return [0.95, 0.93, 0.88];
    case 'noir': return [0.13, 0.12, 0.12];
    case 'gold': return [0.83, 0.66, 0.36];
  }
}
```

**Material per part:**

| part | material |
|---|---|
| body outer, bell, pleat folds | leather |
| body inner (rim, lining, floor) | interior |
| seam edge tubes | edge |
| all stitches | thread |
| handles | handleLeather |
| tabs, hinge strip, sangle straps and wraps, side bands, padlock strap and fold, clochette straps, handle loop | trim |
| lid and drop (top/front faces and cut edge) | flapTrim |
| lid and drop (underside/back faces) | flapInterior |
| feet, studs, touret, sangle plates and bars, shackle, lock body, ridges, key | metal |
| sangle slot holes | slot |
| dust bag | cotton |

Notes:

- **Edge and thread** have no maps.
- **Fresnel.** The handle's `fresnelExponent = 0` is a Blinn-only SceneKit setting. Ignore it.
- **Shadows.** SceneKit casts and receives shadows on all nodes by default, except the contact shadow. Set `castShadow = receiveShadow = true` on every bag mesh.
- **Depth trick while the flap swings.** Flap pieces have renderOrder 10, flap stitches 5, handles 20. While `0.02 < open < 0.98`, set `flapTrim.depthWrite = flapInterior.depthWrite = false`. The handles, drawn after, then stay in front instead of being sliced by the flap. Restore `true` otherwise.
- **Dust bag fade.** Dust-bag opacity is applied to the cotton material:
  - when opacity < 1: `transparent = true`, `opacity = o`, `depthWrite = false`;
  - when fully opaque: `transparent = false`, `depthWrite = true`.

### 4.3 Lights, renderer, camera

| SceneKit | three.js (intensities are starting points *(tune)*) |
|---|---|
| lightingEnvironment = studio env, intensity 1.05 | `scene.environment = studioEnvironment(); scene.environmentIntensity = 1.05` |
| background clear | `gl={{ alpha: true }}`, no `scene.background` |
| **key**: directional, intensity 700, color sRGB (0.98, 0.98, 1.0), pos (−1.6, 5.5, 3.5) → (0, 0.2, 0), casts shadow | `DirectionalLight(col([0.98,0.98,1]), 700/1000*π ≈ 2.2)`, target at (0, 0.2, 0) |
| shadowMapSize 1024, shadowRadius 10, 4 samples, shadow color alpha 0.22, bias 2, orthographicScale 1.4, zNear 0.1, zFar 20 | `shadow.mapSize.set(1024,1024)`; `shadow.camera` left/right/top/bottom ±1.4, near 0.1, far 20; `shadow.intensity = 0.22` (r165+); `shadow.radius = 4–10` with `PCFShadowMap` (or `VSMShadowMap`); `shadow.bias = −0.0005`, `shadow.normalBias = 0.01` *(tune)* |
| **rim**: directional 520, color (0.95, 0.97, 1), pos (3, 2.5, −4) → (0, 0.2, 0), no shadow | `DirectionalLight(col([0.95,0.97,1]), ≈1.63)` |
| **fill**: ambient 90 | `AmbientLight(0xffffff, ≈0.28)` |
| camera FOV 20 (vertical), near 0.1, far 30, pos (0, 0.62, 6), pitch −atan(0.67/6) | `PerspectiveCamera(20, aspect, 0.1, 30)`, position (0, 0.62, 6), `lookAt(0, −0.05, 0)` |
| SSAO intensity 0 | none |
| MSAA 4× | `antialias: true` |
| no HDR / tone mapping | `toneMapping: THREE.NoToneMapping` (R3F `flat`). R3F defaults to ACES, which washes out light leathers; keep NoToneMapping for parity, or AgX/Neutral as a deliberate restyle |
| output sRGB | default `outputColorSpace = SRGBColorSpace` |

The intensity mapping is SceneKit lumens ÷ 1000 × π, because three's physically-based lights drop the legacy π factor. Calibrate by eye against these widget renders:

- Craie Togo gold (closed);
- Rose Sakura Alligator palladium (side view).

Hero/icon preset, from `Snapshot.renderIcon`: rose-sakura / togo / gold, pivot yaw 0.32, FOV 15.

```tsx
<Canvas
  flat
  shadows={{ type: THREE.PCFShadowMap }}
  gl={{ antialias: true, alpha: true }}
  camera={{ fov: 20, near: 0.1, far: 30, position: [0, 0.62, 6] }}
  onCreated={({ camera, scene }) => {
    camera.lookAt(0, -0.05, 0);
    scene.environment = studioEnvironment();
    scene.environmentIntensity = 1.05;
  }}
>
  <ambientLight intensity={0.28} />
  <KeyLight />{/* directional at (-1.6,5.5,3.5), target (0,0.2,0) added to scene, shadow cfg above */}
  <directionalLight position={[3, 2.5, -4]} intensity={1.63} color={col([0.95, 0.97, 1])} />
  <BagRig />
</Canvas>
```

The original viewport was 400×380 pt, about square. Vertical FOV is fixed, so on wide canvases the bag keeps its height. On portrait/mobile, convert to a horizontal-FOV fit or pull the camera back.

---

## 5. Animation and state

### 5.1 `pose()` — port verbatim

`a` is open progress (0 closed … 1 open). Every opening sub-motion is driven from it via smoothsteps, in the real order:

1. twist the touret;
2. lift the sangle tips off and slide them aside;
3. roll the flap back over the back handle;
4. unfold the gussets (morph) and widen the mouth.

```ts
export const lidAngle = (a: number) => -3.3 * smoothstep(0.12, 1.0, a);   // rad about X, ends just past upright behind handles
export const dropTarget = (_a: number) => DROP_TILT;                       // flap is stiff: front keeps its angle to the lid

export interface PoseInput {
  open: number; dropAngle: number; lockAngle: number; clocheAngle: number; roll: number;
  frontHandleTilt?: number; backHandleTilt?: number; full?: number; flapFlex?: number;
  lockLift?: number; clocheLift?: number;
}

export function pose(r: Rig, p: PoseInput) {
  const a = p.open, fh = p.frontHandleTilt ?? 0, bh = p.backHandleTilt ?? 0, full = p.full ?? 0;
  const flapFlex = p.flapFlex ?? 0, lockLift = p.lockLift ?? 0, clocheLift = p.clocheLift ?? 0;
  const twist = smoothstep(0.0, 0.12, a);
  const lift = smoothstep(0.2, 0.6, a);
  const mouth = smoothstep(0.35, 0.95, a);

  // 1. Touret bar turns from upright (locked) to flat.
  r.twistBar.rotation.set(0, 0, (Math.PI / 2) * (1 - twist));

  // 2. Sangles ride on the front panel; tips lift off, swing aside, settle.
  const settle = smoothstep(0.3, 0.65, a);
  const panelTilt = DROP_TILT * (1 - 0.35 * mouth);
  r.sangleFrame.position.set(SANGLE_REST[0], SANGLE_REST[1], SANGLE_REST[2] + 0.02 * mouth - 0.008 * settle);
  r.sangleFrame.rotation.set(panelTilt, 0, 0);
  const tipLift = smoothstep(0.1, 0.24, a), aside = smoothstep(0.18, 0.4, a), down = smoothstep(0.34, 0.6, a);
  for (const s of r.sangles) {
    const up = tipLift * (1 - down);
    s.node.position.set(s.base[0], s.base[1], s.base[2] + 0.03 * up);
    s.node.rotation.set(0, s.side * 0.26 * up, 0);
  }
  for (const t of r.sangleTips) t.node.position.set(t.side * 0.1 * aside, 0, 0);
  for (const hole of r.slotHoles) hole.visible = !(aside < 0.35);

  // Flap stops writing depth while it swings past the handles.
  const passing = a > 0.02 && a < 0.98;
  r.M.flapTrim.depthWrite = !passing;
  r.M.flapInterior.depthWrite = !passing;

  // 3. Flap rolls back; its front hangs from the crease.
  r.flapHinge.position.set(HINGE_REST[0], HINGE_REST[1], HINGE_REST[2] - 0.03 * mouth);
  r.hingeStrip.position.set(HINGE_REST[0], HINGE_REST[1] - 0.012, HINGE_REST[2] + 0.004 - 0.03 * mouth);
  r.flapHinge.rotation.set(lidAngle(a) + flapFlex * (1 - lift), 0, 0);
  r.dropHinge.rotation.set(p.dropAngle, 0, 0);

  // 4. Gussets unfold, panels part, handles go with them.
  for (const m of r.morphMeshes) { m.morphTargetInfluences![0] = mouth; if (m.morphTargetInfluences!.length > 1) m.morphTargetInfluences![1] = full; }
  r.frontHandle.position.set(0, 0, 0.03 * mouth);
  r.backHandle.position.set(0, 0, -0.03 * mouth);
  r.frontArc.rotation.set(fh, 0, 0);
  r.backArc.rotation.set(bh, 0, 0);
  r.touret.position.set(TOURET_REST[0], TOURET_REST[1], TOURET_REST[2] + 0.02 * mouth);
  r.touret.rotation.set(DROP_TILT * (1 - 0.35 * mouth), 0, 0);

  // Padlock & clochette hang from the front handle; counter-rotate so they hang down.
  const qX = new THREE.Quaternion(), qZ = new THREE.Quaternion();
  const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
  r.lockPivot.position.fromArray(sub(r.lockRest, FRONT_ARC_ORIGIN));
  r.lockPivot.quaternion.copy(qX.setFromAxisAngle(X, CLOCHE_REST_TILT - lockLift - fh))
    .multiply(qZ.setFromAxisAngle(Z, p.lockAngle - p.roll + 0.06));
  r.clochePivot.position.fromArray(sub(r.clocheRest, FRONT_ARC_ORIGIN));
  r.clochePivot.quaternion.copy(qX.setFromAxisAngle(X, CLOCHE_REST_TILT - clocheLift - fh))
    .multiply(qZ.setFromAxisAngle(Z, p.clocheAngle - p.roll - 0.03));
}
```

Which morph meshes take which influence:

- The **body** and the **8 seam meshes** take `[mouth, full]`.
- The **dust cloth** has a single target and is driven by `setDust` instead. Keep it out of `morphMeshes`.

Timeline, from smoothstep windows on `a`:

| window of `a` | motion |
|---|---|
| 0–0.12 | twist |
| 0.10–0.24 | sangle tips lift |
| 0.18–0.40 | tips slide aside; slots show from aside ≥ 0.35 |
| 0.12–1.0 | lid rolls back to −3.3 rad |
| 0.20–0.60 | flex fades |
| 0.30–0.65 | sangles settle |
| 0.34–0.60 | tips come down |
| 0.35–0.95 | mouth opens: gussets, handles part by ±0.03, front panel straightens 35% |

### 5.2 `setDust(u)` — dust bag (0 = wrapped, 1 = off)

```ts
export function setDust(r: Rig, u: number, cordAngle = 0, roll = 0) {
  r.clochePivot.visible = !(u < 0.7);
  r.lockPivot.visible = !(u < 0.7);
  const loosen = smoothstep(0, 0.3, u), slump = smoothstep(0.2, 0.8, u), settle = smoothstep(0.6, 1, u);
  r.dustCloth.morphTargetInfluences![0] = loosen;          // drawstring lets go, top opens
  const spread = 1 + 0.14 * slump;
  r.dustBag.scale.set(spread, Math.max(0.12, 1 - 0.86 * slump), spread);   // crumples down
  r.dustBag.position.set(0, -0.12 * settle, 0);
  const opacity = 1 - smoothstep(0.7, 1, u);
  r.M.cotton.opacity = opacity; r.M.cotton.transparent = opacity < 1; r.M.cotton.depthWrite = opacity >= 1;
  r.dustBag.visible = !(u > 0.995);
  r.cords.forEach((cord, i) => {
    const s = i === 0 ? -1 : 1;
    cord.position.set(s * (0.035 + 0.25 * loosen), 0.838, 0.19 + 0.06 * loosen);
    cord.rotation.set(-0.25 * (1 - loosen), 0, cordAngle * (i === 0 ? 1 : 0.8) - roll + s * 0.1);
  });
}
```

### 5.3 Physics (`BagPhysics.swift`)

Units are screen points and seconds, independent of scene units. Integrate in substeps of ≤ 1/240 s. Clamp frame dt to `[1/240, 1/20]`; use 1/60 on the first frame.

```ts
export class Spring {
  constructor(public x = 0, public v = 0) {}
  step(target: number, k: number, c: number, dt: number) { this.v += (-k * (this.x - target) - c * this.v) * dt; this.x += this.v * dt; }
  isResting(target: number, tol = 1e-3) { return Math.abs(this.x - target) < tol && Math.abs(this.v) < tol * 4; }
}

/** Pendulum from a pivot that can accelerate. angle from straight down, CCW on screen. */
export class Pendulum {
  angle = 0; velocity = 0; acceleration = 0;
  step(length: number, gravity: number, ax: number, ay: number, damping: number, rest: number, drag: number, dt: number) {
    this.acceleration = -((gravity + ay) / length) * Math.sin(this.angle - rest)
      - (ax / length) * Math.cos(this.angle) - damping * this.velocity - drag * this.velocity * Math.abs(this.velocity);
    this.velocity += this.acceleration * dt;
    this.angle += this.velocity * dt;
  }
  get isResting() { return Math.abs(this.angle) < 1e-3 && Math.abs(this.velocity) < 4e-3; }
}

const ieeeRemainder = (x: number, y: number) => x - y * Math.round(x / y);   // Swift remainder(); ties negligible
const clampOpen = (x: number) => Math.min(1, Math.max(0, x));

export class BagPhysics {
  static gravity = 3800;
  static restYaw = 0.2;                 // three-quarter view, so the A-frame side shows
  scale = 1;
  accel = { x: 0, y: 0 };               // pivot acceleration (window motion in the widget; 0 on web unless emulated)
  swing = new Pendulum();
  yaw = new Spring(BagPhysics.restYaw); yawHome = BagPhysics.restYaw;
  pitch = new Spring(0); pitchHome = 0;
  lastTurn = -10;
  lock = new Pendulum(); cloche = new Pendulum();
  squash = new Spring(); flap = new Spring(); hover = new Spring(); hop = new Spring();
  flapTarget = 0;
  drop = new Spring(DROP_TILT);
  dust = new Spring(1); dustTarget = 1;
  lockLift = new Spring(); clocheLift = new Spring();
  grabTilt = 0; dragging = false;
  flex = new Spring();
  fullness = new Spring(); fullnessTarget = 0;
  frontHandle = new Spring(); backHandle = new Spring();
  hovering = false; time = 0;

  get frontHandleTarget() { return 0.45 * smoothstep(0.3, 0.85, clampOpen(this.flap.x)); }   // flops forward when open
  get backHandleTarget() { return -0.14 * smoothstep(0.3, 0.85, clampOpen(this.flap.x)); }   // leans back
  get dropTarget() { return dropTarget(clampOpen(this.flap.x)); }

  step(dt: number) {
    this.time += dt;
    const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / sub;
    const length = 115 * this.scale;
    const g = BagPhysics.gravity;
    for (let s = 0; s < sub; s++) {
      this.swing.step(length, g, this.accel.x, this.accel.y, 1.6, this.dragging ? this.grabTilt : 0, 0.9, h);
      this.flex.step(Math.max(-0.1, Math.min(0.1, -this.accel.y * 0.000012)), 140, 8, h);
      if (Math.abs(this.swing.angle) > 0.95) this.swing.velocity -= (this.swing.angle - Math.sign(this.swing.angle) * 0.95) * 60 * h;

      const pivotAccel = (radius: number) => {
        const rr = radius * this.scale;
        return { x: this.accel.x + rr * this.swing.acceleration * Math.cos(this.swing.angle),
                 y: this.accel.y + rr * this.swing.acceleration * Math.sin(this.swing.angle) };
      };
      // Padlock: heavier & quicker. Clochette + key: lazier.
      const pl = pivotAccel(60), pc = pivotAccel(64);
      this.lock.step(52 * this.scale, g, pl.x, pl.y, 3.8, 0, 0.6, h);
      this.cloche.step(82 * this.scale, g, pc.x, pc.y, 2.6, 0, 0.4, h);
      // They swing out from the bag when it lurches, never into it.
      this.lockLift.v += (-this.accel.y * 0.00005 + Math.abs(this.swing.velocity) * 0.25) * h;
      this.clocheLift.v += (-this.accel.y * 0.00008 + Math.abs(this.swing.velocity) * 0.35) * h;
      this.lockLift.step(0, 95, 7, h);
      this.clocheLift.step(0, 55, 4.5, h);
      if (this.lockLift.x < 0) { this.lockLift.x = 0; this.lockLift.v = Math.max(0, this.lockLift.v) * -0.3; }
      if (this.clocheLift.x < 0) { this.clocheLift.x = 0; this.clocheLift.v = Math.max(0, this.clocheLift.v) * -0.3; }
      this.lockLift.x = Math.min(this.lockLift.x, 0.7);
      this.clocheLift.x = Math.min(this.clocheLift.x, 0.8);
      for (const p of [this.lock, this.cloche]) if (Math.abs(p.angle) > 0.9) { p.angle = Math.sign(p.angle) * 0.9; p.velocity *= -0.3; }

      // Yaw: spins freely while being turned; once let go it holds wherever it ended up.
      const lean = 0;   // widget: while dragging, clamp(−filteredVelocity.x*0.00012, ±0.35)
      const turning = this.time - this.lastTurn < 0.35 || Math.abs(this.yaw.v) > 0.8;
      this.yaw.v += 0.06 * this.swing.acceleration * h;
      if (turning) { this.yaw.v -= this.yaw.v * 2.2 * h; this.yawHome = this.yaw.x; }
      else {
        const offset = ieeeRemainder(this.yaw.x - (this.yawHome + lean), 2 * Math.PI);
        this.yaw.v += (-16 * offset - 3.2 * this.yaw.v) * h;
      }
      this.yaw.x += this.yaw.v * h;
      this.pitch.step(this.pitchHome, 60, 11, h);

      this.squash.step(0, 340, 10, h);
      this.hop.step(0, 220, 9, h);
      this.flap.step(this.flapTarget, 22, 9.4, h);            // open/close: ~1 s, slightly underdamped
      this.drop.step(this.dropTarget, 70, 5.5, h);            // flap front sways from the crease
      this.dust.step(this.dustTarget, 14, 7.5, h);            // unwrap: ~1.5 s
      this.fullness.step(this.fullnessTarget, 30, 8, h);
      const lurch = -this.pitch.v * 0.4;
      this.frontHandle.v += lurch * h * 60;
      this.backHandle.v -= lurch * h * 60;
      this.frontHandle.step(this.frontHandleTarget, 38, 4.2, h);
      this.backHandle.step(this.backHandleTarget, 45, 5, h);
      this.hover.step(this.hovering ? 1 : 0, 210, 24, h);
    }
  }

  // Kicks
  jiggle(strength = 1) {
    this.squash.v += 2.4 * strength;
    this.frontHandle.v += 1.6 * strength; this.backHandle.v -= 1.0 * strength;
    this.lock.velocity += 2.2 * strength; this.cloche.velocity -= 1.6 * strength;
    this.lockLift.v += 1.2 * strength; this.clocheLift.v += 1.8 * strength;
  }
  tap() { this.hop.v += 2.2; this.jiggle(0.8); }
  tilt(amount: number) { this.pitchHome = Math.min(0.6, Math.max(-0.35, this.pitchHome + amount)); }
  spin(amount: number) { this.lastTurn = this.time; this.yaw.v += amount; }

  /** Port of Swift isSettled (window-motion terms dropped). */
  get isSettled() {
    return !this.dragging && this.swing.isResting && this.lock.isResting && this.cloche.isResting
      && Math.abs(ieeeRemainder(this.yaw.x - this.yawHome, 2 * Math.PI)) < 1e-3 && Math.abs(this.yaw.v) < 4e-3
      && this.pitch.isResting(this.pitchHome) && this.squash.isResting(0) && this.hop.isResting(0)
      && this.flap.isResting(this.flapTarget) && this.hover.isResting(this.hovering ? 1 : 0)
      && this.drop.isResting(this.dropTarget) && this.dust.isResting(this.dustTarget)
      && this.fullness.isResting(this.fullnessTarget) && this.flex.isResting(0)
      && this.lockLift.isResting(0) && this.clocheLift.isResting(0)
      && this.frontHandle.isResting(this.frontHandleTarget) && this.backHandle.isResting(this.backHandleTarget);
  }
}
```

**Applying physics to the scene each frame** (port of `BagController.apply`):

```ts
export function applyFrame(r: Rig, ph: BagPhysics, idleFloat: boolean) {
  const t = ph.time;
  const bob = idleFloat ? Math.sin(t * 1.15) * 0.018 : 0;
  const sway = idleFloat ? Math.sin(t * 0.8 + 1) * 0.014 : 0;
  const drift = idleFloat ? Math.sin(t * 0.37) * 0.06 : 0;
  r.pivot.position.set(0, 0.5 + bob + ph.hop.x * 0.12, 0);
  const roll = ph.swing.angle + sway;
  r.pivot.quaternion.setFromAxisAngle(Z, roll)
    .multiply(new THREE.Quaternion().setFromAxisAngle(X, ph.pitch.x))
    .multiply(new THREE.Quaternion().setFromAxisAngle(Y, ph.yaw.x + drift));
  const squash = ph.squash.x * 0.06, grow = 1 + ph.hover.x * 0.03;
  r.bag.scale.set(grow * (1 + squash * 0.5) * WIDTH_SCALE, grow * (1 - squash), grow * (1 + squash * 0.5));
  setDust(r, ph.dust.x, ph.cloche.angle, roll);
  pose(r, {
    open: clampOpen(ph.flap.x), dropAngle: ph.drop.x, lockAngle: ph.lock.angle, clocheAngle: ph.cloche.angle,
    roll, frontHandleTilt: ph.frontHandle.x, backHandleTilt: ph.backHandle.x,
    full: Math.max(0, ph.fullness.x), flapFlex: ph.flex.x, lockLift: ph.lockLift.x, clocheLift: ph.clocheLift.x,
  });
}
// R3F: useFrame((_, delta) => { ph.step(Math.min(1/20, Math.max(1/240, delta))); applyFrame(rig, ph, idleFloat); });
```

### 5.4 What to port for a web configurator

**Port these:**

- **Open/close.** Set `flapTarget` 0/1 via the flap spring (k 22, c 9.4). Include the full pose sequence, flap-front sway (drop spring), handles flopping (front +0.45 rad, back −0.14 when open), and padlock/clochette pendulums. Add a `jiggle(0.4)` on toggle; the widget also flipped `heldOpen`. This is the signature interaction.
- **Turntable.**
  - Yaw rests at 0.2 (three-quarter view).
  - `spin(v)` adds angular velocity. While turning (within 0.35 s of the last input, or |v| > 0.8) the spin decays at 2.2/s and `yawHome` follows. After that it springs to where it was left (k 16, c 3.2).
  - Map pointer-drag dx and wheel to `spin()`. The widget used `dx * 0.012` for trackpad deltas and `dx * 0.15` for mouse wheel lines; vertical wheel used `−dy`.
  - Arrow keys: ←/→ `spin(∓1.4)`, ↑/↓ `tilt(∓0.12)`. Shift+wheel tilts by `delta * 0.5`. Pitch home is clamped to [−0.35, 0.6] (k 60, c 11).
- **Option-change feedback.** On any leather/texture/hardware/stitching change, call `jiggle(0.4)`. It squashes, bobs the handles and swings the charms.
- **Hover.** `hovering = true` when the pointer raycasts onto the bag. This scales it up 3% (k 210, c 24). The widget also showed an open-hand cursor.
- **Idle float** (default on): bob, sway and drift from §5.3. Optional `prefers-reduced-motion` guard.
- **Dust-bag reveal** as an intro.
  - Start with `inDustBag` true: `dust.x = 0`, no animation at load.
  - The user clicks (pill text: "Open me") → `dustTarget = 1`, `jiggle(1.2)`, `hop.v += 1.5`.
  - Re-wrapping (toggle on) sets `flapTarget = 0`, then `dustTarget = 0`.
- **Optional "stuffed" slider.** `fullnessTarget` 0…1 drives the full morph. The widget used `1 − exp(−itemCount/14)`.

**Skip these** (desktop-widget specific):

- window drag/throw/bounce physics (origin, velocity, friction `exp(−2.4dt)`, restitution 0.5, max speed 4200);
- `grabTilt`, accel filtering (0.03 s / 0.06 s, limit 26000·scale), `lean`;
- file drag-and-drop with falling icons;
- the count pill ("Empty" / "N things inside" / "Toss it in");
- always-on-top, open at login, updater, menu bar, "Bring here", "Empty bag", Quit.

To keep a little of the charm, emulate a pivot "jerk" by briefly setting `accel` on clicks. Alternatively `jiggle()` covers most of it.

**Widget click semantics:**

| input | action |
|---|---|
| single click (< 0.35 s, moved < 3 pt) | unwrap the dust bag if wrapped, otherwise toggle open |
| double-click | opens the studio, and undoes the first click's open/close toggle |
| right-click | toggles the studio |

On the web the studio is likely always visible, so a click just toggles open/close.

**Render loop.** The widget paused rendering when settled, or dropped to 24 fps with idle float on. With R3F, use `frameloop="always"` while idle float is on. Otherwise use `"demand"` and call `invalidate()` until `isSettled`; port that conjunction from the Swift `isSettled`, with each spring at its target.

---

## 6. Studio UI (`StudioView.swift`)

A 300 pt-wide vertical stack of "liquid glass" cards, spaced 10 pt apart:

1. **Colour** (card radius 26, padding 14):
   - a 7-column grid of all 21 leathers, in catalogue order, 12 pt row spacing;
   - each swatch is a flat circle of the leather colour;
   - tooltip = colour name.
2. **Leather** (card radius 30, padding 12 h / 10 v):
   - one row of 9 texture chips;
   - each chip is the lit swatch preview (§3.7) **re-rendered in the currently selected colour**, clipped to a circle;
   - tooltip "`Name — Subtitle`", e.g. "Togo — Pebbled".
3. **Hardware & thread** (card radius 26):
   - Row 1: 8 hardware chips, each a metallic gradient circle. Tooltip = name.
     - Gold uses its own gradient: (1, 0.92, 0.68) → (0.86, 0.66, 0.3) → (0.98, 0.84, 0.52), top-left → bottom-right.
     - The others use `[mix(c, white, .45), mix(c, black, .3), c]`, top-left → bottom-right.
   - Row 2: 4 stitching chips. Each is a leather-coloured circle with a dashed inner ring, inset 6 pt. Ring: stroke 1.6, round caps, dash [2.6, 2.4], in the thread colour (computed against the current leather). Tooltip = stitching name.
4. **Settings** (a collapsible chevron capsule that morphs into a panel with a spring, response 0.48, damping 0.74):

   | control | type | notes |
   |---|---|---|
   | Size | slider 0.45–2.2 | hint: "You can also pinch the bag, or ⌥-scroll over it" |
   | In dust bag | toggle | |
   | Float gently | toggle | default on |
   | Stay above windows | toggle | widget-only |
   | Open at login | toggle | widget-only |
   | Version / Check for updates | | widget-only |
   | Bring here / Empty bag / Quit | icon buttons | widget-only |

**Swatch ("Enamel") styling** — copy this for the web:

- 26 px circle fill, with a glaze overlay: linear gradient top-left → bottom-right, white 38% → clear → black 10%.
- 0.5 px black-8% inner stroke.
- Shadow: black 12%, blur 2, y 1. When selected: black 22%, blur 5, y 3.
- Selection: a 33 px ring in the gold gradient, 1.2 px stroke. It fades and scales in from 0.85; the swatch scales to 1.04 and lifts 1 px.
- Hover: scale 1.06.
- Hit area: 34 px.
- Springs: response 0.3, damping 0.7.

**Glass card:**

- frosted backdrop (`backdrop-filter: blur(...) saturate(...)`);
- white 7% fill;
- top highlight gradient, white 30% → 6% → clear by 45% height, `plus-lighter` blend;
- 1 px border gradient, white 90% / 25% / 8% / 35% from top to bottom;
- inner 0.5 px black-6% hairline;
- shadows: black 16% blur 22 y 10, plus black 6% blur 2 y 1.

**Selection behaviour.**

- Each tap performs a haptic "alignment" tick (skip on the web, or use `navigator.vibrate`).
- The change is wrapped in a spring animation (response 0.32, damping 0.78).
- The 3D bag applies the new appearance immediately and gets `jiggle(0.4)`.

**State and persistence** (UserDefaults → localStorage). Keys and defaults:

| key | default |
|---|---|
| `leather` | `"rose-sakura"` |
| `texture` | `"togo"` |
| `hardware` | `"gold"` |
| `stitching` | `"toneOnTone"` |
| `scale` | `1.0`, clamped |
| `idleFloat` | `true` |
| `inDustBag` | `true` on first visit |

Unknown ids fall back to the defaults.

**Configuration space:** 21 colours × 9 leathers × 8 hardware × 4 threads = **6,048 combinations**, plus size, dust bag and float.

---

## 7. Gotchas checklist

- **Smoothstep argument order** is `(edge0, edge1, x)` everywhere.
- **`spow`** keeps the sign; it is used for the superellipse and the handle arcs.
- **Lid orientation.** The lid shape is in (x, depth-from-hinge) and is rotated +π/2 about X. Its `outerIsPositiveZ = false` is what puts flapTrim on top. The drop shape is unrotated and uses `outerIsPositiveZ = true`.
- **Charm parenting.** `lockPivot`, `clochePivot` and the handle loop are children of **frontArc**, with positions relative to `FRONT_ARC_ORIGIN`. Tabs and studs are children of `frontHandle`/`backHandle`.
- **Body UVs** are computed **before** `relief`. Lining sections drop `bulge`. Seams and pleat folds don't use the open/full relief; only the body shell does, and pleat folds call `relief` directly.
- **The slot material** used on the sangles is the local one (0.06 grey). The class property with 0.08 is unused there.
- **Cut-piece edges.** The SceneKit SCNShape chamfer faces took the front/back materials. `regroupByFacing` reproduces that with a |n.z| > 0.5 threshold.
- **Normal map Y convention.** The generators produce OpenGL-convention maps **after the row flip** in `makeDataTexture`. Do not also set `flipY`. If the grain looks inverted (lit from below), flip the green channel or the `normalScale.y` sign.
- **Morph bounds.** Morphs need `frustumCulled = false`, or a padded `boundingSphere`.
- **Leather shading.** With `roughnessMap`, set `material.roughness = 1`, since three multiplies the two. The base roughness per leather is baked into the map. AO maps in three affect only indirect/environment light, which matches SceneKit.
- **Index buffer size.** The body has about 3 × 27 × 257 + extras vertices (around 10k), so Uint16 indices suffice. The dust cloth has 13 × 201 vertices. Large `push(...arr)` spreads can blow the stack; use loops.
