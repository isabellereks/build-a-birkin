/**
 * The live stage, imperatively: owns the rig, studio, physics, camera framing, interaction and
 * plate-note visibility. React (stage-canvas.tsx) only mounts `root` and forwards events.
 */
import * as THREE from "three";
import type { BirkinConfig } from "@/lib/types";
import { appearanceFor, shapeKey, type Appearance } from "./appearance";
import { applyAppearance } from "./materials";
import { applyFrame, BagPhysics } from "./motion";
import { buildRig, setHardwareVisible, type NoteId, type Rig } from "./rig";
import { createStudio, framingFor, placeCamera, type Framing } from "./studio";
import { ensureGrains, hasGrains } from "./textures";

const RES = 512;
export const REST_YAW = 0.34;
const REST_ELEVATION = 0.12;
const ELEVATION_RANGE: [number, number] = [0.02, 0.42];

const _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3();
const raycaster = new THREE.Raycaster();

function isShown(o: THREE.Object3D) {
  for (let n: THREE.Object3D | null = o; n; n = n.parent) if (!n.visible) return false;
  return true;
}

interface Drag { id: number; x: number; y: number; yaw: number; el: number; t: number; v: number; width: number; mouse: boolean }

export class StageEngine {
  readonly root = new THREE.Group();
  readonly studio = createStudio(2048);
  readonly physics = new BagPhysics(REST_YAW);
  private noteIds: NoteId[];
  private marks: (HTMLElement | null)[] = [];
  private rig: Rig | null = null;
  private rigKey = "";
  private ap: Appearance | null = null;
  private apKey = "";
  private appliedOnce = false;
  private opened: boolean | null = null;
  private reduced = false;
  private notesOn = false;
  private elevation = REST_ELEVATION;
  private elevationTarget = REST_ELEVATION;
  private aspect = 1;
  private vw = 1;
  private vh = 1;
  private narrow = false;
  private framing: Framing | null = null;
  private drag: Drag | null = null;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  private frameCount = 0;
  private firstFrameSent = false;
  private invalidate: () => void = () => {};
  private onFirstFrame: () => void = () => {};

  setInvalidate(fn: () => void) { this.invalidate = fn; }
  setOnFirstFrame(fn: () => void) { this.onFirstFrame = fn; }

  constructor(noteIds: NoteId[]) {
    this.noteIds = noteIds;
    this.root.add(this.studio.group);
  }

  /* ── configuration ─────────────────────────────────────────────────── */

  setReduced(reduced: boolean) {
    this.reduced = reduced;
    this.physics.idleSettle = !reduced;
    this.invalidate();
  }

  setConfig(config: BirkinConfig) {
    const ap = appearanceFor(config);
    const key = JSON.stringify(ap);
    if (key === this.apKey) return;
    this.apKey = key;
    this.ap = ap;
    const sKey = shapeKey(ap.shape);
    if (sKey !== this.rigKey) {
      let old = this.rig;
      if (old && !old.root.visible) {
        // Never shown: drop it, and carry over whatever it was replacing.
        const shownBefore = old.root.userData.replaces as Rig | undefined;
        this.root.remove(old.root);
        old.dispose();
        old = shownBefore ?? null;
      }
      const rig = buildRig(ap.shape);
      rig.root.visible = false;
      this.rig = rig;
      this.rigKey = sKey;
      this.physics.handleScale = ap.shape.handleRise;
      this.studio.fit(rig);
      this.framing = null;
      // Keep the old rig on screen until the new one is dressed.
      this.root.add(rig.root);
      if (old) rig.root.userData = { replaces: old };
    }
    const rig = this.rig!;
    const apply = () => {
      if (this.ap !== ap || this.rig !== rig) return;
      applyAppearance(rig.M, ap, RES);
      setHardwareVisible(rig, !ap.hideHardware);
      const old = rig.root.userData.replaces as Rig | undefined;
      if (old) {
        this.root.remove(old.root);
        old.dispose();
        rig.root.userData = {};
      }
      rig.root.visible = true;
      if (this.appliedOnce && !this.reduced) this.physics.jiggle(0.4);
      this.appliedOnce = true;
      this.invalidate();
    };
    if (hasGrains(ap.recipes, RES)) apply();
    else void ensureGrains(ap.recipes, RES).then(apply);
  }

  setOpen(open: boolean) {
    if (this.opened === open) return;
    const first = this.opened === null;
    this.opened = open;
    this.physics.flapTarget = open ? 1 : 0;
    if (first || this.reduced) this.physics.snap();
    else this.physics.jiggle(0.4);
    this.invalidate();
  }

  setNotes(on: boolean) {
    this.notesOn = on;
    this.invalidate();
  }

  setMark(i: number, el: HTMLElement | null) {
    this.marks[i] = el;
  }

  setViewport(width: number, height: number) {
    this.aspect = width / Math.max(1, height);
    this.vw = width;
    this.vh = height;
    this.narrow = width < 640;
    this.framing = null;
    this.invalidate();
  }

  /* ── interaction ───────────────────────────────────────────────────── */

  pointerDown(id: number, x: number, y: number, width: number, mouse: boolean) {
    this.drag = { id, x, y, yaw: this.physics.yaw.x, el: this.elevationTarget, t: performance.now(), v: 0, width, mouse };
    this.physics.dragging = true;
    this.physics.dragTo(this.physics.yaw.x, 0);
    this.invalidate();
  }

  pointerMove(id: number, x: number, y: number) {
    const d = this.drag;
    if (!d || d.id !== id) return;
    const k = (Math.PI * 1.6) / Math.max(320, d.width);
    const yaw = d.yaw + (x - d.x) * k;
    const now = performance.now();
    const dt = Math.max(1, now - d.t) / 1000;
    d.v = d.v * 0.6 + ((yaw - this.physics.yaw.x) / dt) * 0.4;
    d.t = now;
    this.physics.dragTo(yaw, 0);
    if (d.mouse) this.elevationTarget = THREE.MathUtils.clamp(d.el + (y - d.y) * 0.004, ...ELEVATION_RANGE);
    this.invalidate();
  }

  pointerUp(id: number) {
    const d = this.drag;
    if (!d || d.id !== id) return;
    this.drag = null;
    this.physics.dragging = false;
    const stale = performance.now() - d.t > 90;
    this.physics.dragTo(this.physics.yaw.x, this.reduced || stale ? 0 : THREE.MathUtils.clamp(d.v, -9, 9));
    this.invalidate();
  }

  /** Returns true if the key was handled. */
  key(key: string): boolean {
    if (key === "ArrowLeft" || key === "ArrowRight") {
      const dir = key === "ArrowLeft" ? -1 : 1;
      if (this.reduced) this.physics.dragTo(this.physics.yaw.x + dir * 0.4, 0);
      else this.physics.spin(dir * 1.4);
    } else if (key === "ArrowUp" || key === "ArrowDown") {
      this.elevationTarget = THREE.MathUtils.clamp(this.elevationTarget + (key === "ArrowUp" ? 0.06 : -0.06), ...ELEVATION_RANGE);
    } else return false;
    this.invalidate();
    return true;
  }

  /* ── frame ─────────────────────────────────────────────────────────── */

  frame(delta: number, camera: THREE.PerspectiveCamera) {
    const rig = this.rig;
    if (!rig || !this.appliedOnce) return;
    const shown = rig.root.visible ? rig : (rig.root.userData.replaces as Rig | undefined) ?? rig;
    const dt = Math.min(1 / 20, Math.max(1 / 240, delta));
    const ph = this.physics;
    ph.step(dt);
    if (this.reduced) { ph.snap(); ph.yaw.v = 0; }
    applyFrame(shown, ph);
    this.elevation += (this.elevationTarget - this.elevation) * (this.reduced ? 1 : Math.min(1, dt * 9));
    this.framing ??= framingFor(rig, this.aspect, { fill: this.narrow ? 0.6 : 0.58, lift: this.narrow ? 0.1 : 0.06 });
    placeCamera(camera, this.framing, this.elevation);
    this.updateNotes(shown, camera);

    const elevating = Math.abs(this.elevationTarget - this.elevation) > 1e-4;
    if (!ph.isSettled || elevating) this.invalidate();
    else {
      const due = ph.settleDueIn;
      if (due !== null && !this.settleTimer) {
        this.settleTimer = setTimeout(() => { this.settleTimer = null; this.invalidate(); }, due * 1000 + 30);
      }
    }
    if (!this.firstFrameSent) {
      this.firstFrameSent = true;
      requestAnimationFrame(() => this.onFirstFrame());
    }
  }

  private updateNotes(rig: Rig, camera: THREE.Camera) {
    if (!this.notesOn) {
      for (const el of this.marks) if (el) el.style.opacity = "0";
      return;
    }
    const check = this.frameCount++ % 2 === 0;
    rig.bag.getWorldPosition(_o);
    this.noteIds.forEach((id, i) => {
      const el = this.marks[i];
      const anchor = rig.anchors[id];
      if (!el) return;
      anchor.getWorldPosition(_p);
      _s.copy(_p).project(camera);
      el.style.transform = `translate(${((_s.x + 1) / 2) * this.vw}px, ${((1 - _s.y) / 2) * this.vh}px) translate(-50%, -50%)`;
      if (!check) return;
      let show = isShown(anchor);

      if (show) {
        // Facing: the anchor sits on the camera's side of the bag.
        _c.copy(camera.position).sub(_p);
        _d.copy(_p).sub(_o);
        _d.y = 0; _c.y = 0;
        show = _d.lengthSq() < 1e-6 || _d.dot(_c) > 0;
      }
      if (show && id !== "clous") {
        const dist = camera.position.distanceTo(_p);
        raycaster.set(camera.position, _d.copy(_p).sub(camera.position).normalize());
        raycaster.far = dist;
        const hit = raycaster.intersectObjects(rig.occluders, false)[0];
        show = !hit || hit.distance > dist - 0.045 * rig.shape.sy;

      }
      el.style.opacity = show ? "1" : "0";
    });
  }

  /** Frees GPU resources; three re-uploads them if the engine is used again (StrictMode remount). */
  dispose() {
    if (this.settleTimer) clearTimeout(this.settleTimer);
    const old = this.rig?.root.userData.replaces as Rig | undefined;
    old?.dispose();
    this.rig?.dispose();
    this.studio.dispose();
  }
}
