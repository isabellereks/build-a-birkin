/**
 * Pose and physics (spec §5), the web subset: the bag sits on a seamless, so the hanging
 * swing, hop and window physics are dropped. Kept: flap open/close with the full pose timeline,
 * flap-front sway, handles flopping, padlock/clochette pendulums, jiggle, and a turntable yaw
 * with damped inertia and a gentle settle back to the three-quarter view.
 */
import * as THREE from "three";
import { smoothstep, sub } from "./geom";
import { CLOCHE_REST_TILT, DROP_TILT, FRONT_ARC_ORIGIN, HINGE_REST, SANGLE_REST, TOURET_REST, WIDTH_SCALE, type Rig } from "./rig";

export const lidAngle = (a: number) => -3.3 * smoothstep(0.12, 1.0, a);

export class Spring {
  constructor(public x = 0, public v = 0) {}
  step(target: number, k: number, c: number, dt: number) { this.v += (-k * (this.x - target) - c * this.v) * dt; this.x += this.v * dt; }
  isResting(target: number, tol = 1e-3) { return Math.abs(this.x - target) < tol && Math.abs(this.v) < tol * 4; }
  set(x: number) { this.x = x; this.v = 0; }
}

export class Pendulum {
  angle = 0; velocity = 0; acceleration = 0;
  step(length: number, gravity: number, damping: number, drag: number, dt: number) {
    this.acceleration = -(gravity / length) * Math.sin(this.angle) - damping * this.velocity - drag * this.velocity * Math.abs(this.velocity);
    this.velocity += this.acceleration * dt;
    this.angle += this.velocity * dt;
  }
  get isResting() { return Math.abs(this.angle) < 1e-3 && Math.abs(this.velocity) < 4e-3; }
}

const remainder = (x: number, y: number) => x - y * Math.round(x / y);
const clampOpen = (x: number) => Math.min(1, Math.max(0, x));

export class BagPhysics {
  static gravity = 3800;
  restYaw: number;
  yaw: Spring;
  yawHome: number;
  lastTurn = -10;
  dragging = false;
  settleAfter = 3.5;          // seconds idle before easing back to the rest view
  idleSettle = true;
  lock = new Pendulum(); cloche = new Pendulum();
  squash = new Spring(); flap = new Spring(); flapTarget = 0;
  drop = new Spring(DROP_TILT);
  lockLift = new Spring(); clocheLift = new Spring();
  frontHandle = new Spring(); backHandle = new Spring();
  handleScale = 1;
  /** Wall clock in seconds: the stage renders on demand, so frame time stops when idle. */
  clock: () => number = () => (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;

  constructor(restYaw = 0.32) {
    this.restYaw = restYaw;
    this.yaw = new Spring(restYaw);
    this.yawHome = restYaw;
  }

  get frontHandleTarget() { return (0.45 / this.handleScale) * smoothstep(0.3, 0.85, clampOpen(this.flap.x)); }
  get backHandleTarget() { return (-0.14 / this.handleScale) * smoothstep(0.3, 0.85, clampOpen(this.flap.x)); }

  step(dt: number) {
    const now = this.clock();
    const n = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / n;
    const g = BagPhysics.gravity;
    for (let s = 0; s < n; s++) {
      this.lock.step(52, g, 3.8, 0.6, h);
      this.cloche.step(82, g, 2.6, 0.4, h);
      this.lockLift.step(0, 95, 7, h);
      this.clocheLift.step(0, 55, 4.5, h);
      if (this.lockLift.x < 0) { this.lockLift.x = 0; this.lockLift.v = Math.max(0, this.lockLift.v) * -0.3; }
      if (this.clocheLift.x < 0) { this.clocheLift.x = 0; this.clocheLift.v = Math.max(0, this.clocheLift.v) * -0.3; }
      this.lockLift.x = Math.min(this.lockLift.x, 0.7);
      this.clocheLift.x = Math.min(this.clocheLift.x, 0.8);
      for (const p of [this.lock, this.cloche]) if (Math.abs(p.angle) > 0.9) { p.angle = Math.sign(p.angle) * 0.9; p.velocity *= -0.3; }

      // Turntable: free spin with inertia while turning; then hold; after a while, settle home.
      const sinceTurn = now - this.lastTurn;
      const turning = this.dragging || sinceTurn < 0.35 || Math.abs(this.yaw.v) > 0.8;
      if (turning) {
        if (!this.dragging) this.yaw.v -= this.yaw.v * 2.2 * h;
        this.yawHome = this.yaw.x;
      } else {
        if (this.idleSettle && sinceTurn > this.settleAfter) {
          // Ease the held angle toward the nearest equivalent of the rest view.
          const target = this.restYaw + 2 * Math.PI * Math.round((this.yawHome - this.restYaw) / (2 * Math.PI));
          this.yawHome += (target - this.yawHome) * Math.min(1, 1.6 * h);
        }
        const offset = remainder(this.yaw.x - this.yawHome, 2 * Math.PI);
        this.yaw.v += (-16 * offset - 6 * this.yaw.v) * h;
      }
      this.yaw.x += this.yaw.v * h;

      this.squash.step(0, 340, 10, h);
      this.flap.step(this.flapTarget, 22, 9.4, h);
      this.drop.step(DROP_TILT, 70, 5.5, h);
      this.frontHandle.step(this.frontHandleTarget, 38, 4.2, h);
      this.backHandle.step(this.backHandleTarget, 45, 5, h);
    }
  }

  jiggle(strength = 1) {
    this.squash.v += 2.4 * strength;
    this.frontHandle.v += 1.6 * strength; this.backHandle.v -= 1.0 * strength;
    this.lock.velocity += 2.2 * strength; this.cloche.velocity -= 1.6 * strength;
    this.lockLift.v += 1.2 * strength; this.clocheLift.v += 1.8 * strength;
  }

  /** Drag: set yaw directly, track velocity for the throw. */
  dragTo(yaw: number, velocity: number) {
    this.lastTurn = this.clock();
    this.yaw.x = yaw;
    this.yaw.v = velocity;
  }
  spin(amount: number) { this.lastTurn = this.clock(); this.yaw.v += amount; }

  /** Jump every spring to its target (reduced motion, first frame). */
  snap() {
    this.flap.set(this.flapTarget);
    this.drop.set(DROP_TILT);
    this.frontHandle.set(this.frontHandleTarget);
    this.backHandle.set(this.backHandleTarget);
    this.squash.set(0); this.lockLift.set(0); this.clocheLift.set(0);
    this.lock.angle = this.lock.velocity = 0;
    this.cloche.angle = this.cloche.velocity = 0;
  }

  get isSettled() {
    const yawRest = Math.abs(remainder(this.yaw.x - this.yawHome, 2 * Math.PI)) < 1e-3 && Math.abs(this.yaw.v) < 4e-3;
    const homeRest = !this.idleSettle || Math.abs(remainder(this.yawHome - this.restYaw, 2 * Math.PI)) < 1e-3 || this.clock() - this.lastTurn < this.settleAfter;
    return !this.dragging && yawRest && homeRest && this.lock.isResting && this.cloche.isResting
      && this.squash.isResting(0) && this.flap.isResting(this.flapTarget) && this.drop.isResting(DROP_TILT)
      && this.lockLift.isResting(0) && this.clocheLift.isResting(0)
      && this.frontHandle.isResting(this.frontHandleTarget) && this.backHandle.isResting(this.backHandleTarget);
  }

  /** True while waiting for the idle settle to begin (needs a wake-up later, not frames now). */
  /** Seconds until the idle settle begins, or null if none is due. */
  get settleDueIn(): number | null {
    if (!this.idleSettle || Math.abs(remainder(this.yawHome - this.restYaw, 2 * Math.PI)) < 1e-3) return null;
    return Math.max(0, this.settleAfter - (this.clock() - this.lastTurn));
  }
}

export interface PoseInput {
  open: number; dropAngle: number; lockAngle: number; clocheAngle: number;
  frontHandleTilt?: number; backHandleTilt?: number; lockLift?: number; clocheLift?: number;
}

const qX = new THREE.Quaternion(), qZ = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);

export function pose(r: Rig, p: PoseInput) {
  const a = p.open, fh = p.frontHandleTilt ?? 0, bh = p.backHandleTilt ?? 0;
  const lockLift = p.lockLift ?? 0, clocheLift = p.clocheLift ?? 0;
  const twist = smoothstep(0.0, 0.12, a);
  const mouth = smoothstep(0.35, 0.95, a);

  r.twistBar.rotation.set(0, 0, (Math.PI / 2) * (1 - twist));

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
  for (const hole of r.slotHoles) hole.visible = !(aside < 0.35) && !hole.userData.forceHidden;

  const passing = a > 0.02 && a < 0.98;
  r.M.flapTrim.depthWrite = !passing;
  r.M.flapInterior.depthWrite = !passing;

  r.flapHinge.position.set(HINGE_REST[0], HINGE_REST[1], HINGE_REST[2] - 0.03 * mouth);
  r.hingeStrip.position.set(HINGE_REST[0], HINGE_REST[1] - 0.012, HINGE_REST[2] + 0.004 - 0.03 * mouth);
  r.flapHinge.rotation.set(lidAngle(a), 0, 0);
  r.dropHinge.rotation.set(p.dropAngle, 0, 0);

  for (const m of r.morphMeshes) { m.morphTargetInfluences![0] = mouth; m.morphTargetInfluences![1] = 0; }
  r.frontHandle.position.set(0, 0, 0.03 * mouth);
  r.backHandle.position.set(0, 0, -0.03 * mouth);
  r.frontArc.rotation.set(fh, 0, 0);
  r.backArc.rotation.set(bh, 0, 0);
  r.touret.position.set(TOURET_REST[0], TOURET_REST[1], TOURET_REST[2] + 0.02 * mouth);
  r.touret.rotation.set(DROP_TILT * (1 - 0.35 * mouth), 0, 0);

  r.lockPivot.position.fromArray(sub(r.lockRest, FRONT_ARC_ORIGIN));
  r.lockPivot.quaternion.copy(qX.setFromAxisAngle(X, CLOCHE_REST_TILT - lockLift - fh)).multiply(qZ.setFromAxisAngle(Z, p.lockAngle + 0.06));
  r.clochePivot.position.fromArray(sub(r.clocheRest, FRONT_ARC_ORIGIN));
  r.clochePivot.quaternion.copy(qX.setFromAxisAngle(X, CLOCHE_REST_TILT - clocheLift - fh)).multiply(qZ.setFromAxisAngle(Z, p.clocheAngle - 0.03));
}

/** Physics → scene for one frame. */
export function applyFrame(r: Rig, ph: BagPhysics) {
  r.root.rotation.set(0, ph.yaw.x, 0);
  const squash = ph.squash.x * 0.06;
  const s = r.shape;
  r.bag.scale.set(WIDTH_SCALE * s.sx * (1 + squash * 0.5), s.sy * (1 - squash), s.sz * (1 + squash * 0.5));
  pose(r, {
    open: clampOpen(ph.flap.x), dropAngle: ph.drop.x, lockAngle: ph.lock.angle, clocheAngle: ph.cloche.angle,
    frontHandleTilt: ph.frontHandle.x, backHandleTilt: ph.backHandle.x, lockLift: ph.lockLift.x, clocheLift: ph.clocheLift.x,
  });
  r.root.updateMatrixWorld(true);
  r.shared.bagInv.value.copy(r.bag.matrixWorld).invert();
}
