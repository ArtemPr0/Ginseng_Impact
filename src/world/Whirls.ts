/**
 * The tornadoes and black holes open now, for what the fight does not own: the Sunken City's fish swirl round them
 * (round 2 of the co-op playtest, 2026-11-21). SpellCast writes them each step (its own casts and friends' replays);
 * the fish read them through whirlOffset.
 */
/** Its centre, reach (m), strength 0..1 (fading in and out) and age (s). */
export interface Whirl { x: number; y: number; z: number; r: number; s: number; t: number }

export const WHIRLS: Whirl[] = [];

/** How far past its reach a whirl turns what swims (m). */
const REACH = 8;

/** Where a swimmer at `p` is drawn while the whirls are open: round each funnel (more the longer it is open), in and up. */
export function whirlOffset(p: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
  let x = p.x, y = p.y, z = p.z;
  for (const w of WHIRLS) {
    if (w.s <= 0) continue;
    const dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz);
    if (d > w.r + REACH || d < 1e-6) continue;
    const k = w.s * (1 - d / (w.r + REACH));
    const a = k * (1.2 + w.t * 2.4);
    const r = d * (1 - 0.45 * k);
    const ca = Math.cos(a), sa = Math.sin(a);
    x = w.x + ((dx * ca - dz * sa) / d) * r;
    z = w.z + ((dx * sa + dz * ca) / d) * r;
    y += k * 3;
  }
  return { x, y, z };
}
