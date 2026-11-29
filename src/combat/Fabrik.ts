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
function pull(c: Chain, i: number, j: number, len: number): void {
  const dx = c.x[j] - c.x[i], dy = c.y[j] - c.y[i], dz = c.z[j] - c.z[i];
  const d = Math.hypot(dx, dy, dz) || 1e-9;
  c.x[j] = c.x[i] + (dx / d) * len; c.y[j] = c.y[i] + (dy / d) * len; c.z[j] = c.z[i] + (dz / d) * len;
}

/** Bends `c` so its joint `end` (its tip by default) reaches `target` (as near as its length allows), root fixed. */
export function fabrik(c: Chain, target: P, iterations = 12, tolerance = 1e-3, end = c.bones.length): void {
  const n = end;
  const rx = c.x[0], ry = c.y[0], rz = c.z[0];
  let reach = 0;
  for (let i = 0; i < n; i++) reach += c.bones[i];
  if (Math.hypot(target.x - rx, target.y - ry, target.z - rz) >= reach) {
    // Out of reach: straight at it.
    const d = Math.hypot(target.x - rx, target.y - ry, target.z - rz) || 1;
    let s = 0;
    for (let i = 0; i < n; i++) {
      s += c.bones[i];
      c.x[i + 1] = rx + ((target.x - rx) / d) * s; c.y[i + 1] = ry + ((target.y - ry) / d) * s; c.z[i + 1] = rz + ((target.z - rz) / d) * s;
    }
    return;
  }
  for (let it = 0; it < iterations; it++) {
    c.x[n] = target.x; c.y[n] = target.y; c.z[n] = target.z;
    for (let i = n - 1; i >= 0; i--) pull(c, i + 1, i, c.bones[i]);
    c.x[0] = rx; c.y[0] = ry; c.z[0] = rz;
    for (let i = 0; i < n; i++) pull(c, i, i + 1, c.bones[i]);
    if (Math.hypot(c.x[n] - target.x, c.y[n] - target.y, c.z[n] - target.z) < tolerance) return;
  }
}

/** How the end of a chain winds round a standing body: from joint `from` on, `radius` out, `bottom`..`top` over `center`. */
export interface CoilShape { from: number; radius: number; bottom: number; top: number; phase?: number }

/** The fewest joints a coil keeps (fewer and it is no wrap: the arm reaches round the body instead). */
const MIN_COIL = 4;

/**
 * Winds the end of `c` round a standing body at `center` (the playtest of 2026-11-28: "the tentacle should wrap around
 * the character"): joints `from`..tip on a helix rising from `bottom` to `top` over it, `radius` out, each a bone from
 * the last; the rest of the chain bends (FABRIK) to reach where the coil starts, which faces the chain's root. A coil
 * that starts too far for the arm keeps fewer joints and gives the rest to the reach.
 */
export function coil(c: Chain, center: P, o: CoilShape): void {
  const n = c.bones.length;
  const a0 = o.phase ?? Math.atan2(c.z[0] - center.z, c.x[0] - center.x);
  const ex = center.x + Math.cos(a0) * o.radius, ey = center.y + o.bottom, ez = center.z + Math.sin(a0) * o.radius;
  const far = Math.hypot(ex - c.x[0], ey - c.y[0], ez - c.z[0]);
  let m = Math.max(1, Math.min(n - MIN_COIL, o.from));
  let reach = 0;
  for (let i = 0; i < m; i++) reach += c.bones[i];
  while (m < n - MIN_COIL && reach < far) { reach += c.bones[m]; m++; }
  // Out of reach even with the shortest coil: the whole arm stretches toward them instead (snapping the coil's first
  // joint on would stretch one bone across the gap: review 2026-11-29).
  if (reach < far) { fabrik(c, center); return; }
  const k = n - m;
  const dy = (o.top - o.bottom) / k;
  // Round the body: each step's chord is the bone's length (its rise and its way round).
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
  fabrik(c, { x: ex, y: ey, z: ez }, 30, 1e-3, m);
  // (Near full stretch FABRIK closes in slowly: the coil's first joint goes on the helix, the bone before takes the rest.)
  c.x[m] = ex; c.y[m] = ey; c.z[m] = ez;
  for (let i = 0; i < keep.x.length; i++) { c.x[m + 1 + i] = keep.x[i]; c.y[m + 1 + i] = keep.y[i]; c.z[m + 1 + i] = keep.z[i]; }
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
