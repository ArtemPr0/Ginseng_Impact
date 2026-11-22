/**
 * Big Gerald reborn (round 2 of the co-op playtest, 2026-11-21): the rules of his fight. He grabs a hero within reach
 * with a tentacle, lifts them, swings them round himself and throws them (enraged: at the church); three blows on the
 * holding arm make it let go and stun it a while.
 */
type P = { x: number; y: number; z: number };

/** Which of a boss's three phases its health puts it in: above two thirds 1, above a third 2, then 3. */
export function bossPhase(frac: number): 1 | 2 | 3 {
  return frac > 2 / 3 ? 1 : frac > 1 / 3 ? 2 : 3;
}

/** The hold: seconds lifting to the swing, seconds swinging, its height over him and how far round him. */
export const HOLD = { lift: 0.6, swing: 1.8, height: 7, radius: 6, turns: 1.25 };
/** How near the hero must stand to its disc's middle to be seized, and how far a tentacle reaches for them. */
export const SEIZE_RADIUS = 2.2;
export const SEIZE_RANGE = 9;
/** Blows on the holding arm that make it let go, and how long it is stunned after. */
export const RESCUE_HITS = 3;
export const ARM_STUN = 4;
/** How near a player must stand to the held one for their blow to land on the holding arm. */
export const ARM_REACH = 5;

/** Where the held hero is `t` s into the hold (seized at `start`), round Gerald at `g`. */
export function holdAt(g: P, start: P, t: number): P {
  const a0 = Math.atan2(start.z - g.z, start.x - g.x);
  const top = { x: g.x + Math.cos(a0) * HOLD.radius, y: g.y + HOLD.height, z: g.z + Math.sin(a0) * HOLD.radius };
  if (t <= HOLD.lift) {
    const k = t / HOLD.lift, e = 1 - (1 - k) * (1 - k);
    return { x: start.x + (top.x - start.x) * e, y: start.y + (top.y - start.y) * e, z: start.z + (top.z - start.z) * e };
  }
  const s = Math.min(1, (t - HOLD.lift) / HOLD.swing);
  // (Faster as it goes: a wind-up.)
  const a = a0 + s * s * HOLD.turns * Math.PI * 2;
  return { x: g.x + Math.cos(a) * HOLD.radius, y: top.y + Math.sin(s * Math.PI) * 1.2, z: g.z + Math.sin(a) * HOLD.radius };
}

/** The whole hold, seconds. */
export const HOLD_TIME = HOLD.lift + HOLD.swing;

/** Seconds into a hold when, from his second phase, he squirts his ink over whom he holds (then the throw). */
export const SEIZE_INK_AT = HOLD.lift + HOLD.swing * 0.5;

/**
 * Whether a seize in fight phase `phase` inks the one held before the throw (the playtest of 2026-11-22: "he grabs you,
 * shoots ink on you and then throws you"). From the phase; a guest has it from the host's `grabbed {ph}`.
 */
export function seizeInks(phase: number): boolean {
  return phase >= 2;
}

/** Which way the hero flies when let go at `at`: on along the swing; enraged (phase 3), at the church. */
export function throwDir(g: { x: number; z: number }, at: { x: number; z: number }, phase: number, church: { x: number; z: number }): [number, number] {
  let dx: number, dz: number;
  if (phase >= 3) { dx = church.x - at.x; dz = church.z - at.z; }
  else { dx = -(at.z - g.z); dz = at.x - g.x; }
  const l = Math.hypot(dx, dz) || 1;
  return [dx / l, dz / l];
}

/** One arm's grip: whether it holds someone, the blows it has taken, and its stun. */
export class Seize {
  held = false;
  t = 0;
  hits = 0;
  stun = 0;

  canGrab(): boolean {
    return !this.held && this.stun <= 0;
  }

  grab(t0: number): void {
    this.held = true;
    this.t = t0;
    this.hits = 0;
  }

  /** A blow on the holding arm; true when it lets go. */
  armHit(): boolean {
    if (!this.held) return false;
    if (++this.hits < RESCUE_HITS) return false;
    this.release();
    this.stun = ARM_STUN;
    return true;
  }

  release(): void {
    this.held = false;
    this.hits = 0;
  }

  update(dt: number): void {
    if (this.held) this.t += dt;
    this.stun = Math.max(0, this.stun - dt);
  }
}

/** Seconds after a throw a friend is safe from another seize (their flight; the host cannot see them land). */
export const THROW_GRACE = 2.2;

/** Whether the hero can be seized now: never down, held, still flying from a throw, or in a roll's i-frames. */
/** Whether a giant's grab can take the hero: never one already held, down, or sheltered (watching a flashback, v15). */
export function canGrab(h: { grabbed: boolean; downed: boolean; sheltered: boolean }): boolean {
  return !h.grabbed && !h.downed && !h.sheltered;
}

export function canSeize(h: { seized: boolean; grabbed: boolean; downed: boolean; hurled: number; flung: number; iframes: number }): boolean {
  return !h.seized && !h.grabbed && !h.downed && h.hurled <= 0 && h.flung <= 0 && h.iframes <= 0;
}

/** Whether a friend thrown at `thrownAt` (s; undefined: never) can be seized again at `now`. */
export function allyThrowable(thrownAt: number | undefined, now: number): boolean {
  return thrownAt === undefined || now - thrownAt > THROW_GRACE;
}

/** Whether a blow struck from `from` counts on the arm holding someone at `held`: near them, and not a companion's. */
export function armBlow(held: { x: number; z: number }, from: { x: number; z: number }, companion: boolean): boolean {
  return !companion && Math.hypot(from.x - held.x, from.z - held.z) < ARM_REACH;
}
