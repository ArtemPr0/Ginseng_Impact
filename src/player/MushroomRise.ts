import { HEAD } from './CharacterController';
/**
 * Wren's fungus walk (playtest 2026-11-18, second round, after the reel's ice ramp: "I should be able to control if
 * I'm going up quickly as I'm playing so that I can manoeuvre around quickly with them ... tiny little mushrooms that
 * grow into each other, creating a more solid shaped wall ... entirely made out of tiny mushrooms that grew on top of
 * each other ... facing different directions ... not a perfect wall").
 *
 * Hold Space on the ground and a wall of tiny mushrooms grows under her wherever she goes, from the ground up to her
 * feet. She steers it like flight: Space climbs (a short press a small step, a long hold fast), C takes her down a
 * ramp, X lets go; otherwise she keeps her height and runs along its top, faster than her sprint. It lasts
 * FUNGUS.walk seconds; each slice of wall stands FUNGUS.life seconds, then shrinks away.
 * Pure: the caller adds and removes the colliders (onAdd, onRemove), pins her to `level` while `walking`, and draws
 * each slice's mushrooms (fungusLayout).
 */
export const FUNGUS = {
  /** Space held this long on the ground starts it (a tap is her jump). */
  hold: 0.2,
  /** Top climbing speed (m/s), reached after `ramp` seconds of holding Space (so a short press is a small step). */
  climb: 7,
  ramp: 0.35,
  /** Down speed holding C (m/s). */
  sink: 6,
  /** The highest it grows over the ground (m). */
  height: 20,
  /** How deep its collider reaches under her feet (m): the stalk's tube, not a wall to the ground (playtest 2026-11-18,
   *  third round; 2026-11-19 round 7: one thickness all along); lower than this over the ground, it stands on it. */
  depth: 1.6,
  /** A slice of wall every this many metres of her path; each slice's collider radius (half the wall's width). */
  spacing: 0.4,
  r: 0.7,
  /** Climbing in place, a new slice grows on top of the last every this many metres. */
  stack: 0.5,
  /** Seconds a slice stands, then shrinks away over `fade`. */
  life: 8,
  fade: 0.6,
  /** Seconds one walk can grow for. */
  walk: 14,
  /** Her run on it, times her walk pace (faster than her sprint). */
  run: 2,
  /** At most this many slices stand at once (the oldest shrink away early): the drawn mushrooms' budget. */
  maxSlices: 140,
  /** The big cap at the walk's end, what she stands on (m, its radius; it stays when she lets go). */
  capR: 1.3,
  /** The stalk of the one big mushroom she grows: its radius (m), the same from its foot to its cap (round 7: "the
   *  width of the stem should be the same everywhere"), as thick as the cap's own stem. */
  stalk: 0.3,
} as const;

export interface FungusKeys { up: boolean; down: boolean; letGo: boolean }

export interface FungusSlice {
  x: number; z: number;
  /** What it grows from (the ground, or the top of the slice under it) and the top she stands on. */
  ground: number; top: number;
  /** The way her path ran through it (unit, for the wall's two faces), and its own seed (its mushrooms' layout). */
  dx: number; dz: number; seed: number;
  /** Which walk grew it, and how far along that walk it stands (m). */
  walk: number; along: number;
  /** Where its piece of the stalk starts (the last slice's stalk point, or its foot on the ground): its tube of tiny
   *  mushrooms runs from there to its own stalk point (x, top - STALK_SINK, z). */
  ax: number; ay: number; az: number;
  /** How far the stalk has been running sideways lately (0 climbing straight up, 1 walking level): the cap leans
   *  that much of CAP.tilt toward dx, dz (round 7: "if we're just going up then the hat should be vertical"). */
  lean: number;
  /** How far the stalk has been running up lately (1 straight up, 0 level, -1 straight down): coming down, the cap
   *  turns to face down (round 8: "if its going down then it should face down"). */
  dip: number;
  /** Sunk under her as she came down through it (another walk's): what of it stood above her feet is gone. */
  sunk?: boolean;
  /** The walk's end: the big cap she stands on (only the newest slice of a walk). */
  cap: boolean;
  t: number;
  collider: { kind: 'cyl'; x: number; z: number; r: number; top: number; walk?: boolean };
}

/** Farther than this past the walk's spacing from its last slice in one step: she was taken somewhere, not walking (m). */
const JUMP = 8;

export class FungusWalk {
  readonly slices: FungusSlice[] = [];
  onAdd?: (c: FungusSlice['collider']) => void;
  onRemove?: (c: FungusSlice['collider']) => void;
  /** Growing under her now: the caller pins her to `level` and speeds her run. */
  walking = false;
  /** The height she walks at (world y). */
  level = 0;
  private held = 0;
  private fromGround = false;
  /** A walk ended with Space still down: no new one until it is let go. */
  private spent = false;
  private climbV = 0;
  private left = 0;
  private last: FungusSlice | null = null;
  private seed = 12345;
  private dirX = 1;
  private dirZ = 0;
  private walkId = 0;

  /** A walk traced from someone else's poses: drawn only, it never asks for colliders (nothing here is blocked). */
  private remote = false;
  private emitAdd(c: FungusSlice['collider']): void { if (!this.remote) this.onAdd?.(c); }
  private emitRemove(c: FungusSlice['collider']): void { if (!this.remote) this.onRemove?.(c); }

  /**
   * Another player's walk as their poses show it (the playtest of 2026-11-21: a friend saw Wren walking on air): while
   * `walking` (their pose's fungus bit), the wall grows under where they are, at their feet, slice by slice as on her
   * own screen (the same spacing, stacking and seeds, so the same path grows the same wall); off, its cap stays and it
   * all fades in its own time. Never collides.
   */
  trace(dt: number, me: { x: number; y: number; z: number }, walking: boolean, groundAt: (x: number, z: number) => number): void {
    this.remote = true;
    if (walking && !this.walking) { this.walking = true; this.walkId++; this.last = null; }
    else if (!walking && this.walking) { this.walking = false; this.last = null; }
    if (this.walking) {
      this.level = Math.max(me.y, groundAt(me.x, me.z));
      this.grow(me, groundAt, this.last !== null && this.level <= this.last.top - FUNGUS.spacing);
    }
    this.age(dt);
  }

  /**
   * `roofAt`: the roof over (x, z) (HeightWorld.roofAt), so the walk climbs to a head under it and never through it (the
   * Endless Halls' ceiling, the playtest of 2026-11-22).
   */
  update(dt: number, k: FungusKeys, me: { x: number; y: number; z: number }, grounded: boolean, groundAt: (x: number, z: number) => number, roofAt?: (x: number, z: number) => number): void {
    if (!this.walking) {
      if (k.up) {
        if (this.held === 0) this.fromGround = grounded;
        this.held += dt;
        if (this.held >= FUNGUS.hold && this.fromGround && !this.spent) this.start(me, groundAt);
      } else { this.held = 0; this.spent = false; }
    } else if (k.letGo || this.left <= 0 || this.jumped(me)) this.stop(k.up);
    else this.walk(dt, k, me, groundAt, roofAt);
    this.age(dt);
  }

  /**
   * She is far from the walk's last slice, farther than any step or dash carries her in a frame: taken somewhere (a
   * portal, the Rift, a wipe back to the spawn). The walk ends there, or it would lay its wall all the way across.
   */
  private jumped(me: { x: number; z: number }): boolean {
    const l = this.last;
    return l !== null && Math.hypot(me.x - l.x, me.z - l.z) > FUNGUS.spacing + JUMP;
  }

  /** Every slice a step older: shrinking past its life, gone after the fade. */
  private age(dt: number): void {
    for (let i = this.slices.length - 1; i >= 0; i--) {
      const s = this.slices[i];
      s.t += dt;
      if (s.t >= FUNGUS.life + FUNGUS.fade) { this.slices.splice(i, 1); if (this.last === s) this.last = null; this.emitRemove(s.collider); continue; }
      s.collider.top = s.ground + (s.top - s.ground) * this.scale(s);
    }
  }

  private start(me: { x: number; y: number; z: number }, groundAt: (x: number, z: number) => number): void {
    this.walking = true;
    this.walkId++;
    this.level = Math.max(me.y, groundAt(me.x, me.z));
    this.climbV = 0;
    this.left = FUNGUS.walk;
    this.last = null;
  }

  private stop(stillHeld: boolean): void {
    // Its cap stays where she let go, solid all across.
    const end = this.last;
    if (end?.cap && end.collider.r !== FUNGUS.capR) { this.emitRemove(end.collider); end.collider.r = FUNGUS.capR; this.emitAdd(end.collider); }
    this.walking = false;
    this.spent = stillHeld;
    this.held = 0;
    this.climbV = 0;
    this.last = null;
  }

  private walk(dt: number, k: FungusKeys, me: { x: number; y: number; z: number }, groundAt: (x: number, z: number) => number, roofAt?: (x: number, z: number) => number): void {
    this.left -= dt;
    this.climbV = k.up ? Math.min(FUNGUS.climb, this.climbV + (FUNGUS.climb / FUNGUS.ramp) * dt) : 0;
    this.level += this.climbV * dt - (k.down ? FUNGUS.sink * dt : 0);
    const g = groundAt(me.x, me.z);
    this.level = Math.min(Math.max(this.level, g), g + FUNGUS.height);
    // (Under a roof: a head's room below it, the controller's own HEAD.)
    if (roofAt) this.level = Math.max(g, Math.min(this.level, roofAt(me.x, me.z) - HEAD));
    // Down on the ground again: she steps off.
    if (k.down && this.level <= g + 0.15) { this.stop(false); return; }
    // Coming down in place through another walk's fungus: its slices under her sink with her (what stood above her
    // feet goes). (Her own walk's stem grows down with her instead: below.)
    if (k.down) {
      for (const s of this.slices) {
        if (s.walk === this.walkId || s.t >= FUNGUS.life || Math.hypot(me.x - s.x, me.z - s.z) > FUNGUS.r || s.top <= this.level) continue;
        s.top = Math.max(s.ground, this.level);
        s.sunk = true;
        if (s.top <= s.ground + 0.05) s.t = Math.max(s.t, FUNGUS.life);
      }
    }
    this.grow(me, groundAt, k.down);
  }

  /** The slices her move since the last one calls for: along the way, stacked climbing, or the stem coming down. */
  private grow(me: { x: number; y: number; z: number }, groundAt: (x: number, z: number) => number, down: boolean): void {
    const last = this.last;
    if (!last) { this.add(me.x, me.z, groundAt(me.x, me.z), this.level); return; }
    const dx = me.x - last.x, dz = me.z - last.z;
    const d = Math.hypot(dx, dz);
    if (d >= FUNGUS.spacing) {
      this.dirX = dx / d; this.dirZ = dz / d;
      const n = Math.floor(d / FUNGUS.spacing);
      const from = last.top;
      for (let i = 1; i <= n; i++) {
        const f = (i * FUNGUS.spacing) / d;
        const x = last.x + dx * f, z = last.z + dz * f;
        this.add(x, z, groundAt(x, z), from + (this.level - from) * f);
      }
    } else if (this.level >= last.top + FUNGUS.stack) {
      // Climbing in place: the next grows on top of the last.
      this.add(me.x, me.z, last.top, this.level);
    } else if (down && this.level <= last.top - FUNGUS.spacing) this.descend(me, groundAt);
  }

  /**
   * Coming down in place (round 8: "if we go completely just down - mushrooms should still grow on the stem"): what
   * of this walk stood over her goes, and the stem grows on down from where it last stood to her feet, its tube of
   * tiny mushrooms and all, its cap facing down.
   */
  private descend(me: { x: number; y: number; z: number }, groundAt: (x: number, z: number) => number): void {
    for (let i = this.slices.length - 1; i >= 0; i--) {
      const s = this.slices[i];
      if (s.walk !== this.walkId || s.t >= FUNGUS.life || s.top <= this.level || Math.hypot(me.x - s.x, me.z - s.z) > FUNGUS.r) continue;
      this.slices.splice(i, 1);
      this.emitRemove(s.collider);
    }
    this.last = null;
    for (let i = this.slices.length - 1; i >= 0; i--) if (this.slices[i].walk === this.walkId) { this.last = this.slices[i]; break; }
    if (this.last) this.last.cap = true;
    this.add(me.x, me.z, groundAt(me.x, me.z), this.level);
  }

  private add(x: number, z: number, ground: number, top: number): void {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    // (Its underside: what walks below a branch high over the ground passes under it.)
    const collider: { kind: 'cyl'; x: number; z: number; r: number; top: number; bottom?: number; walk?: boolean } = { kind: 'cyl', x, z, r: FUNGUS.r, top, walk: true };
    if (top - ground > FUNGUS.depth) collider.bottom = top - FUNGUS.depth;
    const prev = this.last && this.last.walk === this.walkId ? this.last : null;
    const flat = prev ? Math.hypot(x - prev.x, z - prev.z) : 0;
    const along = prev ? prev.along + flat : 0;
    // Its piece of stalk: on from the last slice's, or up out of the ground.
    const ax = prev ? prev.x : x, ay = prev ? prev.top - STALK_SINK : Math.min(ground, top), az = prev ? prev.z : z;
    // Leaning as far as the stalk has lately run sideways, and up or down (smoothed over the last metre or so, so the
    // cap swings, not snaps).
    const rise = top - STALK_SINK - ay;
    const len = Math.hypot(flat, rise);
    const w = prev && len > 1e-6 ? 1 - Math.pow(0.65, len / FUNGUS.spacing) : 0;
    const lean = prev ? prev.lean + (len > 1e-6 ? flat / len - prev.lean : 0) * w : 0;
    const dip = prev ? prev.dip + (len > 1e-6 ? rise / len - prev.dip : 0) * w : 1;
    if (prev) prev.cap = false;
    const s: FungusSlice = { x, z, ground: Math.min(ground, top), top, dx: this.dirX, dz: this.dirZ, seed: this.seed, walk: this.walkId, along, ax, ay, az, lean, dip, cap: true, t: 0, collider };
    this.slices.push(s);
    this.last = s;
    this.emitAdd(collider);
    // Over budget: the oldest standing one starts to shrink away.
    let standing = 0;
    for (const o of this.slices) if (o.t < FUNGUS.life) standing++;
    for (const o of this.slices) { if (standing <= FUNGUS.maxSlices) break; if (o.t < FUNGUS.life) { o.t = FUNGUS.life; standing--; } }
  }

  /** How much of a slice stands (1 until its time is up, shrinking to 0 over FUNGUS.fade). */
  scale(s: FungusSlice): number {
    return s.t <= FUNGUS.life ? 1 : Math.max(0, 1 - (s.t - FUNGUS.life) / FUNGUS.fade);
  }

  /** Takes it all away at once (she switched hero, left the area). */
  clear(): void {
    for (const s of this.slices) this.emitRemove(s.collider);
    this.slices.length = 0;
    this.last = null;
    this.walking = false;
    this.held = 0;
  }
}

/** One tiny mushroom of the wall: its foot (x, y, z), its spin, its tilt (rad) toward (tx, tz), cap radius, squat, when it pops. */
export interface Fungus { x: number; y: number; z: number; yaw: number; tilt: number; tx: number; tz: number; r: number; h: number; delay: number }

/** How much of a slice's own life stands (1 while it stands, shrinking to 0 over FUNGUS.fade). */
const standing = (s: { t: number }) => (s.t <= FUNGUS.life ? 1 : Math.max(0, 1 - (s.t - FUNGUS.life) / FUNGUS.fade));

/**
 * How much of a tiny mushroom of slice `s` is drawn (0..1): all of it the moment its slice grows, until the slice
 * shrinks away (playtest 2026-11-19, round 8: "the cap and the main stem are delayed at connecting ... the stem needs
 * to adjust and always be connected to the mushroom cap"; a pop-in trailed the cap by a couple of metres at a run).
 */
export function fungusShown(s: { t: number; top?: number; sunk?: boolean }, f: Fungus): number {
  // (Sunk as she came down through it: what stood above her feet is gone.)
  if (s.sunk && s.top !== undefined && f.y > s.top + 0.02) return 0;
  return standing(s);
}

/** How much of slice `s`'s piece of stalk is drawn: all of it from the start, like its tube. */
export function stalkShown(s: { t: number }): number {
  return standing(s);
}

/** How far under a slice's top its stalk runs (m): inside the fungus, under the caps she stands on. */
export const STALK_SINK = 0.55;

/** The tube of tiny mushrooms round the stalk: a ring every `ring` metres of stalk, `per` a ring, their feet `foot`
 *  metres off the axis, their caps `r` across (squat `h`): together about half a metre out all round. */
export const TUBE = { ring: 0.2, per: 5, foot: [0.12, 0.24], r: [0.18, 0.28], h: [0.6, 1.0] } as const;

/**
 * A slice's tiny mushrooms (playtest 2026-11-19, round 7: "the width of the stem frame should be the same everywhere
 * ... if we just go up, its very thin, and when we start going to the side then it gets thicker"): rings of them all
 * round its piece of the stalk, from (ax, ay, az) to its stalk point, each growing out from the axis, every which way
 * a little: climbing or walking, one tube of one thickness, the ones on top standing up under her feet. Seeded by the
 * slice: the same slice always grows the same way.
 */
export function fungusLayout(s: { x: number; z: number; top: number; seed: number; ax: number; ay: number; az: number }): Fungus[] {
  let seed = s.seed || 1;
  const rand = (a: number, b: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return a + (b - a) * (seed / 0x7fffffff); };
  const bx = s.x, by = s.top - STALK_SINK, bz = s.z;
  let ux = bx - s.ax, uy = by - s.ay, uz = bz - s.az;
  const L = Math.hypot(ux, uy, uz);
  if (L < 1e-3) { ux = 0; uy = 1; uz = 0; } else { ux /= L; uy /= L; uz /= L; }
  // Two directions square to the axis.
  const rx = Math.abs(uy) > 0.9 ? 1 : 0, ry = Math.abs(uy) > 0.9 ? 0 : 1;
  let e1x = uy * 0 - uz * ry, e1y = uz * rx - ux * 0, e1z = ux * ry - uy * rx;
  const e1l = Math.hypot(e1x, e1y, e1z);
  e1x /= e1l; e1y /= e1l; e1z /= e1l;
  const e2x = uy * e1z - uz * e1y, e2y = uz * e1x - ux * e1z, e2z = ux * e1y - uy * e1x;
  const out: Fungus[] = [];
  const rings = Math.max(1, Math.ceil(L / TUBE.ring - 1e-6));
  const turn = rand(0, Math.PI * 2);
  for (let i = 1; i <= rings; i++) {
    const t = Math.min(1, i / rings + rand(-0.15, 0.15) / rings);
    const cx = s.ax + (bx - s.ax) * t, cy = s.ay + (by - s.ay) * t, cz = s.az + (bz - s.az) * t;
    for (let k = 0; k < TUBE.per; k++) {
      const a = turn + i * 1.3 + (k / TUBE.per) * Math.PI * 2 + rand(-0.35, 0.35);
      const ox = e1x * Math.cos(a) + e2x * Math.sin(a), oy = e1y * Math.cos(a) + e2y * Math.sin(a), oz = e1z * Math.cos(a) + e2z * Math.sin(a);
      const foot = rand(TUBE.foot[0], TUBE.foot[1]);
      const flat = Math.hypot(ox, oz);
      out.push({
        x: cx + ox * foot, y: cy + oy * foot, z: cz + oz * foot,
        yaw: rand(0, Math.PI * 2),
        // Growing out from the axis (up on top, sideways on its flanks, down underneath), a little every which way.
        tilt: Math.max(0, Math.acos(Math.max(-1, Math.min(1, oy))) + rand(-0.15, 0.15)),
        tx: flat > 1e-3 ? ox / flat : 1, tz: flat > 1e-3 ? oz / flat : 0,
        r: rand(TUBE.r[0], TUBE.r[1]), h: rand(TUBE.h[0], TUBE.h[1]),
        delay: rand(0, 0.1) + (i / rings) * 0.04,
      });
    }
  }
  return out;
}

/**
 * The big cap's shape (render/FungusWall draws the island's giant mushroom for it): the model stands `tall` cap radii
 * high squashed by `h`, its head leaning `tilt` radians toward the way she walks (playtest 2026-11-19, round 6: "the
 * mushroom's head should tilt towards the direction of the way ... not always face up"). Only its top part is drawn
 * (from `cut` of its height: the cap and the top of its stem, no roots hanging in the air); the stalk runs up into
 * its stem at `neck` of its height, as thick there as the stem (`neckR`, m).
 */
export const CAP = { tall: 1.6, h: 0.55, tilt: 0.32, down: 1.1, cut: 0.45, neck: 0.5, neckR: 0.3 } as const;

type CapSlice = { x: number; z: number; top: number; seed: number; dx: number; dz: number; lean: number; dip?: number };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** The cap's lean (rad), facing the way the stalk runs: none climbing straight up, CAP.tilt walking level, on to
 *  CAP.down coming straight down. */
const capTilt = (s: { dx: number; dz: number; lean: number; dip?: number }) => {
  if (Math.hypot(s.dx, s.dz) < 1e-6) return 0;
  const walk = CAP.tilt * clamp01(s.lean);
  return walk + (CAP.down - walk) * clamp01(-(s.dip ?? 0));
};

/** The cap's stem axis (unit): up, leaning toward the way her path ran through its slice as far as it ran sideways. */
export function capAxis(s: { dx: number; dz: number; lean: number; dip?: number }): { x: number; y: number; z: number } {
  const l = Math.hypot(s.dx, s.dz), tilt = capTilt(s);
  if (l < 1e-6 || tilt < 1e-9) return { x: 0, y: 1, z: 0 };
  const sn = Math.sin(tilt) / l;
  return { x: s.dx * sn, y: Math.cos(tilt), z: s.dz * sn };
}

/** The big cap at a walk's end (FungusSlice.cap): its top is her feet, its foot down and back along its leaning stem. */
export function fungusCap(s: CapSlice): Fungus {
  const r = FUNGUS.capR, h = CAP.h, a = capAxis(s), len = CAP.tall * r * h;
  const l = Math.hypot(s.dx, s.dz);
  return { x: s.x - a.x * len, y: s.top - a.y * len, z: s.z - a.z * len, yaw: (s.seed % 628) / 100, tilt: capTilt(s), tx: l < 1e-6 ? 1 : s.dx / l, tz: l < 1e-6 ? 0 : s.dz / l, r, h, delay: 0 };
}

/** Where the stalk runs into the cap's stem (CAP.neck of the way up from the cap's foot). */
export function capNeck(s: CapSlice): { x: number; y: number; z: number } {
  const f = fungusCap(s), a = capAxis(s), d = CAP.neck * CAP.tall * f.r * f.h;
  return { x: f.x + a.x * d, y: f.y + a.y * d, z: f.z + a.z * d };
}

/** One piece of the big mushroom's stalk: from a to b, radius r, under the top `top`. */
export interface StalkPiece { ax: number; ay: number; az: number; bx: number; by: number; bz: number; r: number; walk: number; top: number; slice: FungusSlice }

/**
 * The stalk of the one big mushroom each walk grows (playtest 2026-11-19: "one big mushroom that is growing in the
 * direction we set ... a bunch of other smaller mushrooms around it"): a piece from slice to slice in the order they
 * grew, up out of the ground at its foot, thick there and thinning toward its cap.
 */
export function fungusStalk(slices: readonly FungusSlice[]): StalkPiece[] {
  const out: StalkPiece[] = [];
  let prev: FungusSlice | null = null;
  // Where the stalk stands in a slice: under its fungus, or, at the walk's end, up in the cap's stem.
  const at = (s: FungusSlice) => (s.cap ? capNeck(s) : { x: s.x, y: s.top - STALK_SINK, z: s.z });
  for (const s of slices) {
    const b = at(s);
    const r = FUNGUS.stalk;
    if (prev && prev.walk === s.walk) {
      const a = at(prev);
      out.push({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, r, walk: s.walk, top: s.top, slice: s });
    } else if (s.along === 0 && b.y > s.ground + 0.05) {
      // Its foot: up out of the ground (or out of the fungus under it).
      out.push({ ax: s.x, ay: s.ground, az: s.z, bx: b.x, by: b.y, bz: b.z, r, walk: s.walk, top: s.top, slice: s });
    }
    prev = s;
  }
  return out;
}
