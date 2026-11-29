import { Group, Matrix4, Vector3, type Object3D } from 'three';
import { Chain, coil, curl, fabrik } from '../combat/Fabrik';
import { armSource, TentacleArm } from './TentacleArm';
import type { OctoDrive } from '../combat/OctopusBody';

/**
 * Big Gerald reborn (round 2 of the co-op playtest, 2026-11-21): eight long Meshy tentacles round his body, each skinned
 * in code to a bone chain (TentacleArm) and bent by FABRIK toward where it must be: sprawled on the ground at rest, one
 * raised over a slam's mark and brought down on it, one holding whom he has seized, all whirled round by the whirlpool.
 * Works in the body's own space (its object turns with him), driven from what he is doing like OctopusBody.
 */
// (13 m on 32 bones since the playtest of 2026-11-28: long enough to reach whom he holds and still wind round them,
// and bones short enough that the coil bends smoothly.)
// (girth: the 2026-11-29 tentacle mesh is stocky; at 13 m its own proportions made trunks.)
export const ARMS = { count: 8, bones: 32, length: 13, ring: 1.4, rootY: 0.8, sprawl: 8, girth: 0.5 };
/**
 * Wrapping whom he holds (the playtest of 2026-11-28: "the tentacle should wrap around the character"): one arm round
 * their body from the waist to the chest, a second round their legs; heights from the hold point (their chest).
 */
export const WRAP = {
  body: { radius: 0.42, bottom: -0.55, top: 0.5, from: 18 },
  legs: { radius: 0.34, bottom: -1.0, top: -0.55, from: 22 },
  /** How far round the coils turn as he squeezes (rad/s). */
  squeeze: 0.6,
};
/** At rest each tip curls up (radius m, from this many joints before the tip). */
const CURL = { radius: 0.75, joints: 6 };
/** How fast a tip follows its goal at rest and when it means it (a slam, a hold), per second. */
const EASE = 5;
const QUICK = 18;
/** A slam: seconds it comes down, rests on the ground, then lets go; how high it is raised over its mark first. */
const SLAM = { down: 0.25, rest: 0.4, raise: 6 };

export interface ArmsDrive extends OctoDrive {
  /** The ground's height under him (world). */
  ground: number;
  /** Whom he holds (world), or null. */
  hold: { x: number; y: number; z: number } | null;
}

const TAU = Math.PI * 2;
const _inv = new Matrix4();
const _p = new Vector3();

export class GeraldArms {
  readonly object = new Group();
  readonly chains: Chain[] = [];
  private readonly arms: TentacleArm[] = [];
  private readonly tips: Vector3[] = [];
  private time = 0;
  private turn = 0;
  private spinVel = 0;
  private whirl = 0;
  private slam: { arm: number; at: Vector3; delay: number; t: number } | null = null;
  private holdArm = -1;
  private legArm = -1;

  constructor(model: Object3D | null) {
    const src = model ? armSource(model) : null;
    for (let i = 0; i < ARMS.count; i++) {
      const a = (i / ARMS.count) * TAU;
      const root = { x: Math.cos(a) * ARMS.ring, y: ARMS.rootY, z: Math.sin(a) * ARMS.ring };
      this.chains.push(Chain.straight(root, { x: Math.cos(a), y: -1, z: Math.sin(a) }, ARMS.bones, ARMS.length));
      const n = ARMS.bones;
      this.tips.push(new Vector3(this.chains[i].x[n], this.chains[i].y[n], this.chains[i].z[n]));
      if (src) {
        const arm = new TentacleArm(src.geometry, src.material, ARMS.bones, ARMS.length, ARMS.girth);
        this.arms.push(arm);
        this.object.add(arm.object);
      }
    }
  }

  /** The tentacle slam: the arm nearest (x, z) (world) is raised over it for `delay` s, then comes down on it. */
  slamAt(x: number, y: number, z: number, delay: number): void {
    this.object.updateWorldMatrix(true, false);
    _inv.copy(this.object.matrixWorld).invert();
    const at = this.local(x, y, z).clone();
    this.slam = { arm: this.nearest(at.x, at.z), at, delay, t: 0 };
  }

  /** The whirlpool: every arm whirls round the middle for `seconds`. */
  spinFor(seconds: number): void {
    this.whirl = seconds;
  }

  /** His body (the model), breathing and squeezing (setBody), its own scale kept as the base. */
  private body: Object3D | null = null;
  private readonly bodyBase = new Vector3(1, 1, 1);
  private squeezeT = -1;

  /** The body these arms belong to: it breathes, and squeezes and fills out again as he inks (the playtest of 2026-11-28). */
  setBody(body: Object3D): void {
    this.body = body;
    this.bodyBase.copy(body.scale);
  }

  /** The ink: his mantle squeezes shut and jets, then fills back out. */
  squirt(): void {
    this.squeezeT = 0;
  }

  drive(dt: number, s: ArmsDrive): void {
    this.time += dt;
    this.breathe(dt);
    this.object.updateWorldMatrix(true, false);
    _inv.copy(this.object.matrixWorld).invert();
    const ground = this.local(0, s.ground, 0).y;
    // The whirlpool spins them round like a top.
    if (this.whirl > 0 || (s.attack === 'whirlpool' && s.state === 'windup')) { this.whirl = Math.max(0, this.whirl - dt); this.spinVel = Math.min(7, this.spinVel + dt * 9); }
    else this.spinVel = Math.max(0, this.spinVel - dt * 5);
    this.turn += this.spinVel * dt;
    // Whom he holds: the arm nearest them takes them and keeps them.
    const hold = s.hold ? this.local(s.hold.x, s.hold.y, s.hold.z).clone() : null;
    if (!hold) this.holdArm = this.legArm = -1;
    else if (this.holdArm < 0) { this.holdArm = this.nearest(hold.x, hold.z); this.legArm = this.nearest(hold.x, hold.z, this.holdArm); }
    // A slam's wind-up: the arm nearest the mark rises over it.
    const mark = s.state === 'windup' && s.attack === 'tentacle' && !this.slam ? this.local(s.mark.x, s.mark.y, s.mark.z).clone() : null;
    const raised = mark ? this.nearest(mark.x, mark.z) : -1;
    if (this.slam) this.slam.t += dt;
    for (let i = 0; i < ARMS.count; i++) {
      const a = (i / ARMS.count) * TAU + this.turn;
      const c = this.chains[i];
      c.setRoot({ x: Math.cos(a) * ARMS.ring, y: ARMS.rootY, z: Math.sin(a) * ARMS.ring });
      let goal: Vector3;
      let rate = EASE;
      const sl = this.slam && this.slam.arm === i ? this.slam : null;
      if (hold && (i === this.holdArm || i === this.legArm)) {
        // Wound round whom he holds: the coil turns a little as he squeezes; the tip eases in from where it was.
        const w = i === this.holdArm ? WRAP.body : WRAP.legs;
        coil(c, hold, { ...w, phase: Math.atan2(c.z[0] - hold.z, c.x[0] - hold.x) + this.time * WRAP.squeeze });
        const n = c.bones.length;
        this.tips[i].set(c.x[n], c.y[n], c.z[n]);
        this.arms[i]?.pose(c);
        continue;
      } else if (sl) {
        rate = QUICK;
        goal = sl.t < sl.delay ? _p.set(sl.at.x, sl.at.y + SLAM.raise, sl.at.z).clone() : sl.at;
      } else if (i === raised && mark) { goal = new Vector3(mark.x, mark.y + SLAM.raise, mark.z); rate = QUICK * 0.5; }
      else {
        // At rest: sprawled out on the ground round him, slowly curling and swaying.
        const out = ARMS.ring + ARMS.sprawl + Math.sin(this.time * 1.3 + i * 2.1) * 0.8;
        const sway = Math.sin(this.time * 0.7 + i) * 0.35;
        goal = new Vector3(Math.cos(a + sway) * out, ground + 0.3 + Math.max(0, Math.sin(this.time * 0.9 + i * 1.7)) * 0.8, Math.sin(a + sway) * out);
      }
      this.tips[i].lerp(goal, Math.min(1, dt * rate));
      fabrik(c, this.tips[i]);
      // At rest the tips curl up off the ground, rolling and unrolling slowly (not on an arm that means it).
      if (rate === EASE) curl(c, c.bones.length - CURL.joints, CURL.radius * (0.8 + 0.35 * Math.sin(this.time * 0.8 + i * 1.3)), { x: 0, y: 1, z: 0 }, true);
      this.arms[i]?.pose(c);
    }
    if (this.slam && this.slam.t > this.slam.delay + SLAM.down + SLAM.rest) this.slam = null;
  }

  /**
   * The mantle: a slow breath (taller and narrower, then back), and after a squirt a hard squeeze (narrow, a little
   * taller) for a blink, then an overshoot as it fills with water again.
   */
  private breathe(dt: number): void {
    const b = this.body;
    if (!b) return;
    const breath = Math.sin(this.time * 1.3);
    let side = 1 - 0.025 * breath, up = 1 + 0.035 * breath;
    if (this.squeezeT >= 0) {
      this.squeezeT += dt;
      const t = this.squeezeT;
      if (t < 0.12) { const k = t / 0.12; side *= 1 - 0.2 * k; up *= 1 + 0.1 * k; }
      else if (t < 1.1) { const k = (t - 0.12) / 0.98; const w = Math.exp(-4 * k) * Math.cos(k * Math.PI * 2.2); side *= 1 - 0.2 * w; up *= 1 + 0.1 * w; }
      else this.squeezeT = -1;
    }
    b.scale.set(this.bodyBase.x * side, this.bodyBase.y * up, this.bodyBase.z * side);
  }

  /** (x, y, z) in the arms' own space. */
  private local(x: number, y: number, z: number): Vector3 {
    return _p.set(x, y, z).applyMatrix4(_inv);
  }

  /** The arm whose root faces (x, z) (local) the most (other than `not`). */
  private nearest(x: number, z: number, not = -1): number {
    const want = Math.atan2(z, x);
    let best = 0, bd = Infinity;
    for (let i = 0; i < ARMS.count; i++) {
      if (i === not) continue;
      const a = (i / ARMS.count) * TAU + this.turn;
      const d = Math.abs(Math.atan2(Math.sin(want - a), Math.cos(want - a)));
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
}
