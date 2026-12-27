// A thrown body strikes on every frame of its way through what it broke into (CarrySystem.punch). Online each strike
// is a message to every other player, who strikes and sweeps there too: through a house some twenty of them, boring
// through the crowned head a hundred and fifty. They are sent a step of its way apart instead: the holes a body makes
// are wider than that, so the other players' hole is the same one.

/** One strike in every `step` metres of a body's way is sent; in the same place, one again after `gap` seconds. */
export const IMPACT_PACE = { step: 0.5, gap: 0.4 } as const;

/** The last strike sent: where, and when (seconds). */
export interface ImpactMark { x: number; y: number; z: number; at: number }

/** Whether a strike at (x, y, z) at `now` seconds is to be sent, after `last`. */
export function impactDue(last: ImpactMark | null, x: number, y: number, z: number, now: number): boolean {
  if (!last || now - last.at > IMPACT_PACE.gap) return true;
  return Math.hypot(x - last.x, y - last.y, z - last.z) >= IMPACT_PACE.step - 1e-9;
}
