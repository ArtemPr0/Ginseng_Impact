/**
 * Round 10's spells (2026-12-13), from the Small Magic reels: Sir Aldric's Crimson Domain (DgbdLRHAOSs) and Gather
 * (DgUujBBOdyv); Wren's Azure Pull (DgxYfTJySSi) and Thunder Spear (DgiMwGhKfYd); Orlan's Zenith (DgW6VFjhHy_),
 * Explosion and Hollow (DgaeJYgTh5V) and the Rift (Dgnxo3hu1f4). Each is a few short tasks run every step, as in
 * ReelMoves; what they draw is render/SmallMagicFx plus the spell system's own explosions, fires and rune circles.
 *
 * Round 11 (2026-12-25) adds two that also break the screen itself (render/ShatterPass, through SpellHost.shatter):
 * Sir Aldric's Worldbreaker (the quake reels DhEHHzEOGeE, DhGN75ANhdA, DhI91CLu9oh) and Orlan's Convergence (the
 * twin-orb reels DhDfL5aPBKW, DhGU7qWOhUU).
 */
import { Color, Quaternion, Vector3 } from 'three';
import type { CasterStamp, SpellHost } from './SpellCast';
import type { SpellDef } from './Spells';
import type { Enemy } from './Enemy';
import type { Explosions } from '../render/Explosion';
import type { GroundFires } from '../render/GroundFire';
import type { RuneCircles } from '../render/RuneCircle';
import type { WaterFx } from '../render/WaterFx';
import type { Piece } from '../world/Debris';
import type { ShatterCue, ShatterLevels } from '../render/ShatterPass';
import { spellCut, spellTiming } from '../characters/heroClips';
import { rolling } from '../player/CharacterController';
import { Lightning } from '../render/Lightning';
import { GlowOrb, RiftFx, Rocks, Scars, Slabs, Slashes, ZenithSun, beamOf, disposeGroup, domeOf, emberOf, spearOf } from '../render/SmallMagicFx';

/** What the spell system lends these spells. */
export interface MagicKit {
  blast(at: Vector3, r: number, mult: number, knock: number, stop?: number, skip?: Set<Enemy>): Enemy[];
  boom(at: Vector3, color: number, r: number, shake: number): void;
  quake(at: Vector3, r: number, shake: number, dust?: { color: number; smoke: number }): void;
  runes: RuneCircles;
  explosions: Explosions;
  fires: GroundFires;
  water: WaterFx;
  /** Whom the blows land as now, and to switch it (SpellCast's caster stamps, review C3). */
  who?(): CasterStamp | null;
  as?(who: CasterStamp | null): void;
}

/** Crimson Domain: its circle (m), the orb's rise before it opens (s), how long the world stays red, a cut every `every` s, one blow per mob per `cut` s. */
export const DOMAIN = { radius: 10, open: 0.8, last: 4, every: 0.09, cut: 0.3, fade: 0.5 } as const;
/**
 * Gather: the bead rises `up` m in `rise` s, pulls the ground up for `pull` s into a ball of `rocks` rocks (`ball` m to
 * their middles), which falls in `fall` s; its rocks, thrown out burning, are dark again in `cool` s and lie `rest` s.
 */
export const GATHER = { up: 14, rise: 1.0, pull: 2.8, fall: 0.9, radius: 7, rocks: 90, ball: 1.7, rest: 8, cool: 1.2 } as const;
/**
 * Gather's ball is a closed crust (2026-12-28, the user: "fully filled with rocks so the light bulb that gets rocks
 * attached to it isn't visible and you can only see some light coming off the tiny cracks inbetween rocks"). Its
 * rocks are `size` across (give or take half of `vary`), each lying flat on the ball and leaning up to `tilt` off
 * it. All have left the ground `by` of the way through the pull and take `fly` s to arrive, so the ball is whole
 * before it falls. A solid ember `glow` m outside the rocks' middles closes what gaps are left; the rocks glow from
 * `seam` m outside their middles inward, fully by `soft` m deeper (only the walls of the crevices between them are
 * that deep), `light` bright. One rock in `pits` leaves a pit and a puff where it came out of the ground.
 */
export const CRUST = { size: 1.15, vary: 0.25, tilt: 0.25, by: 0.55, fly: 0.8, glow: 0.17, seam: 0.28, soft: 0.08, light: 1.4, pits: 3 } as const;
/** Azure Pull: the orb rolls at `speed` m/s to the crosshair, lives `life` s, takes what is within `radius`, spins it `core` m round itself, crushes every `tick` s, spits it out at `out` m/s. */
export const AZURE = { speed: 4, life: 4.5, radius: 6, core: 1.4, tick: 0.5, out: 13, height: 1.6 } as const;
/** Thunder Spear: the charge in the hand (s), the throw (m/s), the burst (m), its bolts, the rain under him for `rain` s, a bolt every `every` s. */
export const SPEAR = { charge: 0.45, speed: 42, radius: 5, bolts: 8, rain: 3.5, every: 0.16 } as const;
/** Zenith: the sun swells for `grow` s to `size` m, is hurled down in `fly` s, burns `radius` m. */
export const ZENITH = { grow: 2.2, fly: 0.55, size: 4.5, radius: 7 } as const;
/** Ground Zenith's circle may lie on, about its target: this far over the target's own height at most, this far under. */
const ZENITH_FLOOR = { over: 0.5, under: 14 } as const;
/** How long the sun takes to burst into its fireball and be gone. */
const ZENITH_BURST = 0.45;
/** Explosion: the stacked circles hold `lead` s before the blast, `radius` m round (its SpellDef radius). */
export const EXPLOSION = { lead: 1.6, radius: 6.5 } as const;
/** Hollow: charged in the hand for `charge` s, flies at `speed` m/s for `reach` m, boring a hole `bore` m round, every `step` m. */
export const HOLLOW = { charge: 0.6, speed: 28, reach: 40, bore: 1.7, step: 0.6 } as const;
/** Rift: leads at most `reach` m; opens `ahead` m before him in `open` s, `width` x `height` m, and stays `life` s. */
export const RIFT = { reach: 45, open: 0.35, life: 7, width: 2.4, height: 4.4, ahead: 2.5 } as const;
/**
 * Worldbreaker: the air cracks for `build` s, then a blast front runs a lane `length` x `width` m at `wave` m/s, breaking
 * it every `step` m. `slabs` plates of turf tilt up at `slabsAt` s; each step digs `dig` m round, `depth` deep; leaving
 * `leash` m of where he cast calls it off; the rubble lies `rest` s.
 */
export const WORLDBREAK = {
  build: 2.13, length: 26, width: 12, wave: 60, step: 3, slabsAt: 1.1, slabs: 12, dig: 4.2, depth: 1.5, leash: 1.5, rest: 8,
  /**
   * Its dust: the night's own cool grey, a thin burst at each step of the front (`smoke`, of Explosions' own) and a
   * cloud `r` m round for `life` s at three places once the lane is down. (Earthsplitter's sand colour and its 4 m
   * clouds stood over the lane for five seconds as one cream mass, and hid everything the spell had broken.)
   */
  dust: { color: 0x8f89ad, smoke: 0.4, r: 2.2, life: 2.8 },
} as const;
/**
 * Convergence: the blue orb joins the red at `blue` s, the world's colours turn violet at `dusk`, the two are one at
 * `merge`, the world goes black from `black` to
 * `fire`; then the sphere (`radius` m) runs `reach` m along the ground at `speed` m/s, breaking and digging (`dig` m
 * round, `depth` deep) every `step` m. Its scars glow `glow` s and fade over `fade`.
 */
export const CONVERGENCE = { blue: 0.25, dusk: 0.8, merge: 1.25, black: 1.6, fire: 1.9, speed: 34, reach: 60, radius: 4, step: 2.5, dig: 4, depth: 1.6, glow: 6, fade: 1.5 } as const;

const IDS = new Set(['crimson-domain', 'gather', 'azure-pull', 'thunder-spear', 'zenith', 'explosion', 'hollow', 'rift', 'worldbreak', 'convergence']);

type Task = (dt: number) => boolean;

const UP = new Vector3(0, 1, 0);
const BOLT = 0xcfe8ff;
const _v = new Vector3();
const _d = new Vector3();
const _n = new Vector3();
const _q = new Quaternion();
const _q2 = new Quaternion();
const _turn = new Quaternion();

/** The sunflower's angle from one seed to the next. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/**
 * Where rock `j` sits on a crust of `n` rocks (a unit vector; `n` need not be whole): a sunflower from the top down,
 * so however many are on, they are spread evenly and the ball is closed. One more coming on (at the bottom, where the
 * beam brings it) moves every other a little way up. A rock not on yet (`j` past `n`) is at the bottom.
 */
export function crustDir(j: number, n: number, out: Vector3): Vector3 {
  const y = Math.max(-1, 1 - (2 * j + 1) / Math.max(n, 1e-6)), r = Math.sqrt(Math.max(0, 1 - y * y)), a = j * GOLDEN;
  return out.set(Math.cos(a) * r, y, Math.sin(a) * r);
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

// --- Worldbreaker's pieces --------------------------------------------------------------------------------------------

/** The screen is whole again this long after Worldbreaker's release (s): its shards have fallen away, and the cue is let go. */
const BREAK_TAIL = 0.9;
/** The impact frame: the picture as line art for this long before the release (s; six frames at sixty a second). */
const INK = 0.1;
/** How far ahead of him the pane of cracked air hangs, its middle's height, and its reach to a side, up and down (m). */
const PANE = { ahead: 1.2, height: 1.4, side: 1.7, up: 1.45, down: 1.1 } as const;
/** How far outside each fist its knot of light is struck (m). */
const KNOT_OUT = 0.3;
/** A crack grows by one piece every this many seconds, each this long (m). */
const CRACK = { every: 0.028, min: 0.16, more: 0.2 } as const;
/** Pebbles that hop off the ground while he builds, and the chunks of rubble the blast throws (Rocks, one draw). */
const PEBBLES = 14, RUBBLE = 26;
/**
 * The front (m): its blow reaches `hit` to either side of the lane's middle (half WORLDBREAK.width); each step breaks
 * `low` round a point 1.5 m up and `high` round one 5 m up, and tears blocks loose within `tear`.
 */
const FRONT = { hit: 6, low: 5.5, high: 4.5, tear: 5 } as const;

/**
 * Sir Aldric's hands through his two-handed cast (knight.glb, Charged_Spell_Cast), measured headless every 0.1 s (each
 * hand bone's place off his feet, in metres at his 1.95 m): seconds into the clip, then to his right, up, ahead. Both
 * hands sweep down and out from over his head into a crouch (there by 0.8 s, a fist to each side at his hips, held
 * to 1.5), then are thrown up over his head (from 1.6, up by 1.9, held to 2.0) and come down again. Worldbreaker's
 * knots of light ride them, and the screen's cracks start from them.
 */
type HandKey = readonly [number, number, number, number];
const SLAM_RIGHT: readonly HandKey[] = [
  [0.5, 0.3, 1.61, 0.01], [0.6, 0.61, 1.16, 0.02], [0.7, 0.55, 0.76, 0.24], [0.8, 0.47, 0.74, 0.36], [1.5, 0.46, 0.8, 0.31], [1.6, 0.46, 0.9, 0.35],
  [1.7, 0.44, 1.31, 0.41], [1.8, 0.41, 1.79, 0.19], [1.9, 0.39, 1.93, 0.1], [2.0, 0.44, 1.93, 0.14], [2.2, 0.52, 1.73, 0.16], [2.4, 0.52, 1.44, 0], [2.6, 0.46, 1.38, -0.14],
];
const SLAM_LEFT: readonly HandKey[] = [
  [0.5, -0.23, 1.54, 0.14], [0.6, -0.37, 1.13, 0.24], [0.7, -0.32, 0.77, 0.32], [0.8, -0.23, 0.73, 0.39], [1.5, -0.26, 0.78, 0.35], [1.6, -0.32, 0.93, 0.41],
  [1.7, -0.33, 1.47, 0.43], [1.8, -0.22, 1.88, 0.26], [1.9, -0.25, 1.96, 0.22], [2.0, -0.27, 1.97, 0.25], [2.2, -0.25, 1.76, 0.45], [2.4, -0.13, 1.23, 0.62], [2.6, -0.08, 0.98, 0.52],
];
const SLAM_CUT = spellCut('knight', 'worldbreak'), SLAM_TIMING = spellTiming('knight', 'worldbreak');
/** Seconds into the slam clip `t` seconds after Worldbreaker is cast (the cast comes `strike` of the way into its cut). */
function slamAt(t: number): number {
  return (SLAM_CUT?.from ?? 0) + (SLAM_TIMING.duration * SLAM_TIMING.strike + t) * (SLAM_CUT?.speed ?? 1);
}
/** A hand's place `at` seconds into the clip, off his feet: (to his right, up, ahead) into `out`. */
function handAt(keys: readonly HandKey[], at: number, out: Vector3): Vector3 {
  let i = 1;
  while (i < keys.length - 1 && keys[i][0] < at) i++;
  const a = keys[i - 1], b = keys[i], u = clamp01((at - a[0]) / (b[0] - a[0]));
  return out.set(a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u);
}

/**
 * The screen's break `t` seconds after Worldbreaker is cast (what its cue is set to each frame), as the reel has it:
 * the cracks are struck out of his fists as they come down (a third of their length at once) and grow through the
 * build; through its last second the frame gives into shards that slide and turn further and further, and the world
 * splits in two along a crack between his fists, night sky opening between its halves; for its last tenth the picture is line art on the dark, speed lines
 * pulling in (the impact frame); on the release the frame is in pieces under a white-gold flash, and over BREAK_TAIL
 * the shards fall away off the scene as it is now. `done`: the cue is let go.
 */
export function worldbreakScreen(t: number): ShatterLevels & { done: boolean } {
  const B = WORLDBREAK.build, after = t - B;
  // (A hair of slack: 2.13 + 0.9 - 2.13 is not quite 0.9.)
  const over = after >= BREAK_TAIL - 1e-9;
  if (t <= 0 || over) return { crack: 0, shard: 0, wedge: 0, lines: 0, flash: 0, black: 0, ink: 0, fall: 0, done: over };
  if (after < 0) {
    const ink = t >= B - INK ? 1 : 0;
    return {
      crack: Math.min(1, 0.32 * clamp01((t - 0.14) / 0.1) + 0.68 * Math.pow(clamp01((t - 0.24) / (B - 0.5)), 0.9)),
      shard: 0.72 * smooth(clamp01((t - (B - 1.05)) / 0.95)),
      wedge: 0.8 * smooth(clamp01((t - (B - 0.75)) / 0.6)),
      lines: ink,
      flash: 0, black: 0, ink, fall: 0, done: false,
    };
  }
  return {
    crack: 1 - smooth(clamp01(after / 0.2)),
    shard: 1,
    // (Split, the world does not close up again: the pass lets the gap go with the falling shards.)
    wedge: after < 0.06 ? 0.8 + 0.2 * clamp01(after / 0.06) : 1,
    lines: clamp01(1 - after / 0.25),
    flash: Math.exp(-after * 6),
    black: 0, ink: 0,
    fall: smooth(clamp01((after - 0.06) / (BREAK_TAIL - 0.12))),
    done: false,
  };
}

// --- Convergence's pieces ---------------------------------------------------------------------------------------------

/** The two orbs: their colours, how far to his sides they start and at what height, how high over him they meet, the turns they make round each other. */
const ORBS = { red: 0xff2030, blue: 0x2a7cff, side: 0.85, chest: 1.45, over: 2.9, turns: 2.25, size: 0.4 } as const;
/**
 * The sphere: drawn `size` m round (its glow reaches the spell's radius), riding `lift` m over the ground, starting
 * `ahead` m before him; the ground under it may rise `climb` and fall `fall` metres for each metre it runs (a wall or
 * a house in its way is broken through, not climbed; off a cliff it swoops down, it does not drop).
 */
const SPHERE = { size: 2.4, lift: 1.5, ahead: 2.5, climb: 1.2, fall: 2.5 } as const;
/** The stones the sphere throws up (Rocks, one draw): one a step, a handful at its end. */
const SPHERE_STONES = 30;
/** The screen is itself again this long after the sphere is let go (s). */
const FIRE_TAIL = 0.5;
/** The flash as it is let go, and the tinge of the point in the dark: a pale violet. */
const FIRE_TINT = 0xd9b3ff;

/**
 * The screen `t` seconds after Convergence is cast: nothing until the beat of black (CONVERGENCE.black to .fire: the
 * picture gone but for the core's point and a streak), then a flash and speed lines as the sphere is let go, over
 * FIRE_TAIL. `done`: the cue is let go.
 */
export function convergenceScreen(t: number): ShatterLevels & { done: boolean } {
  const C = CONVERGENCE, after = t - C.fire;
  const over = after >= FIRE_TAIL - 1e-9;
  if (t < C.black || over) return { crack: 0, shard: 0, wedge: 0, lines: 0, flash: 0, black: 0, ink: 0, fall: 0, done: over };
  if (after < 0) return { crack: 0, shard: 0, wedge: 0, lines: 0, flash: 0, black: clamp01((t - C.black) / 0.05), ink: 0, fall: 0, done: false };
  return { crack: 0, shard: 0, wedge: 0, lines: clamp01(1 - after / 0.3), flash: Math.exp(-after * 8), black: 0, ink: 0, fall: 0, done: false };
}

// --- loose stones -----------------------------------------------------------------------------------------------------

type HeightAt = (x: number, z: number, y: number) => number;

/** The ground under (x, z) for a loose piece at `y` whose last ground was `was`: never the top of something still standing over it. */
function groundUnder(heightAt: HeightAt, x: number, z: number, y: number, was: number): number {
  const g = heightAt(x, z, y + 0.5);
  return g > y + 1.2 ? was : g;
}

interface Stone { p: Vector3; v: Vector3; axis: Vector3; angle: number; turn: number; size: number; lies: boolean; rest: boolean; ground: number }

/** Stones thrown by a spell, all in one Rocks draw: each flies, turns and lands, to lie there or to be gone. */
class Stones {
  private readonly list: Array<Stone | null>;

  constructor(private readonly rocks: Rocks, private readonly heightAt: HeightAt) {
    this.list = new Array(rocks.count).fill(null);
  }

  /** Stone `i` is thrown from `at` at `v`; `lies`: it stays where it lands (else it is gone when it does). */
  toss(i: number, at: Vector3, v: Vector3, size: number, lies: boolean): void {
    this.list[i] = {
      p: at.clone(), v, axis: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
      angle: Math.random() * 6, turn: 3 + Math.random() * 7, size, lies, rest: false, ground: at.y,
    };
  }

  /** A step of their flight; each is drawn `shrink` (0..1) of its size. */
  update(dt: number, shrink: number): void {
    for (let i = 0; i < this.list.length; i++) {
      const st = this.list[i];
      if (!st) continue;
      if (!st.rest) {
        st.v.y -= 9.81 * dt;
        st.p.addScaledVector(st.v, dt);
        st.angle += st.turn * dt;
        st.ground = groundUnder(this.heightAt, st.p.x, st.p.z, st.p.y, st.ground);
        if (st.v.y < 0 && st.p.y <= st.ground + st.size * 0.3) {
          if (!st.lies) { this.list[i] = null; this.rocks.place(i, _v.set(0, -1e4, 0), UP, 0); continue; }
          st.p.y = st.ground + st.size * 0.3;
          st.rest = true;
        }
      }
      this.rocks.place(i, st.p, _v.copy(st.axis).multiplyScalar(st.angle), st.size * shrink);
    }
  }

  /** What lies is set back on the ground (a crater dug under it since takes it down too). */
  seat(): void {
    for (const st of this.list) {
      if (!st?.rest) continue;
      st.ground = groundUnder(this.heightAt, st.p.x, st.p.z, st.p.y, st.ground);
      st.p.y = st.ground + st.size * 0.3;
    }
  }
}

/** How far (x, y, z) is from the segment a-b. */
function segDist(x: number, y: number, z: number, a: Vector3, b: Vector3): number {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const l2 = dx * dx + dy * dy + dz * dz || 1e-9;
  const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / l2));
  return Math.hypot(x - a.x - dx * u, y - a.y - dy * u, z - a.z - dz * u);
}

/** Throws a mob into a real flight (Enemy.thrown): not bosses, flyers, rooted things, nor one held or in the air. */
function fling(e: Enemy, vx: number, vy: number, vz: number): void {
  if (!e.alive || e.def.boss || e.def.flying || !(e.def.speed > 0) || e.held || e.thrown) return;
  e.thrown = { vx, vy, vz, spin: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 4), angle: 0 };
}

const smooth = (u: number) => u * u * (3 - 2 * u);

export class SmallMagic {
  private readonly tasks: Task[] = [];
  /** Tasks on the caster's own body (a charge in the hand, the rain under him), with what each leaves to tidy if cut short. */
  private readonly own = new Map<Task, () => void>();
  /** What is in the scene or holding mobs: tidied when its task ends, or all at once at release. */
  private readonly standing = new Set<() => void>();
  readonly lightning = new Lightning(16);
  /** Each task's caster (review C3): its blows land as them. */
  private readonly whoOf = new WeakMap<Task, CasterStamp | null>();

  constructor(private readonly h: SpellHost, private readonly k: MagicKit) {
    h.scene.add(this.lightning.group);
  }

  static has(id: string): boolean { return IDS.has(id); }

  /** Tasks still running (tests). */
  get running(): number { return this.tasks.length; }

  update(dt: number): void {
    this.lightning.update(dt);
    for (let i = this.tasks.length - 1; i >= 0; i--) {
      const t = this.tasks[i];
      // (A task can end the caster's turn, which takes tasks out while this walks them.)
      if (!t) continue;
      const who = this.whoOf.get(t) ?? null;
      this.k.as?.(who);
      const done = t(dt);
      this.stampFrom(0, who);
      if (done) { this.own.delete(t); this.tasks.splice(this.tasks.indexOf(t), 1); }
    }
    this.k.as?.(null);
  }

  /** Tasks from index `from` on that have no caster yet are `who`'s. */
  private stampFrom(from: number, who: CasterStamp | null): void {
    for (let i = Math.max(0, from); i < this.tasks.length; i++) if (!this.whoOf.has(this.tasks[i])) this.whoOf.set(this.tasks[i], who);
  }

  /** The caster is off the field (switched out, fallen): what is in their hand or on their body stops. */
  endSelf(): void {
    for (const [t, undo] of this.own) {
      const i = this.tasks.indexOf(t);
      if (i >= 0) this.tasks.splice(i, 1);
      undo();
    }
    this.own.clear();
  }

  /** Done with (its player left): everything still out is taken away, every mob held let go. */
  release(): void {
    for (const f of [...this.standing]) f();
    this.standing.clear();
    this.own.clear();
    this.tasks.length = 0;
    this.lightning.group.removeFromParent();
  }

  /** Registers `undo` to run once, at the task's end or at release; returns the call that runs it. */
  private keep(undo: () => void): () => void {
    const once = () => { if (this.standing.delete(once)) undo(); };
    this.standing.add(once);
    return once;
  }

  private ground(p: Vector3, above = 2): Vector3 { p.y = this.h.heightAt(p.x, p.z, p.y + above); return p; }

  /** The flat way from the hero to `aim` (his facing when it is on him). */
  private heading(aim: Vector3): { x: number; z: number; d: number } {
    const c = this.h.controller;
    const dx = aim.x - c.pos.x, dz = aim.z - c.pos.z, d = Math.hypot(dx, dz);
    return d > 0.5 ? { x: dx / d, z: dz / d, d } : { x: Math.cos(c.yaw), z: Math.sin(c.yaw), d: 0 };
  }

  /** A friend's cast replayed here takes hold only of mobs every screen shares (SpellCast.notMine). */
  private mine(e: Enemy): boolean { return !(this.h.moveOnly && (e.rival >= 0 || e.netId < 0)); }

  private liftable(e: Enemy): boolean {
    return e.alive && !e.def.boss && !e.def.flying && e.def.speed > 0 && !e.held && !e.thrown && !e.def.prop && this.mine(e);
  }

  /** Hits each mob within `r` of `at` not in `once` (adding it), for `mult`, thrown `knock`; returns them. `only`: of those it allows. */
  private hitAt(at: Vector3, r: number, mult: number, knock: number, once: Set<Enemy>, only?: (e: Enemy) => boolean): Enemy[] {
    const out: Enemy[] = [];
    for (const e of this.h.enemies.slice()) {
      if (!e.alive || once.has(e) || (only && !only(e)) || !this.h.reachable(e, r, at)) continue;
      once.add(e);
      this.h.hit(e, mult, knock, 0.06, new Vector3(e.pos.x, e.pos.y + 0.8, e.pos.z));
      out.push(e);
    }
    return out;
  }

  /** Drags the loose pieces within `r` of (x, z) toward `to` (3D), `pull` hard. */
  private drawIn(to: Vector3, r: number, pull: number, dt: number): void {
    for (const sim of this.h.debris()) {
      sim.push(to.x, to.z, r, (p: Piece, dx: number, dz: number, d: number) => {
        sim.wake(p);
        const inv = 1 / Math.max(0.5, d);
        p.vx += (-dz * inv * pull * 0.6 - dx * inv * pull) * dt;
        p.vz += (dx * inv * pull * 0.6 - dz * inv * pull) * dt;
        p.vy += (9.81 + (to.y - p.y) * 1.4) * dt;
        const damp = Math.exp(-1.6 * dt);
        p.vx *= damp; p.vy *= damp; p.vz *= damp;
      });
    }
  }

  /** Throws the loose pieces within `r` of `at` out every way. */
  private spitOut(at: Vector3, r: number, speed: number): void {
    for (const sim of this.h.debris()) {
      sim.push(at.x, at.z, r, (p: Piece, dx: number, dz: number, d: number) => {
        sim.wake(p);
        const inv = 1 / Math.max(0.3, d);
        p.vx = dx * inv * speed * (0.7 + Math.random() * 0.6);
        p.vz = dz * inv * speed * (0.7 + Math.random() * 0.6);
        p.vy = 4 + Math.random() * 6;
      });
    }
  }

  cast(s: SpellDef, hand: Vector3, aim: Vector3): void {
    const n = this.tasks.length;
    this.castNow(s, hand, aim);
    this.stampFrom(n, this.k.who?.() ?? null);
  }

  private castNow(s: SpellDef, hand: Vector3, aim: Vector3): void {
    switch (s.id) {
      case 'crimson-domain': return this.domain(s);
      case 'gather': return this.gather(s, aim);
      case 'azure-pull': return this.azure(s, hand, aim);
      case 'thunder-spear': return this.spear(s, hand, aim);
      case 'zenith': return this.zenith(s, aim);
      case 'explosion': return this.explosion(s, aim);
      case 'hollow': return this.hollow(s, aim);
      case 'rift': return this.rift(aim);
      case 'worldbreak': return this.worldbreak(s, aim);
      case 'convergence': return this.convergence(s, aim);
    }
  }

  // --- Sir Aldric ---------------------------------------------------------------------------------------------------

  /**
   * (DgbdLRHAOSs) A red orb rises over him and bursts; a red rune circle covers the ground round him, the world goes red
   * and black, and for four seconds red cuts cross the air: every mob inside is cut again and again, every wall and
   * house in the circle cut down, and at the end it shatters.
   */
  private domain(s: SpellDef): void {
    const h = this.h, c = h.controller, k = this.k, R = DOMAIN.radius;
    const at = this.ground(new Vector3(c.pos.x, c.pos.y, c.pos.z), 1);
    const orb = new GlowOrb('crimson-orb', s.color, { core: 0xffd8d8, rings: 2 });
    orb.group.position.set(at.x, at.y + 2.4, at.z);
    orb.group.scale.setScalar(0.15);
    const dome = domeOf('crimson-dome', 0x1c0003, true);
    dome.position.copy(at);
    dome.scale.setScalar(R + 1.5);
    dome.visible = false;
    // (Paler than the red world and wide enough to read from across the circle.)
    const cuts = new Slashes('crimson-cuts', 0xff6a6a, 40, 0.2);
    h.scene.add(orb.group, dome, cuts.mesh);
    k.runes.cast(at, s.color, { radius: R, hold: DOMAIN.open + DOMAIN.last });
    const done = this.keep(() => { orb.dispose(); dome.removeFromParent(); dome.material.dispose(); cuts.dispose(); });
    const last = new Map<Enemy, number>();
    const end = DOMAIN.open + DOMAIN.last;
    let t = 0, next = DOMAIN.open, n = 0, opened = false, shattered = false;
    h.audio.spell('charge');
    this.tasks.push((dt) => {
      t += dt;
      orb.update(dt);
      cuts.update(dt);
      if (t < DOMAIN.open) {
        orb.group.scale.setScalar(0.15 + 0.5 * (t / DOMAIN.open));
        orb.group.position.y = at.y + 2.4 + t * 0.8;
        return false;
      }
      if (!opened) {
        opened = true;
        orb.dispose();
        dome.visible = true;
        h.grade?.('crimson', DOMAIN.last);
        h.pulse?.(0.8);
        k.boom(_v.set(at.x, at.y + 2.4, at.z), s.color, 2.5, 0.6);
        h.audio.spell('moon');
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          h.smoke?.(_v.set(at.x + Math.cos(a) * R, at.y + 1, at.z + Math.sin(a) * R), 2.5, 0x5a0008, 4.5);
        }
      }
      dome.material.opacity = t < end ? Math.min(0.6, (t - DOMAIN.open) * 2.5) : Math.max(0, 0.6 * (1 - (t - end) / DOMAIN.fade));
      while (t >= next && next < end) { next += DOMAIN.every; this.slash(s, at, last, t, cuts, n++); }
      if (t >= end && !shattered) {
        // It shatters: what stood in the circle breaks into red shards.
        shattered = true;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + 0.3;
          h.smash(at.x + Math.cos(a) * R * 0.5, at.y + 1.2, at.z + Math.sin(a) * R * 0.5, 2.4, 'skill');
        }
        h.smash(at.x, at.y + 1.2, at.z, 2.4, 'skill');
        h.fx.sparks(_v.set(at.x, at.y + 1.5, at.z), UP, 40, s.color, 9, 1);
        h.shake(0.7);
        h.audio.spell('rumble');
      }
      if (t < end + DOMAIN.fade) return false;
      done();
      return true;
    });
  }

  /** One of the domain's cuts: through a mob inside (three in five), else across the air somewhere in the circle. */
  private slash(s: SpellDef, at: Vector3, last: Map<Enemy, number>, t: number, cuts: Slashes, n: number): void {
    const h = this.h, R = DOMAIN.radius;
    // (Never through a wall: what is out of reach of the circle's heart is not inside it.)
    const inside = h.enemies.filter((e) => e.alive && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= R && Math.abs(e.pos.y - at.y) < 8 && h.reachable(e, R, at));
    const p = new Vector3();
    if (inside.length && n % 5 < 3) {
      const e = inside[Math.floor(Math.random() * inside.length)];
      p.set(e.pos.x, e.pos.y + 0.9, e.pos.z);
    } else {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R * 0.9;
      p.set(at.x + Math.cos(a) * r, 0, at.z + Math.sin(a) * r);
      p.y = h.heightAt(p.x, p.z, at.y + 4) + 0.5 + Math.random() * 2.5;
    }
    const yaw = Math.random() * Math.PI * 2, pitch = (Math.random() - 0.5) * 1.2, len = 5 + Math.random() * 6;
    const d = new Vector3(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
    const a = p.clone().addScaledVector(d, -len / 2), b = p.clone().addScaledVector(d, len / 2);
    cuts.cut(a, b, 0.45);
    for (const e of inside) {
      if (t - (last.get(e) ?? -9) < DOMAIN.cut) continue;
      if (segDist(e.pos.x, e.pos.y + 0.9, e.pos.z, a, b) > 1.1 + (e.def.bodyRadius ?? 0.4)) continue;
      last.set(e, t);
      const hitAt = new Vector3(e.pos.x, e.pos.y + 0.9, e.pos.z);
      h.hit(e, s.mult, 1.2, 0.03, hitAt);
      h.fx.sparks(hitAt, d, 8, s.color, 6, 0.5);
    }
    // What stands in its way is cut (every other cut: a house takes several).
    if (n % 2 === 0) {
      for (const f of [0.3, 0.7]) {
        const q = new Vector3().lerpVectors(a, b, f);
        if (Math.hypot(q.x - at.x, q.z - at.z) <= R) h.smash(q.x, q.y, q.z, 1.1, 'skill');
      }
    }
    if (n % 3 === 0) h.audio.spell('whoosh');
  }

  /**
   * (DgUujBBOdyv) A black bead rises over the crosshair in a sunburst; a white beam joins it to the ground, and rocks,
   * turf, the house and the mobs there are pulled up the beam and packed round it into a ball of rock: a closed crust
   * that swallows the bead and grows as the rocks come on, its light seen only in the cracks between them (CRUST).
   * Then it falls, catches fire, and bursts: a field of boulders and fires.
   */
  private gather(s: SpellDef, aim: Vector3): void {
    const h = this.h, k = this.k, R = GATHER.radius, N = GATHER.rocks, BEAD = 0.55;
    const at = this.ground(aim.clone());
    const top = new Vector3(at.x, at.y + GATHER.up, at.z);
    const bead = new GlowOrb('gather-bead', 0xfff0d8, { core: 0x050505, rings: 0, shell: 0.14, halo: 0.24 });
    bead.group.scale.setScalar(BEAD);
    bead.group.position.set(at.x, at.y + 1, at.z);
    const beam = beamOf('gather-beam', 0xfff4e0);
    beam.visible = false;
    const rocks = new Rocks('gather-rocks', N, true);
    const glow = emberOf('gather-glow', 0xfff0d8);
    glow.visible = false;
    h.scene.add(bead.group, beam, rocks.mesh, glow);
    const light = h.lights?.hold(0xfff0d8, 0, 30);
    /** A rock: where it left the ground; how it lies in the crust (its lean off the ball, its turn on it); its tumble on the way; then, thrown, its flight. */
    interface Rock { from: Vector3; lean: Vector3; roll: number; axis: Vector3; u: number; size: number; q: Quaternion; spin: Vector3; p: Vector3; v?: Vector3; rest?: boolean }
    const stones: Rock[] = [];
    const lifted = new Map<Enemy, { from: Vector3; dir: Vector3; u: number }>();
    const done = this.keep(() => {
      bead.dispose(); disposeGroup(beam); disposeGroup(glow); rocks.dispose();
      for (const e of lifted.keys()) e.held = false;
      lifted.clear();
      if (light) light.done = true;
    });
    const T1 = GATHER.rise, T2 = T1 + GATHER.pull, T3 = T2 + GATHER.fall;
    const ball = top.clone();
    const hot = new Color(0xfff0d8), fire = new Color(0xff8a30), tint = new Color();
    let t = 0, tearAt = T1, trail = 0, landed = false, turn = 0;
    h.audio.spell('charge');
    const onBall = (dir: Vector3, r: number, out: Vector3) =>
      out.set(ball.x + (dir.x * Math.cos(turn) - dir.z * Math.sin(turn)) * r, ball.y + dir.y * r, ball.z + (dir.x * Math.sin(turn) + dir.z * Math.cos(turn)) * r);
    this.tasks.push((dt) => {
      t += dt;
      turn += dt * 0.9;
      bead.update(dt);
      // How many rocks are on the ball (each counts as it comes in, over the last quarter of its flight). The crust is
      // a sunflower of that many at a size to match, so it is closed from the first handful, and grows.
      let on = 0;
      for (const r of stones) on += smooth(clamp01((r.u - 0.75) / 0.25));
      const rad = GATHER.ball * Math.sqrt(on / N);
      if (t < T1) {
        bead.group.position.y = at.y + 1 + (GATHER.up - 1) * smooth(t / T1);
        ball.copy(bead.group.position);
      } else if (t < T2) {
        ball.copy(top);
        bead.group.position.copy(top);
        // The first rocks close over the bead, and it is not seen again.
        const gone = smooth(clamp01((on - 1) / 4));
        bead.group.scale.setScalar(BEAD * (1 - gone));
        bead.group.visible = gone < 0.98;
        beam.visible = true;
        beam.scale.set(0.28 + 0.07 * Math.sin(t * 40), GATHER.up, 0.28 + 0.07 * Math.sin(t * 40));
        beam.position.set(at.x, at.y + GATHER.up / 2, at.z);
        if (light) { light.pos.copy(top); light.intensity = 16; }
        const u = (t - T1) / GATHER.pull;
        // The ground comes up the beam, a rock at a time, some leaving a pit where they were.
        const want = Math.min(N, Math.ceil((N * u) / CRUST.by));
        while (stones.length < want) {
          const a = Math.random() * Math.PI * 2, r = 1 + Math.sqrt(Math.random()) * R;
          const from = this.ground(new Vector3(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r), 3);
          stones.push({
            from, lean: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), roll: Math.random() * Math.PI * 2,
            axis: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), u: 0,
            size: CRUST.size * (1 - CRUST.vary / 2 + Math.random() * CRUST.vary), q: new Quaternion(), spin: new Vector3(), p: from.clone(),
          });
          if ((stones.length - 1) % CRUST.pits === 0) {
            h.dig(from.x, from.z, 0.6, 0.12);
            h.fx.dust(from, 0.6);
          }
        }
        if (t >= tearAt) { tearAt += 0.4; h.tear?.(at.x, at.z, R, 5); }
        for (const e of h.enemies) {
          if (lifted.has(e) || !this.liftable(e) || !h.reachable(e, R, at)) continue;
          e.held = true;
          lifted.set(e, { from: new Vector3(e.pos.x, e.pos.y, e.pos.z), dir: new Vector3(Math.random() - 0.5, -0.2 - Math.random() * 0.6, Math.random() - 0.5).normalize(), u: 0 });
        }
        this.drawIn(top, R + 2, 10, dt);
      } else if (t < T3) {
        // It falls and catches fire.
        beam.visible = false;
        bead.group.visible = false;
        const u = Math.min(1, (t - T2) / GATHER.fall);
        ball.set(at.x, top.y + (at.y + GATHER.ball - top.y) * u * u, at.z);
        rocks.burn(u);
        if (light) { light.pos.copy(ball); light.intensity = 10 + 20 * u; }
        if ((trail -= dt) <= 0) {
          trail = 0.08;
          h.fx.sparks(ball, UP, 14, 0xff7a20, 5, 1);
          k.explosions.burst(_v.set(ball.x, ball.y + 1.5, ball.z), 1.4, { hot: 0xff8a30, smoke: 0.6, density: 8 });
        }
      } else if (!landed) {
        landed = true;
        bead.dispose();
        glow.visible = false;
        rocks.seam(ball, 0, 1, fire, 0);
        if (light) light.done = true;
        for (const e of lifted.keys()) { e.held = false; e.pos.y = h.heightAt(e.pos.x, e.pos.z, e.pos.y + 1); }
        const struck = k.blast(at, R, s.mult, 9, 0.12);
        for (const e of struck) {
          const dx = e.pos.x - at.x, dz = e.pos.z - at.z, d = Math.hypot(dx, dz) || 1;
          fling(e, (dx / d) * 7, 9, (dz / d) * 7);
        }
        lifted.clear();
        k.boom(at, 0xff7a20, R * 0.6, 1);
        k.quake(at, R * 0.8, 1);
        k.explosions.burst(_v.set(at.x, at.y + 1, at.z), R * 0.85, { hot: 0xff8a30, smoke: 1.4 });
        k.fires.ignite(at, R, 16, (x, z) => h.heightAt(x, z, at.y + 2));
        h.dig(at.x, at.z, R * 0.55, 0.6, 'burnt');
        h.smash(at.x, at.y + 1, at.z, R * 0.5, 'skill');
        h.pulse?.(0.7);
        h.audio.spell('rumble');
        // The ball breaks into a field of boulders: one in three whole, the rest broken smaller; each tumbles on from how it lay.
        for (let i = 0; i < stones.length; i++) {
          const r = stones[i];
          const dx = r.p.x - at.x, dz = r.p.z - at.z, d = Math.hypot(dx, dz) || 1, sp = 5 + Math.random() * 7;
          r.v = new Vector3((dx / d) * sp, 5 + Math.random() * 4, (dz / d) * sp);
          r.u = 1;
          if (i % 3) r.size *= 0.45 + Math.random() * 0.4;
          const w = Math.min(1, Math.abs(r.q.w)), half = Math.sqrt(1 - w * w);
          r.spin.set(r.q.x, r.q.y, r.q.z).multiplyScalar(half > 1e-4 ? ((r.q.w < 0 ? -2 : 2) * Math.acos(w)) / half : 0);
        }
      }
      if (!landed) {
        // The light inside: an ember under the rocks, and their own glow down in the crevices; white-hot, then fire as it falls.
        tint.lerpColors(hot, fire, clamp01((t - T2) / GATHER.fall));
        glow.visible = on > 0.5;
        glow.position.copy(ball);
        glow.scale.setScalar(Math.max(0.01, rad + CRUST.glow * Math.min(1, on / 8)));
        glow.material.color.copy(tint).multiplyScalar(CRUST.light);
        rocks.seam(ball, rad + CRUST.seam - CRUST.soft, rad + CRUST.seam, tint, on > 0.5 ? CRUST.light : 0);
      }
      // The rocks: up the beam to the bottom of the ball and onto it, round with it, then thrown out and lying where they land.
      _turn.setFromAxisAngle(UP, -turn);
      for (let i = 0; i < stones.length; i++) {
        const r = stones[i];
        if (r.v) {
          if (!r.rest) {
            r.v.y -= 9.81 * dt;
            r.p.addScaledVector(r.v, dt);
            const g = h.heightAt(r.p.x, r.p.z, r.p.y + 1);
            // (Only on its way down: the lowest rocks of a ball all but on the ground are thrown up like the rest.)
            if (r.v.y < 0 && r.p.y <= g + r.size * 0.3) { r.p.y = g + r.size * 0.3; r.rest = true; }
            r.spin.multiplyScalar(1 + dt);
          }
        } else {
          if (r.u < 1) r.u = Math.min(1, r.u + dt / CRUST.fly);
          crustDir(i, on, _d);
          onBall(_d, rad, _v);
          // (Flat on the ball where it sits, leaning its own way, turned with the ball.)
          r.q.setFromUnitVectors(UP, _n.copy(_d).addScaledVector(r.lean, CRUST.tilt).normalize()).multiply(_q2.setFromAxisAngle(UP, r.roll)).premultiply(_turn);
          if (r.u < 1) {
            const e = smooth(r.u);
            r.p.lerpVectors(r.from, _v, e);
            r.p.y += Math.sin(e * Math.PI) * 2;
            r.q.multiply(_q.setFromAxisAngle(r.axis, (1 - e) * 5));
          } else r.p.copy(_v);
        }
        const shrink = landed ? Math.max(0, Math.min(1, (T3 + GATHER.rest - t) / 1)) : Math.min(1, r.u * 3);
        rocks.place(i, r.p, r.v ? r.spin : r.q, r.size * shrink);
      }
      // (They leave the fireball hot and cool as they fly: ninety boulders orange for three seconds crossed the view as flat orange shapes.)
      if (landed) rocks.burn(Math.max(0, 1 - (t - T3) / GATHER.cool));
      for (const [e, m] of lifted) {
        if (!e.alive) { e.held = false; lifted.delete(e); continue; }
        m.u = Math.min(1, m.u + dt / 1.1);
        onBall(m.dir, rad + 0.6, _v);      // (on the crust as it is now: a mob is not left hanging off a ball still small)
        const q = smooth(m.u);
        e.pos.x = m.from.x + (_v.x - m.from.x) * q;
        e.pos.y = m.from.y + (_v.y - m.from.y) * q;
        e.pos.z = m.from.z + (_v.z - m.from.z) * q;
      }
      if (!landed || t < T3 + GATHER.rest) return false;
      done();
      return true;
    });
  }

  // --- Wren ---------------------------------------------------------------------------------------------------------

  /**
   * (DgxYfTJySSi) A blue orb in front of him (a white flash as it forms) rolls toward the crosshair; the light drains
   * to night blue; what it passes (mobs, planks, roof tiles, rubble) is dragged in, spun round it and crushed; then it
   * lets go and throws it all out, and the day comes back.
   */
  private azure(s: SpellDef, hand: Vector3, aim: Vector3): void {
    const h = this.h, k = this.k, c = h.controller;
    const way = this.heading(aim);
    const o = new Vector3(c.pos.x, c.pos.y, c.pos.z);
    const reach = Math.max(1.5, Math.min(way.d, AZURE.speed * AZURE.life));
    const orb = new GlowOrb('azure-orb', s.color, { core: 0xeaffff, rings: 4, shell: 0.45 });
    orb.group.scale.setScalar(1.2);
    const pos = new Vector3(o.x + way.x * 1.5, 0, o.z + way.z * 1.5);
    pos.y = h.heightAt(pos.x, pos.z, o.y + 2) + AZURE.height;
    orb.group.position.copy(pos);
    h.scene.add(orb.group);
    const light = h.lights?.hold(s.color, 14, 24);
    const lifted = new Map<Enemy, { a: number; r: number; y: number }>();
    const done = this.keep(() => {
      orb.dispose();
      if (light) light.done = true;
      for (const e of lifted.keys()) e.held = false;
      lifted.clear();
    });
    h.grade?.('azure', AZURE.life);
    h.pulse?.(0.6);
    h.fx.flash(hand, new Color(0xffffff), 3);
    h.audio.spell('vortex');
    let t = 0, d = 1.5, tick = AZURE.tick, tearAt = 0.3, dust = 0;
    this.tasks.push((dt) => {
      t += dt;
      orb.update(dt);
      d = Math.min(reach, d + AZURE.speed * dt);
      pos.x = o.x + way.x * d;
      pos.z = o.z + way.z * d;
      pos.y += (h.heightAt(pos.x, pos.z, pos.y + 1) + AZURE.height - pos.y) * Math.min(1, 6 * dt);
      orb.group.position.copy(pos);
      orb.group.scale.setScalar(1.2 + 0.1 * Math.sin(t * 20));
      if (light) light.pos.copy(pos);
      for (const e of h.enemies) {
        if (lifted.has(e) || !this.liftable(e)) continue;
        const r = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z);
        if (r > AZURE.radius || Math.abs(e.pos.y - pos.y) > 5 || !h.reachable(e, AZURE.radius, pos)) continue;
        e.held = true;
        lifted.set(e, { a: Math.atan2(e.pos.z - pos.z, e.pos.x - pos.x), r, y: e.pos.y });
      }
      for (const [e, m] of lifted) {
        if (!e.alive) { e.held = false; lifted.delete(e); continue; }
        m.r = Math.max(AZURE.core, m.r - 3 * dt);
        m.a += (2 + 6 / Math.max(0.8, m.r)) * dt;
        m.y += (pos.y - 0.7 - m.y) * Math.min(1, 3 * dt);
        e.pos.x = pos.x + Math.cos(m.a) * m.r;
        e.pos.z = pos.z + Math.sin(m.a) * m.r;
        e.pos.y = m.y;
      }
      if ((tick -= dt) <= 0) {
        tick = AZURE.tick;
        for (const e of lifted.keys()) h.hit(e, s.mult, 0, 0.02, new Vector3(e.pos.x, e.pos.y + 0.8, e.pos.z));
        h.fx.sparks(pos, UP, 14, s.color, -5, 0.8);
      }
      if (t >= tearAt) { tearAt = t + 0.35; h.tear?.(pos.x, pos.z, 3.2, 4); }
      this.drawIn(pos, AZURE.radius + 2, 26, dt);
      if ((dust -= dt) <= 0) {
        dust = 0.15;
        const a = Math.random() * Math.PI * 2;
        h.fx.dust(_v.set(pos.x + Math.cos(a) * 4, h.heightAt(pos.x + Math.cos(a) * 4, pos.z + Math.sin(a) * 4, pos.y), pos.z + Math.sin(a) * 4), 0.7);
      }
      if (t < AZURE.life) return false;
      // It lets go: everything it held is thrown out every way.
      for (const [e, m] of lifted) {
        e.held = false;
        h.hit(e, s.mult * 2, 6, 0.08, new Vector3(e.pos.x, e.pos.y + 0.8, e.pos.z));
        fling(e, Math.cos(m.a) * AZURE.out, 7, Math.sin(m.a) * AZURE.out);
      }
      lifted.clear();
      this.spitOut(pos, AZURE.radius + 2, 13);
      k.boom(pos, s.color, 2.4, 0.7);
      h.pulse?.(0.5);
      h.audio.spell('whoomph');
      done();
      return true;
    });
  }

  /**
   * (DgiMwGhKfYd) A spear of crackling blue-white lightning forms in his raised hand, a blue rune disc behind it; he
   * throws it and it bursts where aimed into a wide web of bolts. For a few seconds after, while he is in the air or
   * dashing, bolts rain on the ground under him.
   */
  private spear(s: SpellDef, hand: Vector3, aim: Vector3): void {
    const h = this.h, c = h.controller, k = this.k;
    const way = this.heading(aim);
    c.yaw = Math.atan2(way.z, way.x);
    const spear = spearOf();
    h.scene.add(spear);
    const done = this.keep(() => disposeGroup(spear));
    const to = aim.clone();
    k.runes.tip(new Vector3(hand.x - way.x * 0.5, hand.y + 0.5, hand.z - way.z * 0.5), to, s.color, SPEAR.charge + 0.1);
    h.audio.spell('charge');
    let t = 0, crackle = 0;
    const held = new Vector3();
    const charge: Task = (dt) => {
      t += dt;
      held.set(c.pos.x - Math.sin(c.yaw) * 0.25, c.pos.y + 2.1, c.pos.z + Math.cos(c.yaw) * 0.25);
      spear.position.copy(held);
      spear.quaternion.setFromUnitVectors(UP, _v.subVectors(to, held).normalize());
      if ((crackle -= dt) <= 0) {
        crackle = 0.07;
        const a = new Vector3().copy(held).addScaledVector(_v, (Math.random() - 0.5) * 2);
        const b = new Vector3(a.x + (Math.random() - 0.5) * 0.8, a.y + (Math.random() - 0.5) * 0.8, a.z + (Math.random() - 0.5) * 0.8);
        this.lightning.strike(a, b, BOLT, 0.12);
      }
      if (t < SPEAR.charge) return false;
      this.throwSpear(s, spear, held.clone(), to, done);
      return true;
    };
    this.tasks.push(charge);
    this.own.set(charge, done);
  }

  private throwSpear(s: SpellDef, spear: ReturnType<typeof spearOf>, from: Vector3, to: Vector3, done: () => void): void {
    const h = this.h, c = h.controller;
    const T = Math.max(0.1, from.distanceTo(to) / SPEAR.speed);
    let t = 0;
    h.audio.spell('whoosh');
    this.tasks.push((dt) => {
      t += dt;
      spear.position.lerpVectors(from, to, Math.min(1, t / T));
      h.fx.sparks(spear.position, UP, 2, s.color, 1, 1);
      if (t < T) return false;
      done();
      this.burst(s, to);
      return true;
    });
    // The rain under him while he is in the air (his own: it ends with his turn).
    let rt = 0, every = 0, n = 0;
    const rain: Task = (dt) => {
      rt += dt;
      if ((c.mode !== 'ground' || c.dashLeft > 0) && (every -= dt) <= 0) {
        every = SPEAR.every;
        const p = this.ground(new Vector3(c.pos.x + (Math.random() - 0.5) * 1.6, c.pos.y, c.pos.z + (Math.random() - 0.5) * 1.6), 1);
        this.lightning.strike(new Vector3(p.x + (Math.random() - 0.5) * 3, p.y + 16, p.z + (Math.random() - 0.5) * 3), p, BOLT, 0.4);
        this.hitAt(p, 1.8, s.mult * 0.35, 2, new Set());
        h.fx.shock(p, s.color, 1.8, 0.3);
        h.fx.sparks(p, UP, 10, s.color, 5, 1);
        h.dig(p.x, p.z, 0.4, 0.04, 'burnt');
        if (n++ % 2 === 0) h.audio.spell('zap');
      }
      return rt >= SPEAR.rain;
    };
    this.tasks.push(rain);
    this.own.set(rain, () => {});
  }

  /** Where the spear lands: a web of bolts across the ground, everything in it struck. */
  private burst(s: SpellDef, at: Vector3): void {
    const h = this.h, k = this.k;
    const struck = k.blast(at, SPEAR.radius, s.mult, 5, 0.1);
    k.boom(at, s.color, 2.2, 0.6);
    const mid = new Vector3(at.x, at.y + 0.6, at.z);
    for (let i = 0; i < SPEAR.bolts; i++) {
      const a = (i / SPEAR.bolts) * Math.PI * 2 + Math.random() * 0.6, r = SPEAR.radius * (0.7 + Math.random() * 0.5);
      this.lightning.strike(mid, this.ground(new Vector3(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r)), BOLT, 0.3);
    }
    for (const e of struck.slice(0, 4)) this.lightning.strike(mid, new Vector3(e.pos.x, e.pos.y + 1, e.pos.z), BOLT, 0.25);
    h.grade?.('storm', 1.2);
    h.lights?.flash(_v.set(at.x, at.y + 2, at.z), 0xcfe0ff, 60, 30, 0.35);
    h.pulse?.(0.5);
    h.dig(at.x, at.z, 1.4, 0.2, 'burnt');
    h.audio.spell('zap');
  }

  // --- Orlan --------------------------------------------------------------------------------------------------------

  /**
   * (DgW6VFjhHy_) He raises his staff; a small sun forms over it and swells into a huge one while a golden rune circle
   * opens on the ground at the crosshair; he hurls it down: a white flash, a dome of fire, the field left black and
   * burning, steam rising.
   */
  private zenith(s: SpellDef, aim: Vector3): void {
    const h = this.h, c = h.controller, k = this.k, R = ZENITH.radius;
    const at = this.ground(aim.clone());
    // (The playtest of 2026-12-26: "after it explodes it leaves a circle mark in the middle of the air". Aimed at a
    // hut, the golden circle and the dome of fire were drawn round the roof, 7 m across at its height. The circle lies
    // on the ground round the target: the middle height of the ground about it.)
    // (Only ground it could lie on counts: never higher than the target, so roofs either side of a street are not
    // it, and never more than a tall house's height below, so the void beside a bridge is not it either.)
    const floor = at.clone();
    {
      const ys = [at.y];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, y = h.heightAt(at.x + Math.cos(a) * R * 0.6, at.z + Math.sin(a) * R * 0.6, at.y + 2);
        if (y <= at.y + ZENITH_FLOOR.over && y >= at.y - ZENITH_FLOOR.under) ys.push(y);
      }
      floor.y = ys.sort((p, q) => p - q)[ys.length >> 1];
    }
    const sun = new ZenithSun('zenith-sun');
    sun.group.scale.setScalar(0.2);
    h.scene.add(sun.group);
    const light = h.lights?.hold(0xffb040, 0, 40);
    k.runes.cast(floor, s.color, { radius: R, hold: ZENITH.grow + ZENITH.fly });
    const done = this.keep(() => { sun.dispose(); if (light) light.done = true; });
    const from = new Vector3();
    let t = 0, hit = false, spark = 0;
    h.audio.spell('charge');
    this.tasks.push((dt) => {
      t += dt;
      sun.update(dt);
      if (t < ZENITH.grow) {
        const u = t / ZENITH.grow, size = 0.2 + (ZENITH.size - 0.2) * (1 - (1 - u) * (1 - u));
        sun.group.scale.setScalar(size);
        sun.group.position.set(c.pos.x, c.pos.y + 2.6 + size * 1.15, c.pos.z);
        from.copy(sun.group.position);
        if (light) { light.pos.copy(from); light.intensity = 6 + 26 * u; }
        if ((spark -= dt) <= 0) { spark = 0.1; h.fx.sparks(from, UP, 6, 0xffc040, 3, 1); }
        return false;
      }
      if (t < ZENITH.grow + ZENITH.fly) {
        const u = (t - ZENITH.grow) / ZENITH.fly;
        sun.group.position.lerpVectors(from, _v.set(at.x, at.y + ZENITH.size * 0.4, at.z), u * u);
        if (light) light.pos.copy(sun.group.position);
        return false;
      }
      if (!hit) {
        hit = true;
        // (It bursts on the target: the last frame of its flight left it short of it, by more the slower the frame.)
        sun.group.position.set(at.x, at.y + ZENITH.size * 0.4, at.z);
        sun.group.name = 'zenith-burst';
        if (light) light.done = true;
        h.pulse?.(1);
        h.lights?.flash(_v.set(at.x, at.y + 3, at.z), 0xfff4e0, 90, 60, 0.6);
        k.explosions.burst(_v.set(at.x, at.y + 1.2, at.z), R * 1.05, { hot: 0xffc860, smoke: 1.5, density: 16 });
        k.blast(at, R, s.mult, 12, 0.14);
        k.boom(floor, s.color, R * 0.55, 1.3);
        h.smash(at.x, at.y + 1, at.z, R * 0.45, 'skill');
        h.dig(at.x, at.z, R * 0.85, 0.7, 'burnt');
        k.fires.ignite(at, R, 26, (x, z) => h.heightAt(x, z, at.y + 2), [8, 14]);
        h.smoke?.(at, R * 0.7, 0xcfc6bc, 6);
        h.audio.spell('whoomph');
        h.audio.spell('rumble');
      }
      // The sun itself bursts: it swells into the fireball and thins out to nothing in ZENITH_BURST s (no dome: a
      // half ball of flat colour stood round the roof with its rim showing).
      const u = (t - ZENITH.grow - ZENITH.fly) / ZENITH_BURST;
      if (u < 1) {
        sun.group.scale.setScalar(ZENITH.size + (R * 0.9 - ZENITH.size) * (1 - (1 - u) * (1 - u)));
        sun.burst(u);
        return false;
      }
      done();
      return true;
    });
  }

  /** (DgaeJYgTh5V) Rune circles stack up over the target, then a fireball blast fills the view and leaves the field burning. */
  private explosion(s: SpellDef, aim: Vector3): void {
    const h = this.h, k = this.k, R = EXPLOSION.radius;
    const at = this.ground(aim.clone());
    k.runes.cast(at, s.color, { radius: 4.5, stack: 4, height: 15, hold: EXPLOSION.lead });
    const light = h.lights?.hold(0xff7a30, 0, 30);
    light?.pos.set(at.x, at.y + 6, at.z);
    const done = this.keep(() => { if (light) light.done = true; });
    h.audio.spell('charge');
    let t = 0, spark = 0;
    this.tasks.push((dt) => {
      t += dt;
      if (t < EXPLOSION.lead) {
        if (light) light.intensity = 20 * (t / EXPLOSION.lead);
        if ((spark -= dt) <= 0) { spark = 0.08; h.fx.sparks(_v.set(at.x, at.y + Math.random() * 14, at.z), UP, 6, s.color, 3, 1); }
        return false;
      }
      done();
      k.explosions.burst(_v.set(at.x, at.y + 1.5, at.z), R * 1.25, { hot: 0xffa040, smoke: 1.6, density: 18 });
      k.explosions.burst(_v.set(at.x, at.y + R * 0.9, at.z), R * 0.8, { hot: 0xffd080, smoke: 1 });
      k.blast(at, R, s.mult, 12, 0.14);
      k.boom(at, s.color, R * 0.7, 1.4);
      h.smash(at.x, at.y + 1, at.z, R * 0.55, 'skill');
      h.smash(at.x, at.y + 5, at.z, R * 0.45, 'skill');
      h.dig(at.x, at.z, R * 0.8, 0.6, 'burnt');
      k.fires.ignite(at, R * 1.1, 30, (x, z) => h.heightAt(x, z, at.y + 2));
      h.pulse?.(0.9);
      h.lights?.flash(_v.set(at.x, at.y + 3, at.z), 0xffb060, 80, 50, 0.6);
      h.smoke?.(at, R * 0.8, 0x2a1a14, 5);
      h.audio.spell('whoomph');
      h.audio.spell('rumble');
      return true;
    });
  }

  /**
   * (DgaeJYgTh5V) A purple orb ringed round is charged in his hand, then fired: it flies straight on, boring a round
   * hole through every wall, tower and mob in its line, at the height it was fired (or up to what he aims at).
   */
  private hollow(s: SpellDef, aim: Vector3): void {
    const h = this.h, c = h.controller;
    const way = this.heading(aim);
    c.yaw = Math.atan2(way.z, way.x);
    const orb = new GlowOrb('hollow-orb', s.color, { core: 0xf4e4ff, rings: 2, shell: 0.5 });
    orb.group.scale.setScalar(0.15);
    h.scene.add(orb.group);
    const done = this.keep(() => orb.dispose());
    const p = new Vector3();
    let t = 0;
    h.audio.spell('charge');
    const charge: Task = (dt) => {
      t += dt;
      orb.update(dt);
      p.set(c.pos.x + Math.cos(c.yaw) * 0.8, c.pos.y + 1.5, c.pos.z + Math.sin(c.yaw) * 0.8);
      orb.group.position.copy(p);
      orb.group.scale.setScalar(0.2 + 0.6 * Math.min(1, t / HOLLOW.charge));
      h.fx.sparks(p, UP, 2, s.color, -2, 1);
      if (t < HOLLOW.charge) return false;
      this.hollowFly(s, orb, p.clone(), aim, done);
      return true;
    };
    this.tasks.push(charge);
    this.own.set(charge, done);
  }

  private hollowFly(s: SpellDef, orb: GlowOrb, from: Vector3, aim: Vector3, done: () => void): void {
    const h = this.h, k = this.k;
    const dir = new Vector3(aim.x, Math.max(aim.y + 1.2, from.y), aim.z).sub(from);
    if (dir.lengthSq() < 0.25) dir.set(Math.cos(h.controller.yaw), 0, Math.sin(h.controller.yaw));
    dir.normalize();
    const once = new Set<Enemy>();
    const trail: Vector3[] = [from.clone()];
    let d = 0, next = 0, mark = 0;
    h.audio.spell('whoosh');
    this.tasks.push((dt) => {
      orb.update(dt);
      const end = Math.min(HOLLOW.reach, d + HOLLOW.speed * dt);
      while (next <= end) {
        const q = from.clone().addScaledVector(dir, next);
        h.smash(q.x, q.y, q.z, HOLLOW.bore, 'skill');
        for (const e of this.hitAt(q, HOLLOW.bore, s.mult, 4, once)) h.fx.flash(_v.set(e.pos.x, e.pos.y + 1, e.pos.z), new Color(s.color), 1.6);
        next += HOLLOW.step;
      }
      d = end;
      orb.group.position.copy(from).addScaledVector(dir, d);
      if ((mark -= dt) <= 0) {
        mark = 0.04;
        trail.push(orb.group.position.clone());
        if (trail.length > 7) trail.shift();
        k.water.ribbon(trail, { width: 0.8, life: 0.45, color: s.color });
      }
      if (d < HOLLOW.reach) return false;
      k.boom(orb.group.position, s.color, 1.4, 0.2);
      done();
      return true;
    });
  }

  /**
   * (Dgnxo3hu1f4) A bolt splits the air before him and a tall jagged tear opens there, white-hot at its rim; through it
   * is the place he aimed at, far off. Walk through it and he is there. Left alone, it closes.
   */
  private rift(aim: Vector3): void {
    const h = this.h, c = h.controller;
    const way = this.heading(aim);
    const dest = way.d <= RIFT.reach ? aim.clone() : this.ground(new Vector3(c.pos.x + way.x * RIFT.reach, aim.y, c.pos.z + way.z * RIFT.reach), 4);
    const at = this.ground(new Vector3(c.pos.x + way.x * RIFT.ahead, c.pos.y, c.pos.z + way.z * RIFT.ahead), 1.5);
    const fx = new RiftFx('rift', RIFT.width, RIFT.height);
    fx.mesh.position.set(at.x, at.y + RIFT.height / 2 + 0.1, at.z);
    // (Its face turned to him: the plane's front is its local +z.)
    fx.mesh.rotation.y = Math.atan2(-way.x, -way.z);
    fx.cam.position.set(dest.x - way.x * 1.5, dest.y + 1.7, dest.z - way.z * 1.5);
    fx.cam.lookAt(dest.x + way.x * 12, dest.y + 1.4, dest.z + way.z * 12);
    fx.cam.updateMatrixWorld();
    fx.seen = !!h.peek;
    h.scene.add(fx.mesh);
    this.lightning.strike(new Vector3(at.x, at.y + RIFT.height + 3, at.z), new Vector3(at.x, at.y, at.z), 0xeaf4ff, 0.5);
    h.lights?.flash(_v.set(at.x, at.y + 2, at.z), 0xeaf4ff, 40, 20, 0.3);
    h.audio.spell('zap');
    const done = this.keep(() => fx.dispose());
    const side = () => (c.pos.x - at.x) * way.x + (c.pos.z - at.z) * way.z;
    let before = side(), t = 0, closing = -1, frame = 0;
    this.tasks.push((dt) => {
      t += dt;
      fx.update(dt);
      if (closing < 0) fx.open = Math.min(1, t / RIFT.open);
      else {
        fx.open = Math.max(0, 1 - (t - closing) / 0.3);
        if (fx.open <= 0) { done(); return true; }
      }
      if (h.peek && (frame++ & 1) === 0) h.peek(fx.cam, fx.target, fx.mesh);
      if (closing >= 0) return false;
      const now = side();
      const lat = Math.abs((c.pos.x - at.x) * -way.z + (c.pos.z - at.z) * way.x);
      if (t >= RIFT.open * 0.6 && before < 0 && now >= 0 && lat < RIFT.width / 2 && c.pos.y > at.y - 1 && c.pos.y < at.y + RIFT.height) {
        // Through: he steps out at the far end (a friend's rift replayed here moves only their own body, by the net).
        if (!h.moveOnly) {
          h.blink?.(dest.x + way.x * 0.6, dest.y, dest.z + way.z * 0.6, Math.atan2(way.z, way.x));
          this.lightning.strike(new Vector3(dest.x, dest.y + 8, dest.z), dest, 0xeaf4ff, 0.4);
          h.fx.flash(_v.set(dest.x, dest.y + 1.2, dest.z), new Color(0xeaf4ff), 3);
          h.fx.sparks(_v, UP, 24, 0xeaf4ff, 5, 1);
          h.audio.spell('whoosh');
        }
        closing = t;
      }
      before = now;
      if (t >= RIFT.life) closing = t;
      return false;
    });
  }

  // --- round 11 -----------------------------------------------------------------------------------------------------

  /**
   * (DhEHHzEOGeE, DhGN75ANhdA, DhI91CLu9oh) He drops into a crouch, a fist to each side, a knot of white light at each
   * hand, and the air before him cracks like a pane of glass, the cracks branching and growing; pebbles hop off the
   * ground, plates of turf tilt up down the lane ahead, the ground shakes harder, the view itself breaks into shards.
   * Then he throws both fists up: the screen shatters, and a blast front runs the lane, striking each mob in it once
   * and throwing it on, breaking what stands, and leaving a trench.
   *
   * The build is his own: his turn ending, or his leaving the spot (a dodge frees him without ending his turn), calls
   * it off with nothing broken. Once the front is away it runs on by itself.
   */
  private worldbreak(s: SpellDef, aim: Vector3): void {
    const h = this.h, c = h.controller, k = this.k, W = WORLDBREAK;
    const way = this.heading(aim);
    const yaw = Math.atan2(way.z, way.x);
    c.yaw = yaw;
    const right = { x: -way.z, z: way.x };
    /** Where he cast: the lane starts here, and the leash is measured from here. */
    const o = this.ground(new Vector3(c.pos.x, c.pos.y, c.pos.z), 1);
    const knots = [0, 1].map(() => new GlowOrb('worldbreak-knot', s.color, { core: 0xffffff, rings: 0, shell: 0.6, halo: 0.22 }));
    // (Thin lines of one width end to end: cracks, not Crimson Domain's slivers.)
    const cracks = new Slashes('worldbreak-cracks', 0xffffff, Math.ceil(W.build / CRACK.every) + 8, 0.016, 1);
    const slabs = new Slabs('worldbreak-slabs', W.slabs);
    const rocks = new Rocks('worldbreak-rocks', PEBBLES + RUBBLE);
    h.scene.add(knots[0].group, knots[1].group, cracks.mesh, slabs.mesh, rocks.mesh);
    const light = h.lights?.hold(s.color, 0, 16);
    const cue = h.shatter?.();
    if (cue) cue.tint = s.color;
    const done = this.keep(() => {
      for (const kn of knots) kn.dispose();
      cracks.dispose(); slabs.dispose(); rocks.dispose();
      if (light) light.done = true;
      if (cue) cue.done = true;
    });

    // His fists (the cast's own, SLAM_RIGHT and SLAM_LEFT), in the world.
    const fists = [new Vector3(), new Vector3()];
    // (Each knot of light, and the cracks struck from it, a hand's breadth outside its fist: the two a stride and more
    // apart, either side of him, as the reel has them.)
    const hand = (keys: readonly HandKey[], at: number, out: Vector3): void => {
      handAt(keys, at, _v);
      const side = _v.x + Math.sign(_v.x) * KNOT_OUT;
      out.set(c.pos.x + right.x * side + way.x * _v.z, c.pos.y + _v.y, c.pos.z + right.z * side + way.z * _v.z);
    };
    const hands = (t: number): void => { const at = slamAt(t); hand(SLAM_RIGHT, at, fists[0]); hand(SLAM_LEFT, at, fists[1]); };
    const screen = (t: number): void => {
      if (!cue || cue.done) return;
      const at = worldbreakScreen(t);
      cue.crack = at.crack; cue.shard = at.shard; cue.wedge = at.wedge; cue.lines = at.lines; cue.flash = at.flash; cue.black = at.black; cue.ink = at.ink; cue.fall = at.fall;
      cue.a.copy(fists[0]); cue.b.copy(fists[1]);
      if (at.done) cue.done = true;
    };

    // The pane of cracked air: its cracks grow from a few tips, each piece a straight run off the last, forking now and then.
    // (Before his chest, wherever he stands or hangs in the air; the lane itself is on the ground under him.)
    const pane = new Vector3(o.x + way.x * PANE.ahead, c.pos.y + PANE.height, o.z + way.z * PANE.ahead);
    const onPane = (u: number, v: number) => new Vector3(pane.x + right.x * u, pane.y + v, pane.z + right.z * u);
    const tips: Array<{ u: number; v: number; a: number }> = [];
    for (let i = 0; i < 5; i++) tips.push({ u: 0, v: 0, a: (i / 5) * Math.PI * 2 + Math.random() * 0.8 });
    const grow = (left: number): void => {
      const tip = tips[Math.floor(Math.random() * tips.length)];
      const a = tip.a + (Math.random() - 0.5) * 1.1, len = CRACK.min + Math.random() * CRACK.more;
      const u = Math.max(-PANE.side, Math.min(PANE.side, tip.u + Math.cos(a) * len)), v = Math.max(-PANE.down, Math.min(PANE.up, tip.v + Math.sin(a) * len));
      // (Whole until the blow, then gone in a blink.)
      cracks.cut(onPane(tip.u, tip.v), onPane(u, v), 0.22, Math.max(0, left));
      if (tips.length < 14 && Math.random() < 0.3) tips.push({ u, v, a: a + (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 0.6) });
      // (A tip that has run to the pane's edge turns back in.)
      const out = Math.abs(u) >= PANE.side || v >= PANE.up || v <= -PANE.down;
      tip.u = u; tip.v = v; tip.a = out ? Math.atan2(-v, -u) + (Math.random() - 0.5) : a;
    };

    // The stones: pebbles that hop while he builds (gone when they land), then the rubble the blast throws (it lies).
    const heightAt: HeightAt = (x, z, y) => h.heightAt(x, z, y);
    const stones = new Stones(rocks, heightAt);
    const under = (x: number, z: number, y: number, was: number): number => groundUnder(heightAt, x, z, y, was);
    let pebble = 0, chunk = 0;

    // The plates of turf down the lane: where each will tilt up, how far, and when.
    interface Plate { hinge: Vector3; along: number; yaw: number; tilt: number; aim: number; roll: number; w: number; t: number; d: number; from: number; p: Vector3; v: Vector3 | null; spin: number; rest: boolean; ground: number }
    const plates: Array<Plate | null> = [];
    for (let i = 0; i < W.slabs; i++) {
      const along = 3 + (i + Math.random() * 0.6) * ((W.length - 5) / W.slabs), lat = (Math.random() - 0.5) * (W.width - 3.5);
      const x = o.x + way.x * along + right.x * lat, z = o.z + way.z * along + right.z * lat;
      const g = h.heightAt(x, z, o.y + 1.5);
      // (No turf to tear off a roof, nor out of the air past a cliff's edge.)
      if (Math.abs(g - o.y) > 3) { plates.push(null); continue; }
      plates.push({
        hinge: new Vector3(x, g, z), along, yaw: yaw + (Math.random() - 0.5) * 1.8, tilt: 0, aim: ((21 + Math.random() * 28) * Math.PI) / 180, roll: (Math.random() - 0.5) * 0.16,
        w: 2.2 + Math.random() * 1.4, t: 0.32 + Math.random() * 0.2, d: 1.8 + Math.random() * 1.2, from: W.slabsAt + (along / W.length) * 0.22,
        p: new Vector3(), v: null, spin: 0, rest: false, ground: g,
      });
    }
    /** How high a plate's middle rides over the ground when it lies tipped `tilt` on one edge. */
    const lie = (pl: Plate): number => (pl.d / 2) * Math.abs(Math.sin(pl.tilt)) + (pl.t / 2) * Math.abs(Math.cos(pl.tilt)) - 0.04;
    const movePlates = (t: number, dt: number, shrink: number): void => {
      for (let i = 0; i < plates.length; i++) {
        const pl = plates[i];
        if (!pl || t < pl.from) continue;
        if (!pl.v) {
          // Hinged on its near edge, its far edge heaved up (out of the ground: a plate lying level is under it).
          const u = clamp01((t - pl.from) / 0.3);
          pl.tilt = -pl.aim * (1 - (1 - u) * (1 - u));
          const a = -pl.tilt, out = (pl.d / 2) * Math.cos(a) + (pl.t / 2) * Math.sin(a);
          pl.p.set(pl.hinge.x + Math.cos(pl.yaw) * out, pl.hinge.y - 0.04 + (pl.d / 2) * Math.sin(a) - (pl.t / 2) * Math.cos(a), pl.hinge.z + Math.sin(pl.yaw) * out);
        } else if (!pl.rest) {
          pl.v.y -= 9.81 * dt;
          pl.p.addScaledVector(pl.v, dt);
          pl.tilt += pl.spin * dt;
          pl.ground = under(pl.p.x, pl.p.z, pl.p.y, pl.ground);
          if (pl.v.y < 0 && pl.p.y <= pl.ground + lie(pl)) {
            // Down: it lies as it fell, tipped on an edge.
            pl.tilt = (Math.random() < 0.5 ? -1 : 1) * (0.08 + Math.random() * 0.5);
            pl.rest = true;
            pl.p.y = pl.ground + lie(pl);
            h.fx.dust(_v.set(pl.p.x, pl.ground, pl.p.z), 1.1);
          }
        }
        slabs.place(i, pl.p, pl.yaw, pl.tilt, pl.roll, pl.w * shrink, pl.t * shrink, pl.d * shrink);
      }
    };

    h.audio.spell('charge');
    h.audio.spell('moon');
    // (A roll still running out as he casts is not one that calls it off: only one begun after.)
    let t = 0, crackAt = 0, pebbleAt = 0.15, raised = false, lined = false, held = 0, wasRolling = rolling(c);
    const build: Task = (dt) => {
      t += dt;
      // Off the spot (a dodge, a blow that threw him), or a fresh dodge roll even where a wall stops it short of the
      // leash: it is called off, nothing broken. (A dodge frees him from the cast without ending his turn, so nothing
      // else would tell. A friend's dash state is not kept on this screen: their cast is judged by the leash alone.)
      const roll = !h.moveOnly && rolling(c);
      if ((roll && !wasRolling) || Math.hypot(c.pos.x - o.x, c.pos.z - o.z) > W.leash) { done(); return true; }
      wasRolling = roll;
      if (!h.moveOnly) c.yaw = yaw;
      const u = Math.min(1, t / W.build);
      hands(t);
      knots.forEach((kn, i) => {
        kn.group.position.copy(fists[i]);
        kn.group.scale.setScalar((0.05 + 0.08 * u) * (1 + 0.12 * Math.sin(t * 38 + i * 2)));
        kn.update(dt);
      });
      if (light) { light.pos.copy(fists[0]); light.intensity = 2 + 12 * u; }
      cracks.update(dt);
      while (crackAt <= t && crackAt < W.build) { grow(W.build - t); crackAt += CRACK.every; }
      // Pebbles hop off the ground before him, higher as it builds.
      while (pebbleAt <= t && pebbleAt < W.build) {
        pebbleAt += 0.07;
        const along = 0.8 + Math.random() * 11, lat = (Math.random() - 0.5) * 9;
        const p = this.ground(new Vector3(o.x + way.x * along + right.x * lat, o.y, o.z + way.z * along + right.z * lat), 1.5);
        if (Math.abs(p.y - o.y) < 3) stones.toss(pebble++ % PEBBLES, p, new Vector3((Math.random() - 0.5) * 1.2, 2.4 + Math.random() * 1.6 + 2.2 * u, (Math.random() - 0.5) * 1.2), 0.1 + Math.random() * 0.14, false);
      }
      if (!raised && t >= W.slabsAt) {
        raised = true;
        h.audio.spell('grind');
        h.tear?.(o.x + way.x * W.length * 0.3, o.z + way.z * W.length * 0.3, FRONT.tear, 4);
      }
      movePlates(t, dt, 1);
      stones.update(dt, 1);
      // The ground's shake, held at a level that rises as he builds (the camera's drains 1.4 a second).
      held = Math.max(0, held - 1.4 * dt);
      const want = 0.1 + 0.2 * u;
      if (want > held) { h.shake(want - held); held = want; }
      if (!lined && t >= W.build - 0.09) { lined = true; h.pulse?.(0.6); }
      screen(t);
      if (t < W.build) return false;

      // The release: the pane bursts and the front is away.
      for (const kn of knots) kn.dispose();
      if (light) light.done = true;
      const blow = fists[0].clone();
      h.fx.flash(blow, 0xffffff, 5);
      h.fx.flash(pane, s.color, 7);
      h.fx.shock(o, s.color, 7, 0.45);
      h.fx.sparks(pane, _v.set(way.x, 0.35, way.z), 50, s.color, 14, 0.7);
      h.lights?.flash(_v.set(pane.x, pane.y + 0.6, pane.z), 0xfff4e0, 80, 45, 0.5);
      h.audio.shatter();
      h.audio.spell('whoomph');
      h.audio.spell('rumble');
      h.shake(1.4);
      this.tasks.push(wave);
      return true;
    };

    // The front: down the lane at W.wave, a blow every W.step.
    const once = new Set<Enemy>();
    const digs: Array<{ x: number; z: number; r: number; d: number }> = [];
    /** A blow's reach `d` metres down the lane, cut back at the lane's two ends: nothing behind him, a metre past its end at most. */
    const fit = (r: number, d: number) => Math.min(r, d, W.length - d + 1);
    let d = 0, next: number = W.step, level = o.y, wt = 0, smoked = false, seatAt = 0, cracking = true;
    const strike = (dist: number): void => {
      const q = new Vector3(o.x + way.x * dist, 0, o.z + way.z * dist);
      // (The lane's own level, step to step: a wall or a house in the way is broken through, not climbed.)
      const g = h.heightAt(q.x, q.z, level + 1.5);
      if (g <= level + 2) level = g;
      q.y = level;
      // Every mob the front has come to, the nearest first, each once: in the lane (ahead of where he stood, inside
      // its width, short of its end), and within the blow's reach (half the lane's width) of the lane's middle abreast
      // of it. So the lane struck is the lane shown, its corners too, and each blow still goes by `reachable`.
      const got: Array<{ e: Enemy; along: number }> = [];
      for (const e of h.enemies) {
        if (!e.alive || once.has(e)) continue;
        const dx = e.pos.x - o.x, dz = e.pos.z - o.z, along = dx * way.x + dz * way.z;
        const body = (e.def.bodyRadius ?? 0.4) * (e.def.scale ?? 1);
        if (along < -body || along > Math.min(dist + W.step, W.length + body) || Math.abs(dx * right.x + dz * right.z) > W.width / 2 + body) continue;
        const abreast = Math.max(0, Math.min(W.length, along));
        if (h.reachable(e, FRONT.hit, _v.set(o.x + way.x * abreast, q.y, o.z + way.z * abreast))) got.push({ e, along });
      }
      got.sort((a, b) => a.along - b.along);
      for (const { e } of got) {
        once.add(e);
        h.hit(e, s.mult, 10, 0.06, new Vector3(e.pos.x, e.pos.y + 0.8, e.pos.z));
        // Thrown on down the lane (never a boss: fling leaves them standing).
        fling(e, way.x * (7 + Math.random() * 4) + right.x * (Math.random() - 0.5) * 4, 7 + Math.random() * 3, way.z * (7 + Math.random() * 4) + right.z * (Math.random() - 0.5) * 4);
      }
      h.smash(q.x, q.y + 1.5, q.z, fit(FRONT.low, dist), 'skill');
      h.smash(q.x, q.y + 5, q.z, fit(FRONT.high, dist), 'skill');
      h.tear?.(q.x, q.z, fit(FRONT.tear, dist), 6);
      k.quake(q, 3.2, 0.45, W.dust);
      // (Dug a step behind the front: a crater is refused beside anything still standing, so the breaking goes first.)
      // Its radius is cut back at the lane's ends: a crater's raised rim runs half a radius past its bowl, and even that
      // must stop short of his own feet.
      digs.push({ x: q.x, z: q.z, r: Math.min(W.dig, (dist - 0.3) / 1.5, W.length - dist + 0.6), d: dist });
      // Rubble: thrown up and on, to lie where it lands.
      for (let n = 0; n < 3 && chunk < RUBBLE; n++, chunk++) {
        const lat = (Math.random() - 0.5) * (W.width - 3), out = 3 + Math.random() * 6;
        stones.toss(PEBBLES + chunk, new Vector3(q.x + right.x * lat, q.y + 0.3, q.z + right.z * lat),
          new Vector3(way.x * out + right.x * (Math.random() - 0.5) * 6, 6 + Math.random() * 5, way.z * out + right.z * (Math.random() - 0.5) * 6), 0.45 + Math.random() * 0.65, true);
      }
    };
    const wave: Task = (dt) => {
      wt += dt;
      d = Math.min(W.length, d + W.wave * dt);
      while (next <= d && next < W.length) { strike(next); next += W.step; }
      // One crater a tick at most (each redraws the ground under it), and never where the front has only just come.
      if (digs.length && (d >= digs[0].d + W.step || d >= W.length)) {
        const g = digs.shift()!;
        h.dig(g.x, g.z, g.r, W.depth);
      }
      // The plates the front has reached are thrown with the rest.
      for (const pl of plates) {
        if (!pl || pl.v || pl.along > d) continue;
        pl.v = new Vector3(way.x * (4 + Math.random() * 5) + right.x * (Math.random() - 0.5) * 4, 6 + Math.random() * 4, way.z * (4 + Math.random() * 5) + right.z * (Math.random() - 0.5) * 4);
        pl.spin = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 4);
        pl.ground = pl.hinge.y;
      }
      // What lies about is set back on the ground now and then (a crater dug under it late takes it down too).
      if ((seatAt -= dt) <= 0) {
        seatAt = 0.3;
        stones.seat();
        for (const pl of plates) if (pl?.rest) { pl.ground = under(pl.p.x, pl.p.z, pl.p.y, pl.ground); pl.p.y = pl.ground + lie(pl); }
      }
      const shrink = clamp01(W.rest + 1 - wt);
      movePlates(W.build + wt, dt, shrink);
      stones.update(dt, shrink);
      // (The cracks in the air go out with the blow: once they have, their mesh is not kept for the rubble's eight seconds.)
      if (cracking) { cracks.update(dt); if (wt > 0.5) { cracking = false; cracks.dispose(); } }
      if (cue && !cue.done) { hands(W.build + wt); screen(W.build + wt); }
      if (!smoked && d >= W.length && !digs.length) {
        smoked = true;
        for (const f of [0.2, 0.5, 0.8]) h.smoke?.(this.ground(new Vector3(o.x + way.x * W.length * f, level, o.z + way.z * W.length * f), 2), W.dust.r, W.dust.color, W.dust.life);
      }
      if (wt < W.rest + 1) return false;
      done();
      return true;
    };

    this.tasks.push(build);
    this.own.set(build, done);
  }

  /**
   * (DhDfL5aPBKW, DhGU7qWOhUU) A red orb, a ribbon of light winding off it, on his left; a blue one comes to his right,
   * and the two spiral in over his head, lightning leaping between them, the world gone dim and violet. They become one
   * white-violet core that throws bolts into the ground; for a beat everything is black but that point; then a great
   * violet sphere is let go along the way he aimed. It hugs the ground for sixty metres, breaking and striking what it
   * meets, throwing up stones, ploughing a trench and leaving a scar of light in it, and bursts at its end.
   *
   * He is not held: he may walk while he charges it, and it leaves from where he stands then, on the heading he cast it
   * on. The charge is his own (his turn ending takes the orbs, the violet and the black away); the sphere is not.
   */
  private convergence(s: SpellDef, aim: Vector3): void {
    const h = this.h, c = h.controller, C = CONVERGENCE;
    const way = this.heading(aim);
    c.yaw = Math.atan2(way.z, way.x);
    const right = { x: -way.z, z: way.x };
    // (Their cores are their own colour, not white: bloom turned a white-hearted red orb pink.)
    const red = new GlowOrb('convergence-red', ORBS.red, { core: 0xff5a48, rings: 2, shell: 0.55 });
    const blue = new GlowOrb('convergence-blue', ORBS.blue, { core: 0x58a8ff, rings: 2, shell: 0.55 });
    const core = new GlowOrb('convergence-core', s.color, { core: 0xffffff, rings: 3, shell: 0.6, halo: 0.25 });
    h.scene.add(red.group);
    const light = h.lights?.hold(s.color, 5, 14);
    const cue = h.shatter?.();
    if (cue) cue.tint = FIRE_TINT;
    const tidy = this.keep(() => { red.dispose(); blue.dispose(); core.dispose(); if (light) light.done = true; });
    const quiet = this.keep(() => { if (cue) cue.done = true; });
    h.audio.spell('charge');

    /** Where the two turn about and the core hangs: over him, rising as they close. */
    const mid = new Vector3();
    const at = [new Vector3(), new Vector3()];
    const trails: Vector3[][] = [[], []];
    /** A purple bolt from the core into the ground somewhere round him. */
    const earth = (): void => {
      const a = Math.random() * Math.PI * 2, r = 1.6 + Math.random() * 3;
      this.lightning.strike(mid, this.ground(new Vector3(c.pos.x + Math.cos(a) * r, c.pos.y, c.pos.z + Math.sin(a) * r), 1.5), s.color, 0.28);
    };
    let t = 0, arc = C.blue, bolt = C.merge + 0.13, mark = 0, joined = false, merged = false, dark = false, dusk = false;
    const charge: Task = (dt) => {
      t += dt;
      // (The world keeps its own colours while the red orb and the blue one appear, so each reads as its colour; the
      // violet comes as they close: played 2026-12-25, under the grade from the start both washed to pink.)
      if (!dusk && t >= C.dusk) { dusk = true; h.grade?.('violet', 2.6 - C.dusk); }
      // The two orbs: at his sides at chest height, then round each other, closing and climbing, faster as they near.
      const u = clamp01((t - C.blue) / (C.merge - C.blue)), e = smooth(u);
      mid.set(c.pos.x, c.pos.y + ORBS.chest + (ORBS.over - ORBS.chest) * e, c.pos.z);
      if (!merged) {
        const r = ORBS.side * (1 - e) + 0.04, a = ORBS.turns * Math.PI * 2 * u * u;
        const ox = (-right.x * Math.cos(a) + way.x * Math.sin(a)) * r, oz = (-right.z * Math.cos(a) + way.z * Math.sin(a)) * r;
        // (Alone, the red one winds a small ring of its own: the ribbon it trails is a swirl.)
        const wind = t < C.blue ? 0.14 : 0.05;
        at[0].set(mid.x + ox + way.x * Math.cos(t * 16) * wind, mid.y + Math.sin(t * 16) * wind, mid.z + oz + way.z * Math.cos(t * 16) * wind);
        at[1].set(mid.x - ox, mid.y - Math.sin(t * 16) * wind, mid.z - oz);
        red.group.position.copy(at[0]);
        red.group.scale.setScalar(ORBS.size * (t < C.blue ? 0.4 + 0.6 * (t / C.blue) : 1) * (1 + 0.08 * Math.sin(t * 30)));
        red.update(dt);
        if (!joined && t >= C.blue) {
          joined = true;
          h.scene.add(blue.group);
          h.fx.flash(at[1], ORBS.blue, 1.6);
          // (The drone under the spiral, to the beat of black.)
          h.audio.bed('hole', C.black - C.blue);
        }
        if (joined) {
          blue.group.position.copy(at[1]);
          blue.group.scale.setScalar(ORBS.size * Math.min(1, (t - C.blue) / 0.12 + 0.2) * (1 + 0.08 * Math.sin(t * 30 + 2)));
          blue.update(dt);
          // Lightning between them.
          while (arc <= t && arc < C.merge) { arc += 0.08; this.lightning.strike(at[0], at[1], 0xead8ff, 0.1); }
        }
        if ((mark -= dt) <= 0) {
          mark = 0.06;
          [ORBS.red, ORBS.blue].forEach((color, i) => {
            if (i === 1 && !joined) return;
            trails[i].push(at[i].clone());
            if (trails[i].length > 8) trails[i].shift();
            this.k.water.ribbon(trails[i], { width: 0.16, life: 0.36, color });
          });
        }
        if (light) { light.pos.copy(mid); light.intensity = 5 + 9 * e; }
      }
      if (!merged && t >= C.merge) {
        // One: a white-violet core over his head, its bolts in the ground round him.
        merged = true;
        red.dispose(); blue.dispose();
        h.scene.add(core.group);
        h.fx.flash(mid, 0xffffff, 3);
        h.fx.sparks(mid, UP, 30, s.color, 7, 1);
        for (let i = 0; i < 4; i++) earth();
        h.pulse?.(0.5);
        h.audio.spell('zap');
      }
      if (merged) {
        const k = clamp01((t - C.merge) / (C.black - C.merge)), out = clamp01((t - C.black) / (C.fire - C.black));
        // It swells, then in the black it shrinks to a point and its light goes out.
        core.group.position.copy(mid);
        core.group.scale.setScalar((0.36 + 0.2 * k) * (1 + 0.1 * Math.sin(t * 34)) * (1 - smooth(out)) + 0.02);
        core.update(dt);
        if (light) { light.pos.copy(mid); light.intensity = 18 * (1 - smooth(out)); }
        while (bolt <= t && bolt < C.black) { bolt += 0.13; earth(); }
        if (!dark && t >= C.black) { dark = true; h.audio.spell('vortex'); }
      }
      if (cue && !cue.done) {
        const sc = convergenceScreen(t);
        cue.crack = sc.crack; cue.shard = sc.shard; cue.wedge = sc.wedge; cue.lines = sc.lines; cue.flash = sc.flash; cue.black = sc.black;
        cue.a.copy(mid); cue.b.copy(mid);
      }
      if (t < C.fire) return false;
      tidy();
      this.convergenceFly(s, way, cue, quiet);
      return true;
    };
    this.tasks.push(charge);
    // (His turn ending: the orbs go, the world gets its colour back at once, the screen its picture.)
    this.own.set(charge, () => { tidy(); quiet(); h.grade?.('violet', 0); });
  }

  /** The sphere let go: from where he stands now, along `way`, to CONVERGENCE.reach; then its scar's glow and fade. */
  private convergenceFly(s: SpellDef, way: { x: number; z: number }, cue: ShatterCue | undefined, quiet: () => void): void {
    const h = this.h, c = h.controller, k = this.k, C = CONVERGENCE;
    const right = { x: -way.z, z: way.x }, yaw = Math.atan2(way.z, way.x);
    const from = new Vector3(c.pos.x, c.pos.y, c.pos.z);
    const heightAt: HeightAt = (x, z, y) => h.heightAt(x, z, y);
    const sphere = new GlowOrb('convergence-sphere', s.color, { core: 0xe2c2ff, rings: 3, shell: 0.55, halo: 0.2 });
    const scars = new Scars('convergence-scars', s.color, Math.round(C.reach / C.step) + 2, C.glow, C.fade);
    const rocks = new Rocks('convergence-rocks', SPHERE_STONES);
    const stones = new Stones(rocks, heightAt);
    h.scene.add(sphere.group, scars.mesh, rocks.mesh);
    const light = h.lights?.hold(s.color, 22, 30);
    const gone = this.keep(() => { sphere.dispose(); scars.dispose(); rocks.dispose(); if (light) light.done = true; });
    const once = new Set<Enemy>();
    const digs: Array<{ x: number; z: number; r: number; d: number }> = [];
    const trail: Vector3[] = [];
    /** Not behind where he stood when it was let go. */
    const ahead = (e: Enemy) => (e.pos.x - from.x) * way.x + (e.pos.z - from.z) * way.z >= -(e.def.bodyRadius ?? 0.4) * (e.def.scale ?? 1);
    const pos = new Vector3(from.x + way.x * SPHERE.ahead, 0, from.z + way.z * SPHERE.ahead);
    let ground = heightAt(pos.x, pos.z, from.y + 1.5);
    pos.y = ground + SPHERE.lift;
    sphere.group.position.copy(pos);
    sphere.group.scale.setScalar(SPHERE.size);
    let d: number = SPHERE.ahead, next: number = C.step, ft = 0, stone = 0, mark = 0, seatAt = 0, ended = -1, n = 0;
    h.fx.flash(pos, 0xffffff, 6);
    h.lights?.flash(_v.set(pos.x, pos.y + 1, pos.z), FIRE_TINT, 70, 40, 0.4);
    h.pulse?.(0.7);
    h.shake(0.8);
    h.audio.spell('whoomph');
    h.audio.spell('rumble');

    const step = (dist: number): void => {
      const q = new Vector3(from.x + way.x * dist, 0, from.z + way.z * dist);
      // (Its own level, step to step: what stands in its way is broken through, not climbed.)
      const g = heightAt(q.x, q.z, ground + 1.5);
      q.y = g > ground + SPHERE.climb * C.step ? ground : g;
      // (Cut back at its start: nothing breaks behind him.)
      const reach = Math.min(C.radius, dist);
      h.smash(q.x, q.y + 1.6, q.z, reach, 'skill');
      h.smash(q.x, q.y + 4.6, q.z, reach * 0.8, 'skill');
      for (const e of this.hitAt(q, C.radius, s.mult, 8, once, ahead)) {
        h.fx.flash(_v.set(e.pos.x, e.pos.y + 1, e.pos.z), s.color, 2);
        // Thrown aside out of its way (never a boss).
        const flank = (e.pos.x - from.x) * right.x + (e.pos.z - from.z) * right.z >= 0 ? 1 : -1;
        fling(e, way.x * 5 + right.x * flank * (5 + Math.random() * 3), 8 + Math.random() * 3, way.z * 5 + right.z * flank * (5 + Math.random() * 3));
      }
      h.tear?.(q.x, q.z, reach, 5);
      // A stone thrown up out of the furrow, a bolt into the ground beside it.
      const side = n++ % 2 ? 1 : -1, off = 1.5 + Math.random() * 2.5;
      stones.toss(stone++ % SPHERE_STONES, new Vector3(q.x + right.x * side * off, q.y + 0.3, q.z + right.z * side * off),
        new Vector3(way.x * (2 + Math.random() * 4) + right.x * side * (2 + Math.random() * 5), 7 + Math.random() * 5, way.z * (2 + Math.random() * 4) + right.z * side * (2 + Math.random() * 5)), 0.4 + Math.random() * 0.6, true);
      this.lightning.strike(pos, this.ground(new Vector3(q.x - right.x * side * (2 + Math.random() * 3), q.y, q.z - right.z * side * (2 + Math.random() * 3)), 2), s.color, 0.26);
      h.fx.dust(q, 1.8);
      if (n % 6 === 0) h.audio.spell('zap');
      // The trench, a step behind it (the breaking goes first: a crater is refused beside what still stands), cut back
      // at its start so that even a crater's raised rim stops short of his feet. And the scar that glows in it.
      digs.push({ x: q.x, z: q.z, r: Math.min(C.dig, (dist - 0.3) / 1.5), d: dist });
      // (Twice the step long: laid a step apart, their faded ends add up to one even line.)
      scars.add(q, yaw, C.step * 2, 2.2);
    };

    this.tasks.push((dt) => {
      ft += dt;
      if (ended < 0) {
        const was = d;
        d = Math.min(C.reach, d + C.speed * dt);
        while (next <= d + 1e-9 && next <= C.reach + 1e-9) { step(next); next += C.step; }
        pos.x = from.x + way.x * d;
        pos.z = from.z + way.z * d;
        // It hugs the ground: up a slope and down one, at the same height over it.
        const g = heightAt(pos.x, pos.z, ground + 1.5), run = d - was;
        ground = Math.max(ground - SPHERE.fall * run, Math.min(ground + SPHERE.climb * run, g));
        pos.y = ground + SPHERE.lift;
        sphere.group.position.copy(pos);
        sphere.group.scale.setScalar(SPHERE.size * (1 + 0.05 * Math.sin(ft * 26)));
        sphere.update(dt);
        if (light) light.pos.copy(pos);
        h.fx.sparks(pos, UP, 3, s.color, 6, 1);
        // Its wake: a band of violet light low over the furrow behind it.
        if ((mark -= dt) <= 0) {
          mark = 0.05;
          trail.push(new Vector3(pos.x, ground + 0.5, pos.z));
          if (trail.length > 7) trail.shift();
          k.water.ribbon(trail, { width: 2.6, life: 0.45, color: s.color });
        }
        if (d >= C.reach) {
          // Its end: it bursts.
          ended = ft;
          const end = new Vector3(pos.x, ground, pos.z);
          sphere.dispose();
          if (light) light.done = true;
          k.boom(end, s.color, 3.6, 0.9);
          for (const e of k.blast(end, 7, s.mult, 10, 0.12, once)) {
            const dx = e.pos.x - end.x, dz = e.pos.z - end.z, l = Math.hypot(dx, dz) || 1;
            fling(e, (dx / l) * 7, 9, (dz / l) * 7);
          }
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + Math.random();
            stones.toss(stone++ % SPHERE_STONES, new Vector3(end.x, end.y + 0.4, end.z), new Vector3(Math.cos(a) * (4 + Math.random() * 4), 8 + Math.random() * 5, Math.sin(a) * (4 + Math.random() * 4)), 0.5 + Math.random() * 0.6, true);
          }
          h.smoke?.(end, 4, 0x4a2a7a, 5);
          h.pulse?.(0.6);
          h.audio.spell('whoomph');
        }
      }
      // One crater a tick at most, and never where it has only just come.
      if (digs.length && (ended >= 0 || d >= digs[0].d + C.step)) {
        const g = digs.shift()!;
        h.dig(g.x, g.z, g.r, C.depth, 'burnt');
      }
      if ((seatAt -= dt) <= 0) { seatAt = 0.3; stones.seat(); }
      // The scars glow on after it, then fade; its stones go with them.
      scars.update(dt, heightAt);
      stones.update(dt, ended < 0 ? 1 : clamp01(ended + C.glow + C.fade - ft));
      if (cue && !cue.done) {
        const sc = convergenceScreen(C.fire + ft);
        cue.crack = sc.crack; cue.shard = sc.shard; cue.wedge = sc.wedge; cue.lines = sc.lines; cue.flash = sc.flash; cue.black = sc.black;
        cue.a.copy(pos); cue.b.copy(pos);
        if (sc.done) cue.done = true;
      }
      if (ended < 0 || scars.live > 0) return false;
      gone();
      quiet();
      return true;
    });
  }
}
