/**
 * Snapshot interpolation for things another machine moves (remote heroes on every machine, mobs on guests): render
 * them INTERP_DELAY in the past, between the two snapshots around that moment, so 20 Hz (or 10 Hz) updates over a
 * jittery network look smooth. Past the newest snapshot, extrapolate along its velocity for at most MAX_EXTRAPOLATE,
 * then hold. A jump too big to be motion (a portal, a respawn) snaps.
 */
export const INTERP_DELAY = 110;
export const MAX_EXTRAPOLATE = 250;
const KEEP = 32;
/** Faster than this (m/s) between two snapshots is a teleport, not a run. */
const SNAP_SPEED = 120;

export interface Snap<T> { x: number; y: number; z: number; yaw: number; data: T }
interface Timed<T> extends Snap<T> { t: number }

export function lerpAngle(a: number, b: number, k: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

export class SnapBuffer<T> {
  private buf: Timed<T>[] = [];

  get size(): number { return this.buf.length; }
  get latest(): Timed<T> | undefined { return this.buf[this.buf.length - 1]; }

  push(t: number, s: Snap<T>): void {
    const last = this.latest;
    if (last && t <= last.t) return;
    this.buf.push({ ...s, t });
    if (this.buf.length > KEEP) this.buf.shift();
  }

  clear(): void { this.buf = []; }

  /** The state to draw at `now` (on the sender's clock): `now - INTERP_DELAY`, interpolated. */
  sample(now: number): Snap<T> | null {
    const b = this.buf;
    if (b.length === 0) return null;
    const t = now - INTERP_DELAY;
    if (b.length === 1 || t <= b[0].t) return b[0];
    for (let i = b.length - 1; i > 0; i--) {
      const a = b[i - 1], c = b[i];
      if (t >= a.t && t <= c.t) return mix(a, c, (t - a.t) / Math.max(1e-6, c.t - a.t));
    }
    // Past the newest: carry on along the last motion, for a little while.
    const a = b[b.length - 2], c = b[b.length - 1];
    const ahead = Math.min(t - c.t, MAX_EXTRAPOLATE);
    if (jumped(a, c)) return c;
    const k = 1 + ahead / Math.max(1e-6, c.t - a.t);
    return { x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k, z: a.z + (c.z - a.z) * k, yaw: c.yaw, data: c.data };
  }
}

function jumped<T>(a: Timed<T>, c: Timed<T>): boolean {
  const d = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z);
  return d / Math.max(1e-3, (c.t - a.t) / 1000) > SNAP_SPEED;
}

function mix<T>(a: Timed<T>, c: Timed<T>, k: number): Snap<T> {
  if (jumped(a, c)) return c;
  return {
    x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k, z: a.z + (c.z - a.z) * k,
    yaw: lerpAngle(a.yaw, c.yaw, k), data: c.data,
  };
}
