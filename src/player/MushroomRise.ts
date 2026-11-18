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
  /** How deep it hangs under her feet (m): a branch of mushrooms, not a wall to the ground (playtest 2026-11-18,
   *  third round); lower than this over the ground, it stands on the ground. */
  depth: 3,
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
} as const;

export interface FungusKeys { up: boolean; down: boolean; letGo: boolean }

export interface FungusSlice {
  x: number; z: number;
  /** What it grows from (the ground, or the top of the slice under it) and the top she stands on. */
  ground: number; top: number;
  /** The way her path ran through it (unit, for the wall's two faces), and its own seed (its mushrooms' layout). */
  dx: number; dz: number; seed: number;
  t: number;
  collider: { kind: 'cyl'; x: number; z: number; r: number; top: number };
}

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

  update(dt: number, k: FungusKeys, me: { x: number; y: number; z: number }, grounded: boolean, groundAt: (x: number, z: number) => number): void {
    if (!this.walking) {
      if (k.up) {
        if (this.held === 0) this.fromGround = grounded;
        this.held += dt;
        if (this.held >= FUNGUS.hold && this.fromGround && !this.spent) this.start(me, groundAt);
      } else { this.held = 0; this.spent = false; }
    } else if (k.letGo || this.left <= 0) this.stop(k.up);
    else this.walk(dt, k, me, groundAt);
    for (let i = this.slices.length - 1; i >= 0; i--) {
      const s = this.slices[i];
      s.t += dt;
      if (s.t >= FUNGUS.life + FUNGUS.fade) { this.slices.splice(i, 1); if (this.last === s) this.last = null; this.onRemove?.(s.collider); continue; }
      s.collider.top = s.ground + (s.top - s.ground) * this.scale(s);
    }
  }

  private start(me: { x: number; y: number; z: number }, groundAt: (x: number, z: number) => number): void {
    this.walking = true;
    this.level = Math.max(me.y, groundAt(me.x, me.z));
    this.climbV = 0;
    this.left = FUNGUS.walk;
    this.last = null;
  }

  private stop(stillHeld: boolean): void {
    this.walking = false;
    this.spent = stillHeld;
    this.held = 0;
    this.climbV = 0;
    this.last = null;
  }

  private walk(dt: number, k: FungusKeys, me: { x: number; y: number; z: number }, groundAt: (x: number, z: number) => number): void {
    this.left -= dt;
    this.climbV = k.up ? Math.min(FUNGUS.climb, this.climbV + (FUNGUS.climb / FUNGUS.ramp) * dt) : 0;
    this.level += this.climbV * dt - (k.down ? FUNGUS.sink * dt : 0);
    const g = groundAt(me.x, me.z);
    this.level = Math.min(Math.max(this.level, g), g + FUNGUS.height);
    // Down on the ground again: she steps off.
    if (k.down && this.level <= g + 0.15) { this.stop(false); return; }
    // Coming down in place: the slices under her sink with her (what stood above her feet goes).
    if (k.down) {
      for (const s of this.slices) {
        if (s.t >= FUNGUS.life || Math.hypot(me.x - s.x, me.z - s.z) > FUNGUS.r || s.top <= this.level) continue;
        s.top = Math.max(s.ground, this.level);
        if (s.top <= s.ground + 0.05) s.t = Math.max(s.t, FUNGUS.life);
      }
    }
    const last = this.last;
    if (!last) { this.add(me.x, me.z, g, this.level); return; }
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
    }
  }

  private add(x: number, z: number, ground: number, top: number): void {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    // (Its underside: what walks below a branch high over the ground passes under it.)
    const collider: { kind: 'cyl'; x: number; z: number; r: number; top: number; bottom?: number } = { kind: 'cyl', x, z, r: FUNGUS.r, top };
    if (top - ground > FUNGUS.depth) collider.bottom = top - FUNGUS.depth;
    const s: FungusSlice = { x, z, ground: Math.min(ground, top), top, dx: this.dirX, dz: this.dirZ, seed: this.seed, t: 0, collider };
    this.slices.push(s);
    this.last = s;
    this.onAdd?.(collider);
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
    for (const s of this.slices) this.onRemove?.(s.collider);
    this.slices.length = 0;
    this.last = null;
    this.walking = false;
    this.held = 0;
  }
}

/** One tiny mushroom of the wall: its foot (x, y, z), its spin, its tilt (rad) toward (tx, tz), cap radius, squat, when it pops. */
export interface Fungus { x: number; y: number; z: number; yaw: number; tilt: number; tx: number; tz: number; r: number; h: number; delay: number }

/**
 * A slice of wall as tiny mushrooms grown on top of each other, every which way: a few near-upright caps on top (what
 * she stands on), then down three or four a layer every ~0.2 m (either face and the middle), at all angles, a
 * little bigger the deeper they are: a branch FUNGUS.depth deep, or down to the ground when that is nearer. Seeded by the slice: the same slice always grows the same way.
 */
export function fungusLayout(s: { x: number; z: number; ground: number; top: number; dx: number; dz: number; seed: number }): Fungus[] {
  let seed = s.seed || 1;
  const rand = (a: number, b: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return a + (b - a) * (seed / 0x7fffffff); };
  const nx = -s.dz, nz = s.dx;
  const out: Fungus[] = [];
  const put = (lat: number, along: number, y: number, r: number, tilt: number, dirA: number, delay: number) => {
    out.push({ x: s.x + nx * lat + s.dx * along, y, z: s.z + nz * lat + s.dz * along, yaw: rand(0, Math.PI * 2), tilt, tx: Math.cos(dirA), tz: Math.sin(dirA), r, h: rand(0.55, 0.95), delay });
  };
  const top = 3 + (rand(0, 1) < 0.5 ? 1 : 0);
  for (let i = 0; i < top; i++) {
    const r = rand(0.16, 0.3);
    put(rand(-0.45, 0.45), rand(-0.22, 0.22), s.top - r * 1.2, r, rand(0, 0.4), rand(0, Math.PI * 2), rand(0, 0.05));
  }
  const side = Math.atan2(nz, nx);
  // Never neat: each slice sits a little off the line, thicker or thinner. It hangs FUNGUS.depth under her feet (a
  // little more or less each slice, so its underside is ragged), widest at the top and rounding in underneath like a
  // branch; low over the ground it reaches down to it.
  const wobble = rand(-0.15, 0.15), width = rand(0.75, 1.3);
  const hang = Math.min(Math.max(0.5, s.top - s.ground), FUNGUS.depth * rand(0.85, 1.12));
  const toGround = s.top - s.ground <= FUNGUS.depth;
  // Packed close and thick (playtest 2026-11-18, third round: "too big gaps ... it wouldn't hold a person"): a layer
  // every ~0.2 m, each a cap out of either face and one or two through the middle, fat enough to overlap.
  for (let d = 0.45; d < hang + 0.05; d += 0.2) {
    const k = d / hang;
    // On the ground it flares at its foot; hanging, it rounds in toward its underside.
    const shape = toGround ? 1 + 0.6 * k * k : Math.max(0.35, Math.sqrt(Math.max(0, 1 - k * k * 0.85)));
    const n = rand(0, 1) < 0.35 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const face = i === 2 ? 0 : i % 2 === 0 ? 1 : -1;
      const lat = face === 0 ? rand(-0.15, 0.15) : face * rand(0.1, 0.42) * width * shape;
      // Underneath, the caps turn down (a branch's underside), not out.
      const under = !toGround && k > 0.75;
      const dir = face === 0 ? rand(0, Math.PI * 2) : side + (face < 0 ? Math.PI : 0) + rand(-0.9, 0.9);
      put(wobble + lat, rand(-0.22, 0.22), s.top - d + rand(-0.05, 0.05), Math.min(0.5, rand(0.2, 0.34) * (1 + d * 0.05)), under ? rand(1.4, 2.4) : rand(0.35, 1.2), dir, rand(0, 0.1) + d * 0.012);
    }
  }
  return out;
}
