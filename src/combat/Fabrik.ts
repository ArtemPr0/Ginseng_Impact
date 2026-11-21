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

/** Bends `c` so its tip reaches `target` (as near as its length allows), root fixed. */
export function fabrik(c: Chain, target: P, iterations = 12, tolerance = 1e-3): void {
  const n = c.bones.length;
  const rx = c.x[0], ry = c.y[0], rz = c.z[0];
  if (Math.hypot(target.x - rx, target.y - ry, target.z - rz) >= c.length) {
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
