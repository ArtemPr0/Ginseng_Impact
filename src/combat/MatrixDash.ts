/**
 * The dokkaebi's Matrix power (ztryfu, DgDis3ozpku): the hero's world tears into green text and the vampire dashes
 * through it, three blinks round the hero leaving afterimages, each ending in a cut. This picks where it lands.
 */
export const MATRIX = {
  /** Metres from the hero to each landing. */
  ring: 3,
  /** Seconds between dashes (the cut lands 0.25 s after each). */
  step: 0.6,
  /** How long the hero sees in green text (it outlasts the dance). */
  vision: 2.6,
  /** The clip each landing plays, timed to its cut (the dokkaebi's right-hand sword slash). */
  swing: 'attack',
} as const;

/** Three landings round `target`: a side, the other side, then behind (away from `from`). Blocked spots are skipped. */
export function matrixDashes(target: { x: number; z: number }, from: { x: number; z: number }, blocked: (x: number, z: number) => boolean): Array<{ x: number; z: number }> {
  const back = Math.atan2(target.z - from.z, target.x - from.x);
  const wanted = [back + Math.PI * 0.6, back - Math.PI * 0.6, back];
  const out: Array<{ x: number; z: number }> = [];
  for (const a of wanted) {
    // (Nudged round the ring a little at a time until an open spot turns up.)
    for (const n of [0, 0.3, -0.3, 0.6, -0.6]) {
      const x = target.x + Math.cos(a + n) * MATRIX.ring, z = target.z + Math.sin(a + n) * MATRIX.ring;
      if (!blocked(x, z)) { out.push({ x, z }); break; }
    }
  }
  return out;
}

/** A landing picked round the hero at `castAt`, moved to keep its place round them now they stand at `now`. */
export function followHero(spot: { x: number; z: number }, castAt: { x: number; z: number }, now: { x: number; z: number }): { x: number; z: number } {
  return { x: spot.x - castAt.x + now.x, z: spot.z - castAt.z + now.z };
}
