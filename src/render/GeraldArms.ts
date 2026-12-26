import { Group, Matrix4, Quaternion, Vector3, type Object3D, type SkinnedMesh } from 'three';
import { Chain, coil, curl, fabrik, limitBend, pull } from '../combat/Fabrik';
import { alongAxis, armSource, suckerSide, TentacleArm, upright } from './TentacleArm';
import type { OctoDrive } from '../combat/OctopusBody';

/**
 * Big Gerald reborn (round 2 of the co-op playtest, 2026-11-21): eight long Meshy tentacles round his body, each skinned
 * in code to a bone chain (TentacleArm) and bent by FABRIK toward where it must be: sprawled on the ground at rest, one
 * raised over a slam's mark and brought down on it, one holding whom he has seized, all whirled round by the whirlpool.
 * Works in the body's own space (its object turns with him), driven from what he is doing like OctopusBody.
 *
 * Each arm grows out of one of the eight stumps his body model ends in (the user, 2026-12-26: "the tentacles are not
 * properly attached to the main body ... they don't move correctly and go inside main body mesh"; until then they
 * stood on a ring inside him, the stumps' cut faces empty beside them): its thick end buried in the stump, as wide
 * as the stump where it leaves it, stiff along the stump's own line for its first bones, its suckers underneath like
 * the stump's, moving with the body as it breathes, and kept out of his mantle and head wherever it reaches.
 */
// (13 m on 32 bones since the playtest of 2026-11-28: long enough to reach whom he holds and still wind round them,
// and bones short enough that the coil bends smoothly.)
// (sink: how far inside its stump an arm begins; lead: the joints past its root held on the stump's line; fit: its
// width at the stump's cut face, as a part of the stump's own; bend: the most one bone turns from the last, rad: a
// curve about a metre across at its tightest, as thick as the arm is there.)
export const ARMS = { count: 8, bones: 32, length: 13, sink: 0.45, lead: 2, fit: 0.95, bend: 0.42 };

/**
 * His body model's arm stumps ('gerald-body.glb' of 2026-11-29, measured headless: scripts/perf/play has the probe):
 * the middle of each one's cut face, the way it points and its rim's radius, in the model's own space (metres).
 */
export const STUMPS: ReadonlyArray<{ at: readonly [number, number, number]; dir: readonly [number, number, number]; r: number }> = [
  { at: [-2.148, 0.461, -0.11], dir: [-0.86, -0.427, -0.281], r: 0.36 },
  { at: [-0.857, 0.269, -1.167], dir: [-0.275, -0.493, -0.825], r: 0.316 },
  { at: [0.856, 0.235, -1.157], dir: [0.279, -0.512, -0.812], r: 0.316 },
  { at: [2.153, 0.459, -0.107], dir: [0.856, -0.441, -0.269], r: 0.36 },
  { at: [2.072, 0.543, 1.443], dir: [0.823, -0.466, 0.323], r: 0.349 },
  { at: [0.855, 0.505, 2.625], dir: [0.357, -0.491, 0.795], r: 0.363 },
  { at: [-0.853, 0.51, 2.621], dir: [-0.344, -0.487, 0.803], r: 0.363 },
  { at: [-2.055, 0.545, 1.443], dir: [-0.806, -0.47, 0.359], r: 0.349 },
].map((s) => { const l = Math.hypot(...s.dir); return { at: s.at as [number, number, number], dir: s.dir.map((v) => v / l) as [number, number, number], r: s.r }; });

/** The middle of the stumps (x, z): which arm is "nearest" a point is judged from here. */
const HUB = { x: 0, z: 0.66 };

/**
 * His body as three rounded volumes no arm may pass through (the model's own space; `at` its middle, `r` its half
 * widths): the mantle, the head under it, and the knot his stumps grow from.
 */
export const BODY: ReadonlyArray<{ at: readonly [number, number, number]; r: readonly [number, number, number] }> = [
  { at: [-0.07, 3.6, -0.4], r: [2.05, 2.15, 2.4] },
  { at: [0, 1.75, 0.6], r: [1.85, 1.05, 1.9] },
  { at: [0, 0.65, 0.72], r: [2.0, 0.8, 1.8] },
];
/** How far clear of a volume a joint is kept, as a part of its size (an arm has its own width). */
const KEEP = 1.12;
/**
 * An arm at rest (the user, 2026-12-26: "they don't move correctly"; hung from their stumps by FABRIK alone they went
 * straight down like stilts and folded where they met the sand): it leaves its stump along the stump's line, comes down
 * to the seabed over `drop` metres or so, then lies along it on its own side of him, snaking slowly (`snake` rad each
 * way, a wave `wave` rad long per joint), its tip curled.
 */
const REST = { drop: 1.3, snake: 0.5, wave: 0.33, speed: 0.6 };
/** How thick an arm is along its length, as a part of its thickness at the stump (the Meshy tentacle, measured), each 2 m. */
const TAPER = [1, 0.98, 0.9, 0.76, 0.56, 0.37, 0.24, 0.15];
/** An arm's half thickness at joint `j` (m): it lies that far over the seabed, on its skin and not half sunk in the sand. */
function halfThick(j: number): number {
  const at = (j * ARMS.length) / ARMS.bones / 2;
  const k = Math.min(TAPER.length - 2, Math.floor(at));
  return 0.34 * ARMS.fit * (TAPER[k] + (TAPER[k + 1] - TAPER[k]) * Math.min(1, at - k));
}

/**
 * How far to roll an arm round its length (TentacleArm's `roll`) so its suckers, on the side `side` of the stood-up
 * mesh (radians round +y from +x toward +z), are underneath once it lies along `dir`.
 */
export function suckerRoll(dir: readonly [number, number, number], side: number): number {
  const d = _a.set(dir[0], dir[1], dir[2]).normalize();
  // Straight down, square to the arm; taken back into the mesh's own space.
  const down = _b.set(0, -1, 0).addScaledVector(d, d.y);
  if (down.lengthSq() < 1e-8) return 0;
  down.normalize().applyQuaternion(_r.setFromUnitVectors(_up, d).invert());
  // (A turn of `roll` about +y takes the angle `side` to `side - roll`.)
  return side - Math.atan2(down.z, down.x);
}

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
/** How long an arm takes to shoot out to whom he seizes and wind on (s): from where it lay, not onto them in a frame. */
const TAKE = 0.28;
/** A slam: seconds it comes down, rests on the ground, then lets go; how high it is raised over its mark first. */
const SLAM = { down: 0.25, rest: 0.4, raise: 6 };

export interface ArmsDrive extends OctoDrive {
  /** The ground's height under him (world). */
  ground: number;
  /** The ground's height at (x, z) (world) for something at height `y` there; without it every arm lies at `ground`. */
  groundAt?: (x: number, z: number, y: number) => number;
  /** Whom he holds (world), or null. */
  hold: { x: number; y: number; z: number } | null;
}

const _inv = new Matrix4();
const _p = new Vector3();
const _a = new Vector3();
const _b = new Vector3();
const _up = new Vector3(0, 1, 0);
const _r = new Quaternion();
const _m = new Matrix4();
/** Where an arm's joints were before this frame's hold was laid on them (it eases onto whom it takes). */
const _was = new Chain(ARMS.bones);

export class GeraldArms {
  readonly object = new Group();
  readonly chains: Chain[] = [];
  private readonly arms: TentacleArm[] = [];
  private readonly tips: Vector3[] = [];
  private time = 0;
  private spinVel = 0;
  private whirl = 0;
  private slam: { arm: number; at: Vector3; delay: number; t: number } | null = null;
  private holdArm = -1;
  private legArm = -1;
  /** The seabed under him, in the arms' space: no joint goes under it. */
  private floor = -Infinity;
  /** The same for each arm this frame (drive). */
  private readonly floors: number[] = new Array<number>(ARMS.count).fill(-Infinity);
  /** A resting arm's shape this frame (rest), before the arm eases into it. */
  private readonly lie = new Chain(ARMS.bones);
  /** Not driven yet: the first frame sets every arm down as it rests (they are built straight out of their stumps). */
  private fresh = true;
  private wave = 0;
  /** How long each arm has had hold of someone (s; 0: it has not). */
  private readonly took = new Array<number>(ARMS.count).fill(0);
  /** His body's volumes this frame, in the arms' space (BODY moved with the model). */
  private readonly vols = BODY.map(() => ({ x: 0, y: 0, z: 0, rx: 1, ry: 1, rz: 1 }));

  constructor(model: Object3D | null) {
    const src = model ? armSource(model) : null;
    const shape = src ? alongAxis(src.geometry) : null;
    const side = src ? suckerSide(upright(src.geometry)) : null;
    for (let i = 0; i < ARMS.count; i++) {
      const s = STUMPS[i];
      const root = { x: s.at[0] - s.dir[0] * ARMS.sink, y: s.at[1] - s.dir[1] * ARMS.sink, z: s.at[2] - s.dir[2] * ARMS.sink };
      const c = Chain.straight(root, { x: s.dir[0], y: s.dir[1], z: s.dir[2] }, ARMS.bones, ARMS.length);
      c.lead = ARMS.lead;
      c.bend = ARMS.bend;
      c.clear = this.keepOut;
      this.chains.push(c);
      const n = ARMS.bones;
      this.tips.push(new Vector3(c.x[n], c.y[n], c.z[n]));
      if (src && shape) {
        // As wide as its stump where it leaves it (the mesh at this length is `thick * length / its own length` across).
        const girth = shape.thick > 1e-6 ? (s.r * ARMS.fit) / (shape.thick * (ARMS.length / shape.length)) : 1;
        const arm = new TentacleArm(src.geometry, src.material, ARMS.bones, ARMS.length, girth, side === null ? 0 : suckerRoll(s.dir, side));
        this.arms.push(arm);
        this.object.add(arm.object);
      }
    }
    this.lie.bones.fill(ARMS.length / ARMS.bones);
    this.place();
  }

  /** Arm `i`'s skinned mesh (tests, probes). */
  meshOf(i: number): SkinnedMesh | null {
    return this.arms[i]?.mesh ?? null;
  }

  /** Joint `i` moved out of his body (Chain.clear). */
  private readonly keepOut = (c: Chain, i: number): void => {
    const floor = this.floor + halfThick(i);
    if (c.y[i] < floor) c.y[i] = floor;
    for (const v of this.vols) {
      const dx = (c.x[i] - v.x) / v.rx, dy = (c.y[i] - v.y) / v.ry, dz = (c.z[i] - v.z) / v.rz;
      const d = Math.hypot(dx, dy, dz);
      if (d >= KEEP) continue;
      // (At its very middle: out underneath.)
      if (d < 1e-6) { c.y[i] = v.y - v.ry * KEEP; continue; }
      const k = KEEP / d;
      c.x[i] = v.x + dx * k * v.rx; c.y[i] = v.y + dy * k * v.ry; c.z[i] = v.z + dz * k * v.rz;
    }
  };

  /**
   * Every arm's root and stiff start laid on its stump, and his volumes, where the body model is now (it breathes,
   * bobs and tilts in its own right: the arms go with it).
   */
  private place(): void {
    const b = this.body;
    if (b) { b.updateMatrix(); _m.copy(b.matrix); } else _m.identity();
    const sx = b ? b.scale.x : 1, sy = b ? b.scale.y : 1, sz = b ? b.scale.z : 1;
    BODY.forEach((v, k) => {
      _p.set(v.at[0], v.at[1], v.at[2]).applyMatrix4(_m);
      const o = this.vols[k];
      o.x = _p.x; o.y = _p.y; o.z = _p.z; o.rx = v.r[0] * sx; o.ry = v.r[1] * sy; o.rz = v.r[2] * sz;
    });
    const bone = ARMS.length / ARMS.bones;
    for (let i = 0; i < ARMS.count; i++) {
      const s = STUMPS[i], c = this.chains[i];
      for (let j = 0; j <= ARMS.lead; j++) {
        const k = j * bone - ARMS.sink;
        _p.set(s.at[0] + s.dir[0] * k, s.at[1] + s.dir[1] * k, s.at[2] + s.dir[2] * k).applyMatrix4(_m);
        // (The root carries the rest of the arm with it; the joints after it are then set on the stump's line.)
        if (j === 0) c.setRoot(_p);
        else { c.x[j] = _p.x; c.y[j] = _p.y; c.z[j] = _p.z; }
      }
    }
  }

  /**
   * Arm `i`'s shape at rest, laid into `lie`: on from its stiff start, each bone turned (no more than an arm bends)
   * toward where it wants to go: out on its own side, snaking, swept round by the whirlpool (`twist`), and down while it
   * is off the seabed; then its tip curled up.
   */
  private rest(i: number, twist: number): void {
    const c = this.chains[i], t = this.lie, n = ARMS.bones, L = ARMS.lead;
    for (let j = 0; j <= L; j++) { t.x[j] = c.x[j]; t.y[j] = c.y[j]; t.z[j] = c.z[j]; }
    const st = STUMPS[i];
    const a0 = Math.atan2(st.dir[2], st.dir[0]);
    const drop = REST.drop * (1 + 0.25 * Math.sin(i * 2.4 + this.time * 0.4));
    for (let j = L; j < n; j++) {
      const bone = t.bones[j];
      const floor = this.floor + halfThick(j + 1);
      const h = t.y[j] - floor;
      const az = a0 + twist * (j / n) * 3 + Math.sin(this.wave + i * 1.9 - j * REST.wave) * REST.snake * Math.min(1, (j - L) / 6);
      const wy = h > 0.02 ? -(h / drop + 0.12) : 0;
      const wl = Math.hypot(1, wy);
      t.x[j + 1] = t.x[j] + (Math.cos(az) / wl) * bone;
      t.y[j + 1] = t.y[j] + (wy / wl) * bone;
      t.z[j + 1] = t.z[j] + (Math.sin(az) / wl) * bone;
      limitBend(t, j, ARMS.bend);
      if (t.y[j + 1] < floor) { t.y[j + 1] = floor; pull(t, j, j + 1, bone); }
    }
    // The tip curls up off the ground, rolling and unrolling slowly.
    curl(t, n - CURL.joints, CURL.radius * (0.8 + 0.35 * Math.sin(this.time * 0.8 + i * 1.3)), { x: 0, y: 1, z: 0 }, true);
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
    this.place();
    const ground = this.local(0, s.ground, 0).y;
    this.floor = ground;
    // What each arm may not go under: the ground under its own tip where that is lower than under his middle (one
    // plane at his middle's height held the arms up in mid-water beside a roof or a raised wall he hovered over, and
    // stopped a slam short of a mark on the seabed below: the review of 2026-12-26). Never higher than under his
    // middle: a rock under one tip does not lift the whole arm.
    for (let i = 0; i < ARMS.count; i++) {
      this.floors[i] = ground;
      if (!s.groundAt || this.fresh) continue;
      _a.copy(this.tips[i]).applyMatrix4(this.object.matrixWorld);
      const under = this.local(_a.x, s.groundAt(_a.x, _a.z, _a.y + 1), _a.z).y;
      if (under < ground) this.floors[i] = under;
    }
    this.wave += dt * (REST.speed + this.spinVel * 1.2);
    // The whirlpool: his arm tips trail round behind the spin (their roots stay on their stumps).
    if (this.whirl > 0 || (s.attack === 'whirlpool' && s.state === 'windup')) { this.whirl = Math.max(0, this.whirl - dt); this.spinVel = Math.min(7, this.spinVel + dt * 9); }
    else this.spinVel = Math.max(0, this.spinVel - dt * 5);
    const twist = -this.spinVel * 0.12;
    // Whom he holds: the arm nearest them takes them and keeps them.
    const hold = s.hold ? this.local(s.hold.x, s.hold.y, s.hold.z).clone() : null;
    if (!hold) this.holdArm = this.legArm = -1;
    else if (this.holdArm < 0) { this.holdArm = this.nearest(hold.x, hold.z); this.legArm = this.nearest(hold.x, hold.z, this.holdArm); }
    // A slam's wind-up: the arm nearest the mark rises over it.
    const mark = s.state === 'windup' && s.attack === 'tentacle' && !this.slam ? this.local(s.mark.x, s.mark.y, s.mark.z).clone() : null;
    const raised = mark ? this.nearest(mark.x, mark.z) : -1;
    if (this.slam) this.slam.t += dt;
    let lost = false;
    for (let i = 0; i < ARMS.count; i++) {
      const c = this.chains[i];
      const n = c.bones.length;
      let goal: Vector3;
      let rate = QUICK;
      const sl = this.slam && this.slam.arm === i ? this.slam : null;
      // (An arm that comes down on a mark goes as low as the mark is.)
      this.floor = Math.min(this.floors[i], sl ? sl.at.y : Infinity, i === raised && mark ? mark.y : Infinity);
      if (hold && (i === this.holdArm || i === this.legArm)) {
        // Wound round whom he holds: the coil turns a little as he squeezes; the tip eases in from where it was.
        const w = i === this.holdArm ? WRAP.body : WRAP.legs;
        if (this.took[i] < TAKE) for (let j = 0; j <= n; j++) { _was.x[j] = c.x[j]; _was.y[j] = c.y[j]; _was.z[j] = c.z[j]; }
        // (It starts a quarter turn on from the side that faces the arm's root: the coil winds the way its angle rises,
        // so there the arm comes in along it and winds on. A quarter turn back, as it was until the review of
        // 2026-12-26, its first step on the coil headed back toward the root: a fold of 85 to 120 degrees. The coil
        // works to and fro a little as he squeezes.)
        const got = coil(c, hold, { ...w, phase: Math.atan2(c.z[0] - hold.z, c.x[0] - hold.x) + Math.PI / 2 + Math.sin(this.time * WRAP.squeeze * 4) * 0.25 });
        // It cannot get to them any more (they are round the far side of him): the arms nearest them now take over.
        if (!got) lost = true;
        // Shooting out to them: from where it was toward its hold, faster as it closes, each bone kept its length.
        if (this.took[i] < TAKE) {
          this.took[i] += dt;
          const k = Math.min(1, (this.took[i] / TAKE) ** 2 + dt * 6);
          if (k < 1) for (let j = ARMS.lead + 1; j <= n; j++) {
            c.x[j] = _was.x[j] + (c.x[j] - _was.x[j]) * k; c.y[j] = _was.y[j] + (c.y[j] - _was.y[j]) * k; c.z[j] = _was.z[j] + (c.z[j] - _was.z[j]) * k;
            pull(c, j - 1, j, c.bones[j - 1]);
          }
        }
        this.tips[i].set(c.x[n], c.y[n], c.z[n]);
        this.arms[i]?.pose(c);
        continue;
      }
      this.took[i] = 0;
      if (sl) goal = sl.t < sl.delay ? _p.set(sl.at.x, sl.at.y + SLAM.raise, sl.at.z).clone() : sl.at;
      else if (i === raised && mark) { goal = new Vector3(mark.x, mark.y + SLAM.raise, mark.z); rate = QUICK * 0.5; }
      else {
        // At rest: it eases into its resting shape (from wherever a slam or a hold left it), each bone its length.
        this.rest(i, twist);
        const t = this.lie, k = this.fresh ? 1 : 1 - Math.exp(-dt * EASE);
        for (let j = ARMS.lead + 1; j <= n; j++) {
          c.x[j] += (t.x[j] - c.x[j]) * k; c.y[j] += (t.y[j] - c.y[j]) * k; c.z[j] += (t.z[j] - c.z[j]) * k;
          pull(c, j - 1, j, c.bones[j - 1]);
          this.keepOut(c, j);
        }
        this.tips[i].set(c.x[n], c.y[n], c.z[n]);
        this.arms[i]?.pose(c);
        continue;
      }
      this.tips[i].lerp(goal, Math.min(1, dt * rate));
      fabrik(c, this.tips[i]);
      this.arms[i]?.pose(c);
    }
    this.fresh = false;
    if (lost && hold) { this.holdArm = this.nearest(hold.x, hold.z); this.legArm = this.nearest(hold.x, hold.z, this.holdArm); }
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

  /** The arm whose stump faces (x, z) (local) the most (other than `not`). */
  private nearest(x: number, z: number, not = -1): number {
    const want = Math.atan2(z - HUB.z, x - HUB.x);
    let best = 0, bd = Infinity;
    for (let i = 0; i < ARMS.count; i++) {
      if (i === not) continue;
      const a = Math.atan2(STUMPS[i].at[2] - HUB.z, STUMPS[i].at[0] - HUB.x);
      const d = Math.abs(Math.atan2(Math.sin(want - a), Math.cos(want - a)));
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
}
