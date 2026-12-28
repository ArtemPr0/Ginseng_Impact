/**
 * The red letters of a typo's bite (reel Dg-6zsGzvl-, "typos infect ... To ASCII"), as a spill: the playtest of
 * 2026-12-28, "the blood looks like red rectangles instead of looking like splashy text bursting out of the body and
 * creating a puddle ... the letters should float out like blood is bursting out". (They were flat tiles for three days:
 * 160 of them lying in a heap were one red block.)
 *
 * Two things, both read by the text pass through the plain mask (PlainMask MARKS, AsciiPass BLOOD_INK):
 *  - the spray: round beads thrown out of the wound in spurts, a strong pulse and a weak one, each spurt one stream that
 *    arcs under real gravity and comes down as marks on the ground, with a little splash. In the text each bead is a
 *    red letter in the air, nothing behind it (the 'spray' mark).
 *  - the pool: one puddle under the wound that starts as nothing and seeps outward with every pulse: a round middle
 *    with lobes of its own round its rim, all growing together so it stays one piece with an uneven edge, and a run
 *    creeping off one way. In the text it is red glyphs on dark red cells (the 'blood' mark), its rim loose letters.
 *
 * Two InstancedMeshes of one low round shape, unlit and dark (SPILL_RED): the text pass draws their letters, and a
 * cell they only touch must not take their colour. Hard caps by Quality (SPILL_CAP): past them the oldest beads and
 * marks are thrown again; the pool keeps every lobe. Nothing is built per frame, and nothing is touched once every
 * bead is down and every pool has spread.
 */
import { Color, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3, type Object3D } from 'three';

/** Most of each alive at once, by Quality level: beads in the air, their marks on the ground, the pool's lobes. */
export const SPILL_CAP = { high: { drops: 200, splats: 160, lobes: 52 }, low: { drops: 90, splats: 80, lobes: 40 } } as const;
/**
 * The user's red, and how much of it the scene's own picture of the spill has (`SPILL_SCENE`). The letters are the
 * text pass's (BLOOD_INK); a cell a bead only touches is drawn from the scene, and at the full red those cells were
 * a fringe of yellow and green letters round every bead (its red mixed with the grass).
 */
export const SPILL_RED = 0xe2262b;
export const SPILL_SCENE = 0.16;
/** Gravity on a bead (m/s²): the real one. */
export const SPILL_G = 9.8;
/** A bead's width (m), smallest and largest: about a letter's cell from a few metres off. */
export const DROP_SIZE = [0.06, 0.1] as const;
/** How much longer than wide a bead is drawn, per m/s of its pace: a streak along its flight. */
export const DROP_STRETCH = 0.3;
/**
 * A spurt. `speed`: the pace (m/s) the first bead of the weakest and of the strongest leaves at; `thin`: the last
 * bead's share of the first's pace (so the stream strings out); `spread`: how far (rad) a bead strays from the stream;
 * `over`: seconds the stream takes to leave the wound; `wander`: how far (rad) its heading may turn from one spurt to
 * the next; `weak`: every second pulse's share of a strong one; `tire`: what each spurt loses on the one before.
 */
export const SPURT = { speed: [1.9, 3.6], thin: 0.55, spread: 0.14, over: 0.16, wander: 1.2, weak: 0.7, tire: 0.03, least: 0.5 } as const;
/** How steeply (rad) a spurt leaves a wound near the ground, and one at a standing neck (over HIGH m up): out more than up. */
const LOW_AIM = [0.5, 1.0] as const;
const HIGH_AIM = [-0.1, 0.45] as const;
const HIGH = 0.8;
/** Beads that only drip from the wound with each spurt. */
const DRIPS = 2;
/**
 * The pool, one puddle to a wound. `reach`: its radius (m) once fed its fill; `start`, `step`: the radius it heads
 * for after the first spurt and how much more with each; `seep`: seconds it takes to cover most of the way there;
 * `core`: its round middle's radius, as a share of the pool's; `rim`: the lobes round the middle by Quality, each
 * `off` of the pool's radius out and `size` of it across (so every one overlaps the middle: one piece); `run`: the
 * stains of its run, `runStep` m apart past the rim, one more every `runEvery` spurts; `perSource`: lobes to a pool.
 */
export const POOL = {
  reach: 0.72, start: 0.18, step: 0.055, seep: 1.3, core: 0.74, rim: { high: 9, low: 6 }, off: [0.5, 0.8], size: [0.3, 0.52],
  run: 3, runStep: 0.17, runSize: [0.13, 0.07], runEvery: 3, perSource: 13,
} as const;
/** A bead's mark where it lands: its radius in bead widths, smallest and largest, and the seconds it takes to spread. */
export const SPLAT = { size: [0.45, 0.95], grow: 0.12 } as const;
/** A landing's splash: how often one comes, and how its one or two small beads hop (m/s out, m/s up). */
const SPLASH = { chance: 0.35, out: [0.4, 1.1], up: [1.0, 1.9], size: 0.6 } as const;
/** How high over the ground a mark lies (m); the pool a little over the marks. */
export const SPILL_LIFT = 0.03;
/**
 * From far off (LetterSpill.sight): a bead is drawn at least `cells` of a letter's cell wide, so it is still a
 * letter in the text; never more than `most` times its own size.
 */
export const SIGHT = { cells: 1.4, most: 3 } as const;
/** A mark's radius from far off, in bead widths at that distance (SIGHT): a cell is 1.6 times as tall as wide, and the mark lies flat. */
const MARK_SIGHT = 0.8;
/** A stain is done spreading this many of its `tau`s after it began (within a quarter of a percent). */
const SPREAD_DONE = 6;
/** A bead that lands within this share of a pool's radius, or a mark the pool grows that far over, is the pool's. */
const POOL_OVER = 0.85;
/** A pool is where it was heading within this (m). */
const POOL_DONE = 0.002;
/** How thick a stain is (m): a film. */
const FILM = 0.012;

/** What moves a bead (dropStep). `wait`: seconds until it leaves the wound. */
export interface Drop {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  wait: number;
}

/**
 * One step of a bead: it waits its turn in the wound, then flies under gravity. True the step it meets the ground
 * (at height `ground`), where it is left.
 */
export function dropStep(d: Drop, dt: number, ground: number): boolean {
  if (d.wait > 0) {
    d.wait -= dt;
    if (d.wait > 0) return false;
    dt = -d.wait;
    d.wait = 0;
  }
  d.x += d.vx * dt;
  d.y += d.vy * dt - 0.5 * SPILL_G * dt * dt;
  d.z += d.vz * dt;
  d.vy -= SPILL_G * dt;
  if (d.y > ground || d.vy > 0) return false;
  d.y = ground;
  return true;
}

/** Seconds a bead is in the air from where it is until it meets the height `ground` (its wait not counted). */
export function dropFlight(d: Drop, ground: number): number {
  return (d.vy + Math.sqrt(d.vy * d.vy + 2 * SPILL_G * Math.max(0, d.y - ground))) / SPILL_G;
}

/** A stain's radius `age` seconds after it began: fast, then slower, to its `size`. */
export function seep(age: number, size: number, tau: number): number {
  return age <= 0 ? 0 : size * (1 - Math.exp(-age / tau));
}

/** A drying spill's size, `t` seconds into a fade of `seconds`: whole, then shrinking smoothly to nothing. */
export function spillFade(t: number, seconds: number): number {
  const k = Math.min(1, Math.max(0, 1 - t / seconds));
  return k * k * (3 - 2 * k);
}

interface DropSlot extends Drop {
  live: boolean;
  fading: boolean;
  /** The height it lands at. */
  ground: number;
  size: number;
  /** A splash's bead: it leaves no mark and no splash of its own. */
  child: boolean;
}

interface Stain {
  live: boolean;
  fading: boolean;
  x: number; y: number; z: number;
  /** Its radius once spread, the seconds since it began, how fast it spreads. */
  size: number; age: number; tau: number;
  /** How much narrower one way than the other, and which way it is turned. */
  squash: number; yaw: number;
}

/** A piece of a pool. Its middle and its rim are sized by the pool's radius; a stain of its run spreads by its own age. */
interface Lobe {
  live: boolean;
  fading: boolean;
  /** The wound it belongs to. */
  src: number;
  /** Which way from the wound, how far out (of the pool's radius; a run's stain: m past the rim), how big (of the radius; a run's: m). */
  a: number; off: number; size: number;
  /** A stain of the run: seconds since it began. -1: the middle or a rim lobe. */
  age: number;
  /** The ground under it where it ends up. */
  y: number;
  squash: number; yaw: number;
}

/**
 * A wound that is spilling. `r`: its pool's radius now, `to`: the radius it is heading for; `dir`: where its spurts
 * head; `run`: where its run creeps, `ran` stains of it so far. `fading`: its pool is drying (a new spill there is a
 * new wound).
 */
interface Source { used: boolean; fading: boolean; /** Its pool's radius changed this step. */ moved: boolean; x: number; z: number; ground: number; bursts: number; dir: number; run: number; ran: number; r: number; to: number; lobes: number }

const MAX_DROPS = SPILL_CAP.high.drops, MAX_SPLATS = SPILL_CAP.high.splats, MAX_LOBES = SPILL_CAP.high.lobes;
const SOURCES = 4;
/** Bites this near each other (m) are one wound. */
const SAME_WOUND = 0.9;

const _m = new Matrix4();
const _p = new Vector3();
const _q = new Quaternion();
const _s = new Vector3();
const _v = new Vector3();
const AHEAD = new Vector3(0, 0, 1);
const UP = new Vector3(0, 1, 0);
const GONE = new Matrix4().makeScale(0, 0, 0);

export class LetterSpill {
  /** Both meshes: add it to the place the spill is in. */
  readonly root = new Group();
  /** The beads in the air and their marks on the ground (the mask's 'spray'). */
  readonly spray: InstancedMesh;
  /** The pool's lobes (the mask's 'blood'). */
  readonly pool: InstancedMesh;
  private readonly beads: DropSlot[] = [];
  private readonly marks: Stain[] = [];
  private readonly pond: Lobe[] = [];
  private readonly sources: Source[] = [];
  private cap: (typeof SPILL_CAP)[keyof typeof SPILL_CAP];
  private level: keyof typeof SPILL_CAP;
  private nextBead = 0;
  private nextMark = 0;
  private nBeads = 0;
  private nMarks = 0;
  private nLobes = 0;
  /** Things moving, spreading or fading: 0 means update has nothing to do. */
  private busy = 0;
  private fadeT = 0;
  private fadeLen = 0;
  /** Where the frame is seen from, and a letter cell's size (m) a metre away (sight). */
  private readonly eye = new Vector3();
  private perMetre = 0;

  constructor(level: keyof typeof SPILL_CAP = 'high') {
    this.level = level;
    this.cap = SPILL_CAP[level];
    const geo = new IcosahedronGeometry(0.5, 1);
    this.spray = new InstancedMesh(geo, new MeshBasicMaterial({ color: new Color(SPILL_RED).multiplyScalar(SPILL_SCENE) }), MAX_DROPS + MAX_SPLATS);
    this.spray.name = 'letter-spray';
    this.pool = new InstancedMesh(geo, new MeshBasicMaterial({ color: new Color(SPILL_RED).multiplyScalar(SPILL_SCENE) }), MAX_LOBES);
    this.pool.name = 'letter-pool';
    for (const mesh of [this.spray, this.pool]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      for (let i = 0; i < mesh.instanceMatrix.count; i++) mesh.setMatrixAt(i, GONE);
      mesh.count = 0;
      mesh.visible = false;
      // (They move: the bounds three would work out once, from the first burst, would cull the later ones.)
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
    this.root.name = 'letter-spill';
    for (let i = 0; i < MAX_DROPS; i++) this.beads.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wait: 0, live: false, fading: false, ground: 0, size: 0, child: false });
    for (let i = 0; i < MAX_SPLATS; i++) this.marks.push({ live: false, fading: false, x: 0, y: 0, z: 0, size: 0, age: 0, tau: 1, squash: 1, yaw: 0 });
    for (let i = 0; i < MAX_LOBES; i++) this.pond.push({ live: false, fading: false, src: 0, a: 0, off: 0, size: 0, age: -1, y: 0, squash: 1, yaw: 0 });
    for (let i = 0; i < SOURCES; i++) this.sources.push({ used: false, fading: false, moved: false, x: 0, z: 0, ground: 0, bursts: 0, dir: 0, run: 0, ran: 0, r: 0, to: 0, lobes: 0 });
  }

  /**
   * Into the text world's mask (Renderer.plainMask): the beads and their marks first ('spray'), then the pool
   * ('blood'). The mask keeps whatever is drawn last within a hand of the surface seen, so the pool is the pool
   * wherever it lies, and a bead in the air before it is still a bead.
   */
  register(mask: { add(root: Object3D, opts: { amount: () => number; mark: 'spray' | 'blood'; reach: number }): unknown }): void {
    // (Its reach: the meshes sit at the place's origin, the spill anywhere in it. Never culled by where that is.)
    mask.add(this.spray, { amount: () => (this.nBeads + this.nMarks > 0 ? 1 : 0), mark: 'spray', reach: 1e5 });
    mask.add(this.pool, { amount: () => (this.nLobes > 0 ? 1 : 0), mark: 'blood', reach: 1e5 });
  }

  /** Beads in the air (or about to leave the wound). */
  get flying(): number {
    return this.nBeads;
  }

  /** Marks the beads have left on the ground. */
  get splats(): number {
    return this.nMarks;
  }

  /** The pool's lobes. */
  get lobes(): number {
    return this.nLobes;
  }

  /** Everything alive: beads, marks and lobes. */
  get live(): number {
    return this.nBeads + this.nMarks + this.nLobes;
  }

  /** True once nothing is moving, spreading or fading: update has nothing to do. */
  get settled(): boolean {
    return this.busy === 0;
  }

  /** The caps for a Quality level; what is over a lower cap goes at once. */
  setQuality(level: keyof typeof SPILL_CAP): void {
    if (level === this.level) return;
    this.level = level;
    const cap = this.cap = SPILL_CAP[level];
    for (let i = cap.drops; i < MAX_DROPS; i++) if (this.beads[i].live) { this.beads[i].live = false; this.nBeads--; this.spray.setMatrixAt(i, GONE); }
    for (let i = cap.splats; i < MAX_SPLATS; i++) if (this.marks[i].live) { this.marks[i].live = false; this.nMarks--; this.spray.setMatrixAt(MAX_DROPS + i, GONE); }
    for (let i = cap.lobes; i < MAX_LOBES; i++) if (this.pond[i].live) this.dropLobe(i);
    if (this.nextBead >= cap.drops) this.nextBead = 0;
    if (this.nextMark >= cap.splats) this.nextMark = 0;
    this.spray.instanceMatrix.needsUpdate = true;
    this.pool.instanceMatrix.needsUpdate = true;
    if (this.live === 0) this.empty();
  }

  /**
   * Where the frame is seen from and how big a letter's cell is a metre away (m): a bead far off is drawn that much
   * bigger (SIGHT). `eye` null: beads as made.
   */
  sight(eye: Vector3 | null, perMetre = 0): void {
    this.perMetre = eye ? Math.max(0, perMetre) : 0;
    if (eye) this.eye.copy(eye);
  }

  /**
   * One pulse from the wound at `at`: a spurt of about `n` beads in one stream, a couple of drips, and the pool under
   * it fed (on the ground `groundAt(x, z)` gives, asked once per bead and per lobe). Bites near each other are one
   * wound: each of its pulses heads a little differently, every second one is weaker, and all of them tire.
   */
  burst(at: Vector3, n: number, groundAt: (x: number, z: number) => number, rnd: () => number = Math.random): void {
    if (n <= 0) return;
    const s = this.source(at, groundAt, rnd);
    s.bursts++;
    const y0 = Math.max(at.y, s.ground + 0.08);
    const pulse = (s.bursts % 2 === 1 ? 1 : SPURT.weak) * Math.max(SPURT.least, 1 - SPURT.tire * (s.bursts - 1));
    const v0 = SPURT.speed[0] + (SPURT.speed[1] - SPURT.speed[0]) * pulse * (0.75 + 0.25 * rnd());
    s.dir += (rnd() - 0.5) * SPURT.wander;
    const aim = y0 - s.ground > HIGH ? HIGH_AIM : LOW_AIM;
    const el = aim[0] + (aim[1] - aim[0]) * rnd();
    const count = Math.max(1, Math.round(n * (this.level === 'low' ? 0.6 : 1)));
    for (let i = 0; i < count; i++) {
      const k = count > 1 ? i / (count - 1) : 0;
      const speed = v0 * (1 - (1 - SPURT.thin) * k);
      const a = s.dir + (rnd() - 0.5) * 2 * SPURT.spread, e = el + (rnd() - 0.5) * 2 * SPURT.spread;
      const d = this.bead(at.x, y0, at.z, Math.cos(a) * Math.cos(e) * speed, Math.sin(e) * speed, Math.sin(a) * Math.cos(e) * speed, DROP_SIZE[0] + rnd() * (DROP_SIZE[1] - DROP_SIZE[0]), false);
      d.wait = k * SPURT.over;
      d.ground = this.landing(d, s.ground, groundAt);
    }
    for (let i = 0; i < DRIPS; i++) {
      const a = rnd() * Math.PI * 2, out = 0.1 + 0.25 * rnd();
      const d = this.bead(at.x, y0, at.z, Math.cos(a) * out, 0.3 * rnd(), Math.sin(a) * out, DROP_SIZE[0] + rnd() * (DROP_SIZE[1] - DROP_SIZE[0]) * 0.5, false);
      d.wait = rnd() * 0.3;
      d.ground = this.landing(d, s.ground, groundAt);
    }
    this.feed(s, groundAt, rnd);
    this.busy = Math.max(1, this.busy);
    this.spray.count = MAX_DROPS + MAX_SPLATS;
    this.pool.count = MAX_LOBES;
    this.spray.visible = this.pool.visible = true;
    this.spray.instanceMatrix.needsUpdate = true;
    this.pool.instanceMatrix.needsUpdate = true;
  }

  /** All there is now dries out over `seconds` (beads, marks and pool shrink to nothing); what is thrown afterwards does not. */
  fade(seconds: number): void {
    if (this.live === 0) return;
    for (let i = 0; i < MAX_DROPS; i++) if (this.beads[i].live) this.beads[i].fading = true;
    for (let i = 0; i < MAX_SPLATS; i++) if (this.marks[i].live) this.marks[i].fading = true;
    for (let i = 0; i < MAX_LOBES; i++) if (this.pond[i].live) this.pond[i].fading = true;
    for (const s of this.sources) if (s.used) s.fading = true;
    this.fadeLen = Math.max(1e-3, seconds);
    this.fadeT = 0;
    this.busy = Math.max(1, this.busy);
  }

  update(dt: number, rnd: () => number = Math.random): void {
    if (this.busy === 0) return;
    let busy = 0, spray = false, pool = false;
    let f = 1, dried = false;
    if (this.fadeLen > 0) {
      this.fadeT += dt;
      f = spillFade(this.fadeT, this.fadeLen);
      dried = this.fadeT >= this.fadeLen;
      if (dried) this.fadeLen = 0;
    }
    const beads = this.beads, cap = this.cap;
    for (let i = 0; i < cap.drops; i++) {
      const d = beads[i];
      if (!d.live) continue;
      spray = true;
      if (d.fading && dried) { d.live = false; this.nBeads--; this.spray.setMatrixAt(i, GONE); continue; }
      if (dropStep(d, dt, d.ground)) {
        // (Its slot is free before it lands: its own splash may be thrown from it.)
        d.live = false;
        this.nBeads--;
        this.land(d.x, d.z, d.ground, d.size, d.child, d.fading, rnd);
        if (!d.live) { this.spray.setMatrixAt(i, GONE); continue; }
      }
      this.placeBead(i, d, d.fading ? f : 1);
      busy++;
    }
    const marks = this.marks;
    for (let i = 0; i < cap.splats; i++) {
      const s = marks[i];
      if (!s.live) continue;
      if (s.fading && dried) { s.live = false; this.nMarks--; this.spray.setMatrixAt(MAX_DROPS + i, GONE); spray = true; continue; }
      if (!s.fading && s.age >= s.tau * SPREAD_DONE) continue;
      s.age += dt;
      this.placeStain(this.spray, MAX_DROPS + i, s, s.fading ? f : 1, SPILL_LIFT + (i % 16) * 0.0006);
      spray = true;
      busy++;
    }
    // The pools: each seeps toward the radius its spurts have fed it, and its pieces with it.
    const pond = this.pond, sources = this.sources;
    for (let k = 0; k < sources.length; k++) {
      const src = sources[k];
      src.moved = false;
      if (!src.used || Math.abs(src.to - src.r) <= POOL_DONE) continue;
      src.r += (src.to - src.r) * (1 - Math.exp(-dt / POOL.seep));
      src.moved = true;
      // (A mark the pool has grown over is the pool's: under it, it would show through in the text as loose letters.)
      if (src.fading) continue;
      const over = POOL_OVER * src.r;
      for (let i = 0; i < cap.splats; i++) {
        const s = marks[i];
        if (!s.live || Math.hypot(s.x - src.x, s.z - src.z) >= over) continue;
        s.live = false;
        this.nMarks--;
        this.spray.setMatrixAt(MAX_DROPS + i, GONE);
        spray = true;
      }
    }
    for (let i = 0; i < cap.lobes; i++) {
      const l = pond[i];
      if (!l.live) continue;
      if (l.fading && dried) { this.dropLobe(i); pool = true; continue; }
      const src = sources[l.src];
      const spreading = l.age >= 0 && l.age < POOL.seep * SPREAD_DONE;
      if (!l.fading && !src.moved && !spreading) continue;
      if (l.age >= 0) l.age += dt;
      this.placeLobe(i, l, src, l.fading ? f : 1);
      pool = true;
      busy++;
    }
    this.busy = busy;
    if (spray) this.spray.instanceMatrix.needsUpdate = true;
    if (pool) this.pool.instanceMatrix.needsUpdate = true;
    if (this.live === 0) this.empty();
  }

  dispose(): void {
    this.root.removeFromParent();
    this.spray.geometry.dispose();
    (this.spray.material as MeshBasicMaterial).dispose();
    (this.pool.material as MeshBasicMaterial).dispose();
    this.spray.dispose();
    this.pool.dispose();
  }

  /** The wound a bite at `at` belongs to: one already spilling near it (its pool not drying), else a new one. */
  private source(at: Vector3, groundAt: (x: number, z: number) => number, rnd: () => number): Source {
    let free: Source | null = null, old: Source | null = null;
    for (const s of this.sources) {
      if (!s.used) { free ??= s; continue; }
      if (s.fading) continue;
      if (Math.hypot(s.x - at.x, s.z - at.z) < SAME_WOUND) return s;
      if (!old || s.bursts > old.bursts) old = s;
    }
    // (All four spilling or drying: the one that has spilled most starts again here; a drying one if there is no other.)
    const s = free ?? old ?? this.sources[0];
    if (s.used) for (let i = 0; i < MAX_LOBES; i++) if (this.pond[i].live && this.sources[this.pond[i].src] === s) { this.pond[i].live = false; this.nLobes--; this.pool.setMatrixAt(i, GONE); }
    s.used = true; s.fading = false; s.moved = false;
    s.x = at.x; s.z = at.z;
    s.ground = groundAt(at.x, at.z);
    s.bursts = 0; s.lobes = 0; s.ran = 0; s.r = 0; s.to = 0;
    s.dir = rnd() * Math.PI * 2;
    s.run = rnd() * Math.PI * 2;
    return s;
  }

  /**
   * The height of the ground where a bead just thrown comes down: found from where it would land at the wound's own
   * height, then once more from where it lands at the height found there (on a slope the first is somewhere else's).
   */
  private landing(d: Drop, from: number, groundAt: (x: number, z: number) => number): number {
    let g = from;
    for (let k = 0; k < 2; k++) { const t = dropFlight(d, g); g = groundAt(d.x + d.vx * t, d.z + d.vz * t); }
    return g;
  }

  /** A bead thrown: the next slot (the oldest, once all are in the air). */
  private bead(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, child: boolean): DropSlot {
    const i = this.nextBead;
    this.nextBead = (i + 1) % this.cap.drops;
    const d = this.beads[i];
    if (!d.live) { d.live = true; this.nBeads++; }
    d.x = x; d.y = y; d.z = z; d.vx = vx; d.vy = vy; d.vz = vz;
    d.wait = 0; d.size = size; d.child = child; d.fading = false; d.ground = y;
    return d;
  }

  /** A bead has come down at (x, ground, z): its mark, unless it fell in the pool, and now and then a little splash. */
  private land(x: number, z: number, ground: number, size: number, child: boolean, fading: boolean, rnd: () => number): void {
    if (child || fading) return;
    if (!this.inPool(x, z)) {
      const i = this.nextMark;
      this.nextMark = (i + 1) % this.cap.splats;
      const s = this.marks[i];
      if (!s.live) { s.live = true; this.nMarks++; }
      s.fading = false;
      s.x = x; s.y = ground; s.z = z;
      s.size = size * (SPLAT.size[0] + rnd() * (SPLAT.size[1] - SPLAT.size[0]));
      // (From far off: wide enough to be a letter still, lying flat under a cell taller than it is wide. SIGHT.)
      if (this.perMetre > 0) s.size = Math.max(s.size, Math.min(DROP_SIZE[1] * SPLAT.size[1] * SIGHT.most, Math.hypot(x - this.eye.x, ground - this.eye.y, z - this.eye.z) * this.perMetre * SIGHT.cells * MARK_SIGHT));
      s.age = 0; s.tau = SPLAT.grow;
      s.squash = 0.7 + 0.3 * rnd(); s.yaw = rnd() * Math.PI;
    }
    if (this.level === 'low' || rnd() >= SPLASH.chance) return;
    for (let k = rnd() < 0.4 ? 2 : 1; k > 0; k--) {
      const a = rnd() * Math.PI * 2, out = SPLASH.out[0] + rnd() * (SPLASH.out[1] - SPLASH.out[0]);
      const d = this.bead(x, ground + 0.02, z, Math.cos(a) * out, SPLASH.up[0] + rnd() * (SPLASH.up[1] - SPLASH.up[0]), Math.sin(a) * out, size * SPLASH.size, true);
      d.ground = ground;
    }
  }

  /** Whether (x, z) is in a pool as far as it has got (a bead that falls there is the pool's). */
  private inPool(x: number, z: number): boolean {
    for (const s of this.sources) if (s.used && !s.fading && Math.hypot(s.x - x, s.z - z) < POOL_OVER * s.r) return true;
    return false;
  }

  /**
   * The pool under a wound, fed by a pulse: it heads for a wider radius. Its first: the puddle's pieces, its middle
   * and the lobes round it, all of no size yet. Every POOL.runEvery-th: one more stain of its run.
   */
  private feed(s: Source, groundAt: (x: number, z: number) => number, rnd: () => number): void {
    s.to = Math.min(POOL.reach, POOL.start + POOL.step * (s.bursts - 1));
    if (s.bursts === 1) {
      this.lobe(s, 0, 0, POOL.core, -1, 0.9 + 0.1 * rnd(), rnd() * Math.PI, groundAt);
      const n = POOL.rim[this.level];
      const turn = rnd() * Math.PI * 2;
      for (let k = 0; k < n; k++) {
        // (Round the rim at uneven steps, some big and near, some small and far out.)
        const a = turn + ((k + (rnd() - 0.5) * 0.8) / n) * Math.PI * 2, big = rnd();
        this.lobe(s, a, POOL.off[0] + (POOL.off[1] - POOL.off[0]) * (1 - big * 0.6) * (0.6 + 0.4 * rnd()), POOL.size[0] + (POOL.size[1] - POOL.size[0]) * big, -1, 0.7 + 0.3 * rnd(), rnd() * Math.PI, groundAt);
      }
    }
    if (s.bursts % POOL.runEvery !== 0 || s.ran >= POOL.run) return;
    const k = s.ran++ / Math.max(1, POOL.run - 1);
    this.lobe(s, s.run + (rnd() - 0.5) * 0.25, s.ran * POOL.runStep, POOL.runSize[0] + (POOL.runSize[1] - POOL.runSize[0]) * k, 0, 0.75 + 0.25 * rnd(), rnd() * Math.PI, groundAt);
  }

  /** One more piece of `s`'s pool; nothing when it has all it may or the pool is full. */
  private lobe(s: Source, a: number, off: number, size: number, age: number, squash: number, yaw: number, groundAt: (x: number, z: number) => number): void {
    if (s.lobes >= POOL.perSource || this.nLobes >= this.cap.lobes) return;
    let i = 0;
    while (i < this.cap.lobes && this.pond[i].live) i++;
    if (i >= this.cap.lobes) return;
    const l = this.pond[i];
    l.live = true; l.fading = false;
    l.src = this.sources.indexOf(s);
    l.a = a; l.off = off; l.size = size; l.age = age; l.squash = squash; l.yaw = yaw;
    // (The ground where it ends up, the pool fed its fill: asked once.)
    const far = age < 0 ? off * POOL.reach : POOL.reach * 0.9 + off;
    l.y = groundAt(s.x + Math.cos(a) * far, s.z + Math.sin(a) * far);
    s.lobes++;
    this.nLobes++;
  }

  private dropLobe(i: number): void {
    const l = this.pond[i];
    l.live = false;
    this.nLobes--;
    this.pool.setMatrixAt(i, GONE);
    const s = this.sources[l.src];
    if (s && --s.lobes <= 0) { s.lobes = 0; s.used = false; s.fading = false; }
  }

  /** Nothing left alive: nothing drawn, and the next burst starts clean. */
  private empty(): void {
    this.busy = this.nextBead = this.nextMark = 0;
    this.fadeLen = 0;
    for (const s of this.sources) { s.used = false; s.fading = false; s.lobes = 0; }
    this.spray.count = this.pool.count = 0;
    this.spray.visible = this.pool.visible = false;
  }

  private placeBead(i: number, d: DropSlot, k: number): void {
    if (d.wait > 0) { this.spray.setMatrixAt(i, GONE); return; }
    const speed = Math.hypot(d.vx, d.vy, d.vz);
    let w = d.size;
    if (this.perMetre > 0) w = Math.min(d.size * SIGHT.most, Math.max(w, Math.hypot(d.x - this.eye.x, d.y - this.eye.y, d.z - this.eye.z) * this.perMetre * SIGHT.cells));
    w *= k;
    if (speed > 1e-4) _q.setFromUnitVectors(AHEAD, _v.set(d.vx / speed, d.vy / speed, d.vz / speed));
    else _q.identity();
    this.spray.setMatrixAt(i, _m.compose(_p.set(d.x, d.y, d.z), _q, _s.set(w, w, w * (1 + DROP_STRETCH * speed))));
  }

  private placeStain(mesh: InstancedMesh, i: number, s: Stain, k: number, lift: number): void {
    const r = seep(s.age, s.size, s.tau) * k;
    if (r <= 0) { mesh.setMatrixAt(i, GONE); return; }
    _q.setFromAxisAngle(UP, s.yaw);
    mesh.setMatrixAt(i, _m.compose(_p.set(s.x, s.y + lift, s.z), _q, _s.set(2 * r * s.squash, FILM, 2 * r)));
  }

  /** A piece of a pool where its pool's radius puts it: the middle and the rim by that radius, a run's stain past the rim by its own age. */
  private placeLobe(i: number, l: Lobe, src: Source, k: number): void {
    const run = l.age >= 0;
    const out = run ? src.r * 0.9 + l.off * Math.min(1, src.r / POOL.start) : l.off * src.r;
    const r = (run ? seep(l.age, l.size, POOL.seep) : l.size * src.r) * k;
    if (r <= 1e-4) { this.pool.setMatrixAt(i, GONE); return; }
    // (On a slope it comes to its own ground as the pool reaches it.)
    const y = src.ground + (l.y - src.ground) * Math.min(1, src.r / POOL.reach);
    _q.setFromAxisAngle(UP, l.yaw);
    this.pool.setMatrixAt(i, _m.compose(_p.set(src.x + Math.cos(l.a) * out, y + SPILL_LIFT + 0.012 + (i % 16) * 0.0006, src.z + Math.sin(l.a) * out), _q, _s.set(2 * r * l.squash, FILM, 2 * r)));
  }
}
