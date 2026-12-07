/**
 * Material set and appearance application (port of BagRig.apply, spec §4.2), extended with a
 * small shader patch for colour zones that ignore part boundaries: the Himalaya / ombré
 * gradient (by bag-space height), gussets in a second colour, and casaque colour blocks.
 */
import * as THREE from "three";
import { mix, WHITE, type Appearance, type PartLook, type RGB } from "./appearance";
import { mottleTexture, surfaceMaps, tiled } from "./textures";

export const col = (c: RGB) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);

/** Shared by every zone-patched material of one rig: inverse of the bag node's world matrix. */
export interface ZoneShared { bagInv: { value: THREE.Matrix4 } }

interface ZoneUniforms {
  uZoneMode: { value: number };
  uZoneB: { value: THREE.Color };
  uZoneRange: { value: THREE.Vector2 };
}

type Patched<M extends THREE.Material> = M & { userData: { zone: ZoneUniforms } };

function patchZones<M extends THREE.MeshStandardMaterial>(m: M, shared: ZoneShared): Patched<M> {
  const zone: ZoneUniforms = {
    uZoneMode: { value: 0 },
    uZoneB: { value: new THREE.Color() },
    uZoneRange: { value: new THREE.Vector2(0, 1) },
  };
  m.userData.zone = zone;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uBagInv = shared.bagInv;
    Object.assign(shader.uniforms, zone);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 uBagInv;\nvarying vec3 vBagPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvBagPos = (uBagInv * modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uZoneMode;
uniform vec3 uZoneB;
uniform vec2 uZoneRange;
varying vec3 vBagPos;
vec3 zoneColour(vec3 a) {
  if (uZoneMode < 0.5) return a;
  float y = vBagPos.y;
  if (uZoneMode < 1.5) {
    float t = smoothstep(uZoneRange.x, uZoneRange.y, y);
    return mix(a, uZoneB, t);
  }
  float w = 0.92 + 0.08 * pow(1.0 - clamp(y / 0.733, 0.0, 1.0), 1.6);
  float side = smoothstep(0.86, 0.93, abs(vBagPos.x) / (0.5 * w));
  if (uZoneMode < 2.5) return mix(a, uZoneB, side);
  // Casaque: front panel split down the middle, back mirrored, gussets follow their half.
  float s = (vBagPos.x >= 0.0) == (vBagPos.z >= 0.0) ? 1.0 : 0.0;
  float edge = smoothstep(-0.004, 0.004, abs(vBagPos.x) - 0.002);
  return mix(a, uZoneB, s * edge + (1.0 - edge) * 0.5);
}`,
      )
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", "vec4 diffuseColor = vec4( zoneColour( diffuse ), opacity );");
  };
  m.customProgramCacheKey = () => "bag-zone";
  return m as Patched<M>;
}

export function makeMaterials(shared: ZoneShared) {
  return {
    leather: patchZones(new THREE.MeshPhysicalMaterial({ metalness: 0 }), shared),
    trim: patchZones(new THREE.MeshPhysicalMaterial({ metalness: 0 }), shared),
    flapTrim: patchZones(new THREE.MeshPhysicalMaterial({ metalness: 0 }), shared),
    handleLeather: patchZones(new THREE.MeshPhysicalMaterial({ metalness: 0 }), shared),
    interior: new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.85, side: THREE.DoubleSide }),
    flapInterior: new THREE.MeshStandardMaterial({ metalness: 0 }),
    edge: new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.35 }),
    thread: new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.75 }),
    metal: new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.2 }),
    slot: new THREE.MeshBasicMaterial({ color: col([0.06, 0.06, 0.06]) }),
    shadow: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  };
}
export type Materials = ReturnType<typeof makeMaterials>;

function applyLook(m: Patched<THREE.MeshPhysicalMaterial>, look: PartLook, tilingScale: number, res: number, ap: Appearance, zoneHere: boolean, opts: { handle?: boolean } = {}) {
  const s = look.surface;
  const maps = surfaceMaps(s, res);
  const tiling = s.tiling * tilingScale;
  m.color = col(look.color);
  m.map = tiled(mottleTexture(s.mottle), Math.max(0.2, s.tiling * 0.12));
  m.normalMap = tiled(maps.normal, tiling);
  m.aoMap = tiled(maps.ao, tiling);
  m.aoMapIntensity = 1;
  if (opts.handle) {
    // Handles: dry, matte, deeper grain so it reads on the thin rolls.
    m.roughnessMap = null;
    m.roughness = Math.max(0.5, Math.min(0.97, s.roughness + 0.13));
    m.normalScale.setScalar(Math.min(1, s.normal * 1.9));
    m.clearcoat = s.clearcoat * 0.6;
  } else {
    m.roughnessMap = tiled(maps.roughness, tiling);
    m.roughness = 1;
    m.normalScale.set(s.normal, s.normal);
    m.clearcoat = s.clearcoat;
  }
  m.clearcoatRoughness = s.clearcoatRoughness;
  // Leather glows softly at grazing angles; that is what gives dark leathers their form.
  m.sheen = s.sheen ?? 1;
  m.sheenRoughness = 0.5;
  m.sheenColor = col(mix(look.color, WHITE, 0.55)).multiplyScalar(0.22);
  const z = m.userData.zone;
  if (zoneHere) {
    z.uZoneMode.value = ap.zone.mode;
    z.uZoneB.value.copy(col(ap.zone.b));
    z.uZoneRange.value.set(ap.zone.range[0], ap.zone.range[1]);
  } else {
    z.uZoneMode.value = 0;
  }
  m.needsUpdate = true;
}

/** Requires every recipe in `ap.recipes` to be ready (see ensureGrains). */
export function applyAppearance(M: Materials, ap: Appearance, res: number) {
  const z = ap.zone.mode !== 0;
  applyLook(M.leather, ap.body, 1, res, ap, z);
  // Boxes carry 0…1 UVs per face (≈ 0.05–0.5 units across), cut pieces carry scene units.
  applyLook(M.trim, ap.trim, 0.45, res, ap, z && ap.zone.allParts);
  applyLook(M.flapTrim, ap.flap, 1, res, ap, z && ap.zone.allParts);
  applyLook(M.handleLeather, ap.handles, 1.25, res, ap, z && ap.zone.allParts, { handle: true });

  const interiorGrain = surfaceMaps({ ...ap.body.surface, recipe: "chevre", tiling: 8, aoDepth: 0.16, roughness: 0.66, spread: 0.22 }, res);
  M.interior.color = col(ap.interior);
  M.interior.normalMap = tiled(interiorGrain.normal, 2.4);
  M.interior.normalScale.setScalar(0.25);

  const lining = surfaceMaps({ recipe: "chevre", tiling: 8, roughness: 0.66, spread: 0.22, aoDepth: 0.16, clearcoat: 0, clearcoatRoughness: 0.1, normal: 0.4, mottle: 1 }, res);
  M.flapInterior.color = col(ap.flapInterior);
  M.flapInterior.normalMap = tiled(lining.normal, 2.8);
  M.flapInterior.normalScale.setScalar(0.6);
  M.flapInterior.aoMap = tiled(lining.ao, 2.8);
  M.flapInterior.roughness = 0.55;

  M.edge.color = col(ap.edge);
  M.thread.color = col(ap.thread);
  M.metal.color = col(ap.metal.color);
  M.metal.roughness = ap.metal.roughness;
  M.metal.metalness = ap.metal.metalness;
  if (ap.metal.sparkle) {
    const sp = surfaceMaps({ recipe: "sparkle", tiling: 1, roughness: 0.1, spread: 0.1, aoDepth: 0, clearcoat: 0, clearcoatRoughness: 0, normal: 1, mottle: 0 }, res);
    M.metal.normalMap = tiled(sp.normal, 3);
    M.metal.normalScale.setScalar(0.9);
  } else {
    M.metal.normalMap = null;
  }
  for (const m of Object.values(M)) m.needsUpdate = true;
}

export function disposeMaterials(M: Materials) {
  for (const m of Object.values(M)) m.dispose();
}
