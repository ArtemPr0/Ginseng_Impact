/**
 * The Pit's frogs (round 2 of the co-op playtest, 2026-11-21): five little frogs sit about the ring in a PvP match, to
 * grab (Sir Aldric's G) or lift (Orlan's mind) and throw at a rival; a thrown frog that hits them is a PvP hit like any
 * thrown body. Each screen keeps its own (the same spots everywhere, never in the snapshots); a thrown one hops home.
 */

/** Seconds a frog lies where it landed before it hops home. */
export const FROG_BACK = 4;
/** How many sit in the ring. */
export const FROGS = 5;

/** Where the frogs sit in arena `a`: a ring half way out, turned off the players' spawns. */
export function frogSpots(a: { x: number; z: number; r: number }): Array<{ x: number; z: number }> {
  const r = a.r * 0.45;
  return Array.from({ length: FROGS }, (_v, i) => {
    const t = 0.3 + (i / FROGS) * Math.PI * 2;
    return { x: a.x + Math.cos(t) * r, z: a.z + Math.sin(t) * r };
  });
}

/** One step of a frog's wait: true the step it should hop home (thrown, landed, `off` metres from its spot). */
export function frogStep(f: { away: number }, dt: number, now: { held: boolean; flying: boolean; off: number }): boolean {
  if (now.held || now.flying || now.off < 3) { f.away = 0; return false; }
  f.away += dt;
  if (f.away < FROG_BACK) return false;
  f.away = 0;
  return true;
}
