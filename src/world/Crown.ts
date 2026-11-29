/**
 * The lost crown's fit (playtest 2026-11-18, round 4: "too big for the skeleton and for the player's head ... make it
 * smaller and align it to the head"). Heads measured headless: the keeper's skull 0.32 m across at its crown, Sir
 * Aldric's and Wren's about the same; Orlan's hat cone is that wide 1.40 m over his feet, just above the brim.
 */
export const CROWN = {
  /** Across its rim (m). */
  width: 0.34,
  /** How far the rim sits under the top of the head (m). */
  sink: 0.07,
  /** Where it rests on Orlan's hat cone, over his feet (m; his model has no head bone). */
  hatRest: 1.4,
} as const;

/** The 'giant-crown' model's height when it is CROWN.width across (measured headless: 0.649 m wide at 0.4 m tall). */
export const CROWN_HEIGHT = (0.4 * CROWN.width) / 0.649;

/** The crown's base for a head whose top is at `top` (world y). */
export function crownBase(top: number): number {
  return top - CROWN.sink;
}

type V3 = readonly [number, number, number] | number[];

/** How far the furthest of `points` reaches from `origin` along the unit axis `up` (a skull's top over its head joint). */
export function skullTopAlong(points: readonly V3[], origin: V3, up: V3): number {
  let best = -Infinity;
  for (const p of points) best = Math.max(best, (p[0] - origin[0]) * up[0] + (p[1] - origin[1]) * up[1] + (p[2] - origin[2]) * up[2]);
  return best;
}

/**
 * Where a crown sits on a head (the playtest of 2026-11-28): from the head joint `head`, along the head's own axis
 * `axis` (any length), the skull's top `top` metres out, the rim CROWN.sink under it; `up` is the crown's up, so it
 * tilts as the head nods or bows.
 */
export function crownPose(head: V3, axis: V3, top: number): { pos: [number, number, number]; up: [number, number, number] } {
  const l = Math.hypot(axis[0], axis[1], axis[2]) || 1;
  const up: [number, number, number] = [axis[0] / l, axis[1] / l, axis[2] / l];
  const d = top - CROWN.sink;
  return { pos: [head[0] + up[0] * d, head[1] + up[1] * d, head[2] + up[2] * d], up };
}
