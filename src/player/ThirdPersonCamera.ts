import { PerspectiveCamera, Vector3 } from 'three';
import { shakeOffset } from './Shake';

export interface CameraWorld {
  heightAt(x: number, z: number, y?: number): number;
  /** A room's roof over (x, z) (Infinity in the open; bridges and arches are not roofs): the camera stays under it. */
  roofAt?(x: number, z: number): number;
  /** The underside of the lowest overhang over `y` at (x, z) (a bridge deck, an arch), or Infinity. */
  ceilingAt?(x: number, z: number, y: number): number;
}

/** How fast the yaw eases toward a locked-on target (per second). */
const LOCK_EASE = 5;
/** A locked-on target nearer than LOCK_NEAR pulls the yaw less and less, none at all by LOCK_NONE (metres). */
const LOCK_NEAR = 6;
const LOCK_NONE = 1.5;
/** How far the arm's end may rise over ground climbing behind the hero before the arm pulls in instead (metres). */
const LIFT = 2.5;

/**
 * Orbit spring-arm camera. Yaw is also the movement reference frame.
 * yaw = 0 looks toward -z (north); positive yaw rotates clockwise when viewed from above.
 */
export class ThirdPersonCamera {
  yaw = 0;
  pitch = 0.22;
  distance = 4.6;
  sensitivity = 0.0022;
  private readonly focus = new Vector3();
  private readonly desired = new Vector3();
  private initialised = false;
  private shakeAmount = 0;
  private time = 0;
  /** How far out the spring arm is (0..1 of the way to the desired position), eased out after a block. */
  private arm = 1;
  /** A directional impulse on the camera (kick), decaying at 9/s; added on top of the shake. */
  private readonly kickVec = new Vector3();
  private readonly kickDir = new Vector3();
  /** The camera's resting fov, read once at the first punch; the punch eases out and back from it. */
  private baseFov: number | null = null;
  private punchActive = false;
  private punchDelta = 0;
  private punchSeconds = 0.2;
  private punchT = 0;
  private punchStart = 0;
  private fovOffset = 0;

  constructor(readonly camera: PerspectiveCamera, private readonly world: CameraWorld) {}

  rotate(dx: number, dy: number): void {
    this.yaw -= dx * this.sensitivity;
    this.pitch = Math.min(1.2, Math.max(-0.35, this.pitch + dy * this.sensitivity));
  }

  /** Converts an input-space axis (x right, z forward) to a world-space direction using the camera yaw. */
  moveToWorld(axis: { x: number; z: number }): { x: number; z: number } {
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // forward (z=+1) must map to the camera's horizontal look direction: (-sin(yaw), -cos(yaw)).
    return {
      x: axis.x * cos - axis.z * sin,
      z: -axis.x * sin - axis.z * cos,
    };
  }

  /** Forward unit vector on the ground plane. */
  forward(out = new Vector3()): Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  /** Moves the whole rig by (dx, dz) at once (the hero carried across the Endless Halls' seam): no easing after them. */
  shift(dx: number, dz: number): void {
    this.focus.x += dx; this.focus.z += dz;
    this.desired.x += dx; this.desired.z += dz;
    this.camera.position.x += dx; this.camera.position.z += dz;
  }

  /**
   * Follows `target` (the hero's head). With `lock` (a locked-on enemy's middle) the yaw eases round until the camera
   * looks over the hero at it, so both stay framed; the mouse still turns the rig, the lock just keeps pulling back.
   */
  update(target: Vector3, dt: number, lock?: Vector3): void {
    const k = 1 - Math.exp(-dt * 14);
    if (!this.initialised) {
      this.focus.copy(target);
      this.initialised = true;
    } else {
      this.focus.lerp(target, k);
    }
    if (lock) {
      const dx = lock.x - this.focus.x;
      const dz = lock.z - this.focus.z;
      // (Too close to tell a direction: hold the yaw rather than spin. Close by, a boss running past or round the hero
      // swings the bearing fast: the pull fades out near, so the camera does not whip round. The playtest of 2026-11-25)
      const d = Math.hypot(dx, dz);
      const near = Math.min(1, Math.max(0, (d - LOCK_NONE) / (LOCK_NEAR - LOCK_NONE)));
      if (near > 0) {
        const want = Math.atan2(-dx, -dz);
        const diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
        this.yaw += diff * (1 - Math.exp(-dt * LOCK_EASE * near * near));
      }
    }
    const cp = Math.cos(this.pitch);
    this.desired.set(
      this.focus.x + Math.sin(this.yaw) * cp * this.distance,
      this.focus.y + Math.sin(this.pitch) * this.distance,
      this.focus.z + Math.cos(this.yaw) * cp * this.distance,
    );
    // Indoors under a ceiling (the Endless Halls), the arm stays below it: looking down never lifts the view out.
    const roof = this.world.roofAt?.(this.focus.x, this.focus.z) ?? Infinity;
    if (this.desired.y > roof - 0.3) this.desired.y = Math.max(this.focus.y, roof - 0.3);
    // Ground climbing behind the hero lifts the arm's end over it (up to LIFT), rather than letting the march below pull
    // the camera into the hero's head on every slope and bump (the playtest of 2026-11-25).
    else {
      const ground = this.world.heightAt(this.desired.x, this.desired.z, this.desired.y + LIFT) + 0.5;
      // (Not onto a surface with open air under it over the arm's end: a bridge or an arch is not ground to climb.)
      const over = this.world.ceilingAt?.(this.desired.x, this.desired.z, this.desired.y - 0.5) ?? Infinity;
      if (ground > this.desired.y && ground - this.desired.y <= LIFT && over >= ground - 0.5) this.desired.y = Math.min(ground, roof - 0.3);
    }
    // Spring arm: march from the focus toward the desired position and stop before the height field blocks the view.
    const steps = 12;
    let t = 1;
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const x = this.focus.x + (this.desired.x - this.focus.x) * f;
      const y = this.focus.y + (this.desired.y - this.focus.y) * f;
      const z = this.focus.z + (this.desired.z - this.focus.z) * f;
      if (y < this.world.heightAt(x, z, y) + 0.5) {
        t = Math.max(0.12, (i - 1) / steps);
        break;
      }
    }
    // The arm pulls in at once when something blocks the view and lets out smoothly, so it does not pop in steps.
    this.arm = t < this.arm ? t : this.arm + (t - this.arm) * (1 - Math.exp(-dt * 6));
    this.camera.position.lerpVectors(this.focus, this.desired, this.arm);
    const floor = this.world.heightAt(this.camera.position.x, this.camera.position.z, this.camera.position.y) + 0.5;
    if (this.camera.position.y < floor) this.camera.position.y = floor;
    this.time += dt;
    // Subtle handheld breathing plus decaying impact shake.
    const breathe = 0.012;
    this.camera.position.x += Math.sin(this.time * 0.9) * breathe;
    this.camera.position.y += Math.sin(this.time * 1.3 + 1) * breathe;
    // Trauma shake (player/Shake): smooth, a nudge and a small turn, scaled by trauma squared; trauma drains 1.4/s.
    const sh = shakeOffset(this.time, this.shakeAmount);
    if (this.shakeAmount > 0) {
      this.camera.position.x += sh.x;
      this.camera.position.y += sh.y;
      this.camera.position.z += sh.z;
      this.shakeAmount = Math.max(0, this.shakeAmount - dt * 1.4);
    }
    if (this.kickVec.lengthSq() > 1e-8) {
      const p = this.camera.position;
      p.add(this.kickVec);
      // A kick reaches half a metre, enough to push the camera under the ground: clamp again where it landed.
      const kickFloor = this.world.heightAt(p.x, p.z, p.y) + 0.5;
      if (p.y < kickFloor) p.y = kickFloor;
      this.kickVec.multiplyScalar(Math.exp(-dt * 9));
      if (this.kickVec.lengthSq() < 1e-8) this.kickVec.set(0, 0, 0);
    }
    this.camera.lookAt(this.focus);
    if (sh.roll || sh.pitch || sh.yaw) { this.camera.rotateZ(sh.roll); this.camera.rotateX(sh.pitch); this.camera.rotateY(sh.yaw); }
    if (this.punchActive) {
      this.punchT += dt;
      const k = Math.min(1, this.punchT / this.punchSeconds);
      // Out and back on a half sine, starting from wherever a previous punch left the fov (no pop).
      this.fovOffset = this.punchStart * (1 - k) + this.punchDelta * Math.sin(k * Math.PI);
      if (k >= 1) { this.punchActive = false; this.fovOffset = 0; }
      this.camera.fov = this.baseFov! + this.fovOffset;
      this.camera.updateProjectionMatrix();
    }
  }

  shake(amount: number): void {
    this.shakeAmount = Math.min(1, this.shakeAmount + amount);
  }

  /** A positional impulse of `amount` metres along `dir` (a heavy landing, a crit), decaying at 9/s; adds to the shake. */
  kick(dir: Vector3, amount: number): void {
    this.kickDir.copy(dir);
    if (this.kickDir.lengthSq() < 1e-8) return;
    this.kickVec.addScaledVector(this.kickDir.normalize(), amount);
    // Never more than half a metre, however many hits land in one frame.
    if (this.kickVec.lengthSq() > 0.25) this.kickVec.setLength(0.5);
  }

  /** Eases the fov out by `delta` degrees and back over `seconds` (the base fov is read once, at the first punch). */
  punchFov(delta: number, seconds: number): void {
    this.baseFov ??= this.camera.fov;
    this.punchDelta = delta;
    this.punchSeconds = Math.max(0.05, seconds);
    this.punchStart = this.fovOffset;
    this.punchT = 0;
    this.punchActive = true;
  }

  snapTo(target: Vector3): void {
    this.initialised = false;
    this.update(target, 0);
  }
}
