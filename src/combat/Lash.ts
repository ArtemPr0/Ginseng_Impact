import type { Chain } from './Fabrik';

/**
 * The Antlered Warden's lash (round 2 of the co-op playtest, 2026-11-21): whip branches burst out of the ground along a
 * lane, rear back, then crack forward down it, a wave running out to the tip. Seconds: when the blow lands (`crack`),
 * how long the swing takes (`swing`), how far the tip lags the root (`lag`), the lean back and the lie down (radians off
 * upright), and how long a whip lies there before it sinks.
 */
export const LASH = { crack: 0.55, swing: 0.2, lag: 0.12, back: -0.35, flat: 1.45, lie: 0.9 };

function angleAt(t: number): number {
  const k = Math.max(0, Math.min(1, (t - (LASH.crack - LASH.swing)) / LASH.swing));
  return LASH.back + (LASH.flat - LASH.back) * k * k;
}

/** Lays chain `c` as a whip `length` long rooted at `root`, `t` s after it burst up, cracking along `dir` (x, z). */
export function whipPose(c: Chain, root: { x: number; y: number; z: number }, dir: { x: number; z: number }, length: number, t: number): void {
  const n = c.bones.length;
  const l = Math.hypot(dir.x, dir.z) || 1;
  const ux = dir.x / l, uz = dir.z / l, seg = length / n;
  c.x[0] = root.x; c.y[0] = root.y; c.z[0] = root.z;
  for (let i = 0; i < n; i++) {
    const a = angleAt(t - (i / n) * LASH.lag);
    const f = Math.sin(a) * seg;
    c.x[i + 1] = c.x[i] + ux * f;
    c.y[i + 1] = c.y[i] + Math.cos(a) * seg;
    c.z[i + 1] = c.z[i] + uz * f;
  }
}
