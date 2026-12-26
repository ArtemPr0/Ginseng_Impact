/**
 * FABRIK inverse kinematics on a chain of joints (Big Gerald's tentacles, the Antlered Warden's whip branch; round 2 of
 * the co-op playtest, 2026-11-21). Joints are kept in flat arrays; joint 0 is the root and stays put.
 */
type P = { x: number; y: number; z: number };

export class Chain {
  readonly x: number[];
  readonly y: number[];
  readonly z: number[];
  /** Each bone's length (bone i joins joint i and i + 1). */
  readonly bones: number[];
  /**
   * How many joints past the root are held where they are (an arm's stiff start, where it leaves the body it grows
   * from): FABRIK bends the chain from joint `lead` on.
   */
  lead = 0;
  /**
   * Moves joint `i` out of whatever the chain may not pass through (the body it grows from): FABRIK calls it on every
   * free joint as it lays the chain out from the root, then puts the bone back to its length.
   */
  clear: ((c: Chain, i: number) => void) | null = null;
  /**
   * The most a bone may turn from the one before it (rad; 0: any turn): FABRIK lays the chain out in a curve no
   * tighter than this, so a thick arm bends and never folds (it may then stop short of what it reaches for).
   */
  bend = 0;

  constructor(n: number) {
    this.x = new Array(n + 1).fill(0);
    this.y = new Array(n + 1).fill(0);
    this.z = new Array(n + 1).fill(0);
    this.bones = new Array(n).fill(0);
  }

  /** `n` equal bones `length` long in all, from `root` along `dir`. */
  static straight(root: P, dir: P, n: number, length: number): Chain {
    const c = new Chain(n);
    const l = Math.hypot(dir.x, dir.y, dir.z) || 1;
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * length;
      c.x[i] = root.x + (dir.x / l) * s; c.y[i] = root.y + (dir.y / l) * s; c.z[i] = root.z + (dir.z / l) * s;
    }
    c.bones.fill(length / n);
    return c;
  }

  get length(): number {
    return this.bones.reduce((a, b) => a + b, 0);
  }

  /** Moves the root (and the whole chain with it). */
  setRoot(p: P): void {
    const dx = p.x - this.x[0], dy = p.y - this.y[0], dz = p.z - this.z[0];
    for (let i = 0; i < this.x.length; i++) { this.x[i] += dx; this.y[i] += dy; this.z[i] += dz; }
  }
}

/** Joint `j` placed `len` from joint `i` along the line from `i` toward where `j` is now. */
export function pull(c: Chain, i: number, j: number, len: number): void {
  const dx = c.x[j] - c.x[i], dy = c.y[j] - c.y[i], dz = c.z[j] - c.z[i];
  const d = Math.hypot(dx, dy, dz) || 1e-9;
  c.x[j] = c.x[i] + (dx / d) * len; c.y[j] = c.y[i] + (dy / d) * len; c.z[j] = c.z[i] + (dz / d) * len;
}

/**
 * Joint `i + 1` brought round so bone `i` turns no more than `max` from bone `i - 1` (its length kept): toward where it
 * was, as far as the turn allows.
 */
export function limitBend(c: Chain, i: number, max: number): void {
  if (i < 1) return;
  let ux = c.x[i] - c.x[i - 1], uy = c.y[i] - c.y[i - 1], uz = c.z[i] - c.z[i - 1];
  const ul = Math.hypot(ux, uy, uz);
  if (ul < 1e-9) return;
  ux /= ul; uy /= ul; uz /= ul;
  let vx = c.x[i + 1] - c.x[i], vy = c.y[i + 1] - c.y[i], vz = c.z[i + 1] - c.z[i];
  const vl = Math.hypot(vx, vy, vz);
  if (vl < 1e-9) return;
  vx /= vl; vy /= vl; vz /= vl;
  const dot = ux * vx + uy * vy + uz * vz;
  if (dot >= Math.cos(max)) return;
  // The part of the new bone square to the old one (folded straight back: any way square to it).
  let wx = vx - ux * dot, wy = vy - uy * dot, wz = vz - uz * dot;
  let wl = Math.hypot(wx, wy, wz);
  if (wl < 1e-6) {
    if (Math.abs(uy) < 0.9) { wx = -uz; wy = 0; wz = ux; } else { wx = 0; wy = uz; wz = -uy; }
    wl = Math.hypot(wx, wy, wz);
  }
  const ca = Math.cos(max), sa = Math.sin(max) / wl;
  c.x[i + 1] = c.x[i] + (ux * ca + wx * sa) * vl;
  c.y[i + 1] = c.y[i] + (uy * ca + wy * sa) * vl;
  c.z[i + 1] = c.z[i] + (uz * ca + wz * sa) * vl;
}

/**
 * Bends `c` so its joint `end` (its tip by default) reaches `target` (as near as its length allows), its root (and the
 * `lead` joints after it) fixed, kept out of what `c.clear` keeps it out of.
 */
export function fabrik(c: Chain, target: P, iterations = 12, tolerance = 1e-3, end = c.bones.length): void {
  const n = end;
  const s = Math.max(0, Math.min(c.lead, n - 1));
  const rx = c.x[s], ry = c.y[s], rz = c.z[s];
  let reach = 0;
  for (let i = s; i < n; i++) reach += c.bones[i];
  /** Out from the root: each bone back to its length, each joint out of the way (and its bone to its length again). */
  const lay = (): void => {
    for (let i = s; i < n; i++) {
      pull(c, i, i + 1, c.bones[i]);
      if (c.bend > 0) limitBend(c, i, c.bend);
      if (c.clear) { c.clear(c, i + 1); pull(c, i, i + 1, c.bones[i]); }
    }
  };
  if (Math.hypot(target.x - rx, target.y - ry, target.z - rz) >= reach) {
    // Out of reach: straight at it.
    const d = Math.hypot(target.x - rx, target.y - ry, target.z - rz) || 1;
    let l = 0;
    for (let i = s; i < n; i++) {
      l += c.bones[i];
      c.x[i + 1] = rx + ((target.x - rx) / d) * l; c.y[i + 1] = ry + ((target.y - ry) / d) * l; c.z[i + 1] = rz + ((target.z - rz) / d) * l;
    }
    if (c.clear || c.bend > 0) for (let k = 0; k < 3; k++) lay();
    return;
  }
  for (let it = 0; it < iterations; it++) {
    c.x[n] = target.x; c.y[n] = target.y; c.z[n] = target.z;
    for (let i = n - 1; i >= s; i--) pull(c, i + 1, i, c.bones[i]);
    c.x[s] = rx; c.y[s] = ry; c.z[s] = rz;
    lay();
    if (!c.clear && Math.hypot(c.x[n] - target.x, c.y[n] - target.y, c.z[n] - target.z) < tolerance) return;
  }
}

/**
 * Lays `c` on from its stiff start the way an arm goes for something (2026-12-26: FABRIK held to a bend closes in on a
 * far target too slowly to wind an arm round someone, and leaves it folded by where it starts): each bone turned
 * toward `target`, by no more than `bend` from the last and kept out of what `clear` names, so it comes round to it and
 * then goes straight at it. Returns the last joint short of the target (within a bone of it; the joints after are laid
 * straight on past it), or -1 when it is not that near by joint `upTo` (it is laid toward it all the same).
 */
export function reachOut(c: Chain, target: P, upTo = c.bones.length): number {
  const n = c.bones.length;
  const s = Math.max(0, Math.min(c.lead, n - 1));
  const turn = c.bend > 0 ? c.bend : Math.PI;
  let at = -1;
  let dx = 0, dy = 0, dz = 0;
  for (let j = s; j < n; j++) {
    const bone = c.bones[j];
    const tx = target.x - c.x[j], ty = target.y - c.y[j], tz = target.z - c.z[j];
    const d = Math.hypot(tx, ty, tz);
    if (at < 0 && d <= bone) at = j;
    if (at < 0 || d > 1e-9 && j === at) { dx = tx / (d || 1); dy = ty / (d || 1); dz = tz / (d || 1); }
    c.x[j + 1] = c.x[j] + dx * bone; c.y[j + 1] = c.y[j] + dy * bone; c.z[j + 1] = c.z[j] + dz * bone;
    if (at < 0) limitBend(c, j, turn);
    if (c.clear) { c.clear(c, j + 1); pull(c, j, j + 1, bone); }
    dx = (c.x[j + 1] - c.x[j]) / bone; dy = (c.y[j + 1] - c.y[j]) / bone; dz = (c.z[j + 1] - c.z[j]) / bone;
  }
  return at > upTo ? -1 : at;
}

/** How the end of a chain winds round a standing body: from joint `from` on, `radius` out, `bottom`..`top` over `center`. */
export interface CoilShape { from: number; radius: number; bottom: number; top: number; phase?: number }

/** The fewest joints a coil keeps (fewer and it is no wrap: the arm reaches round the body instead). */
const MIN_COIL = 4;

/**
 * Winds the end of `c` round a standing body at `center` (the playtest of 2026-11-28: "the tentacle should wrap around
 * the character"): joints `from`..tip on a helix rising from `bottom` to `top` over it, `radius` out, each a bone from
 * the last; the rest of the chain bends (FABRIK) to reach where the coil starts, which faces the chain's root. A coil
 * that starts too far for the arm keeps fewer joints and gives the rest to the reach. False when the arm cannot get
 * there (too far, or round a way it may not bend): it then reaches toward them as far as it goes, no bone stretched.
 */
export function coil(c: Chain, center: P, o: CoilShape): boolean {
  const n = c.bones.length;
  const a0 = o.phase ?? Math.atan2(c.z[0] - center.z, c.x[0] - center.x);
  const ex = center.x + Math.cos(a0) * o.radius, ey = center.y + o.bottom, ez = center.z + Math.sin(a0) * o.radius;
  const far = Math.hypot(ex - c.x[0], ey - c.y[0], ez - c.z[0]);
  let m = Math.max(1, Math.min(n - MIN_COIL, o.from));
  let reach = 0;
  for (let i = 0; i < m; i++) reach += c.bones[i];
  while (m < n - MIN_COIL && reach < far) { reach += c.bones[m]; m++; }
  // (What it reaches for when it cannot wind: the middle of where it would have, their legs for the arm that takes those.)
  const mid = { x: center.x, y: center.y + (o.bottom + o.top) / 2, z: center.z };
  // Out of reach even with the shortest coil: the whole arm stretches toward them instead (snapping the coil's first
  // joint on would stretch one bone across the gap: review 2026-11-29).
  const start = { x: ex, y: ey, z: ez };
  if (!(c.bend > 0 || c.clear) && reach < far) { fabrik(c, mid); return false; }
  if (c.bend > 0 || c.clear) {
    // Held to a bend, or to going round something: it comes round to where the coil starts and winds on from the joint
    // that gets there, each a bone from the last (so the coil has what length the reach leaves it, and nothing stretches).
    const j = reachOut(c, start, n - MIN_COIL);
    if (j < 0) return false;
    // Its next joint: on the coil's circle, a bone on from joint `j` (which is within a bone of the coil's start).
    const off = (da: number): number => Math.hypot(center.x + Math.cos(a0 + da) * o.radius - c.x[j], ey - c.y[j], center.z + Math.sin(a0 + da) * o.radius - c.z[j]) - c.bones[j];
    let lo = 0, hi = 2.4;
    if (off(hi) > 0) for (let it = 0; it < 24; it++) { const md = (lo + hi) / 2; if (off(md) < 0) lo = md; else hi = md; } else hi = 0;
    let a = a0 + hi;
    c.x[j + 1] = center.x + Math.cos(a) * o.radius; c.y[j + 1] = ey; c.z[j + 1] = center.z + Math.sin(a) * o.radius;
    const dy = (o.top - o.bottom) / Math.max(1, n - j - 1);
    for (let i = j + 1; i < n; i++) {
      const h = Math.sqrt(Math.max(0, c.bones[i] * c.bones[i] - dy * dy));
      a += 2 * Math.asin(Math.min(1, h / (2 * o.radius)));
      c.x[i + 1] = center.x + Math.cos(a) * o.radius;
      c.y[i + 1] = c.y[i] + dy;
      c.z[i + 1] = center.z + Math.sin(a) * o.radius;
    }
    return true;
  }
  // Round the body: each step's chord is the bone's length (its rise and its way round).
  const dy = (o.top - o.bottom) / (n - m);
  let a = a0;
  c.x[m] = ex; c.y[m] = ey; c.z[m] = ez;
  for (let i = m; i < n; i++) {
    const h = Math.sqrt(Math.max(0, c.bones[i] * c.bones[i] - dy * dy));
    a += 2 * Math.asin(Math.min(1, h / (2 * o.radius)));
    c.x[i + 1] = center.x + Math.cos(a) * o.radius;
    c.y[i + 1] = c.y[i] + dy;
    c.z[i + 1] = center.z + Math.sin(a) * o.radius;
  }
  // The arm up to the coil reaches where it starts (moving only its own joints: the coil stays as it is).
  const keep = { x: c.x.slice(m + 1), y: c.y.slice(m + 1), z: c.z.slice(m + 1) };
  fabrik(c, start, 30, 1e-3, m);
  // (Near full stretch FABRIK closes in slowly: the coil's first joint goes on the helix, the bone before takes the rest.)
  c.x[m] = ex; c.y[m] = ey; c.z[m] = ez;
  for (let i = 0; i < keep.x.length; i++) { c.x[m + 1 + i] = keep.x[i]; c.y[m + 1 + i] = keep.y[i]; c.z[m + 1 + i] = keep.z[i]; }
  return true;
}

/**
 * Rolls the end of `c` from joint `from` into a flat spiral, `radius` across at first and tighter toward the tip,
 * turning toward `up` (an octopus's arm tips curl so at rest): each joint a bone from the last. `level` starts it
 * square to `up` whatever way the arm comes in.
 */
export function curl(c: Chain, from: number, radius: number, up: P, level = false): void {
  const n = c.bones.length;
  if (from < 1 || from >= n) return;
  let dx = c.x[from] - c.x[from - 1], dy = c.y[from] - c.y[from - 1], dz = c.z[from] - c.z[from - 1];
  // (Level: it sets off square to `up`, then rolls up, never on down into the ground the arm lies on.)
  if (level) { const t = dx * up.x + dy * up.y + dz * up.z; dx -= up.x * t; dy -= up.y * t; dz -= up.z * t; }
  const dl = Math.hypot(dx, dy, dz) || 1;
  dx /= dl; dy /= dl; dz /= dl;
  // `up` made square to the arm's way.
  const dot = up.x * dx + up.y * dy + up.z * dz;
  let ux = up.x - dx * dot, uy = up.y - dy * dot, uz = up.z - dz * dot;
  const ul = Math.hypot(ux, uy, uz);
  if (ul < 1e-6) return;
  ux /= ul; uy /= ul; uz /= ul;
  const k = n - from;
  let a = 0;
  for (let i = from; i < n; i++) {
    const r = radius * (1 - 0.6 * ((i - from) / k));
    a += c.bones[i] / r;
    const ca = Math.cos(a), sa = Math.sin(a);
    c.x[i + 1] = c.x[i] + (dx * ca + ux * sa) * c.bones[i];
    c.y[i + 1] = c.y[i] + (dy * ca + uy * sa) * c.bones[i];
    c.z[i + 1] = c.z[i] + (dz * ca + uz * sa) * c.bones[i];
  }
}
