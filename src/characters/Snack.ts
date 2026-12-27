/**
 * Wren's snack, moment by moment (Rig.animateSnack poses his arm and the mushroom from it).
 *
 * The playtest of 2026-12-26, the third: "the archer should have the mushroom in his hand and eat it (instead of
 * putting his hand in the bag)". He used to fumble in the pouch on his hip for the first second, his hand empty and
 * low: in a wide view that was all that showed. Now the mushroom is in his fingers as the hand comes up; he holds it
 * before his chest a beat, lifts it to his mouth, and bites it down.
 */
const smooth = (x: number): number => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

export const SNACK = {
  /** The whole snack (s). */
  len: 3.0,
  /** The mushroom shows from here (the hand has just begun to move) until it is eaten. */
  show: 0.1, gone: 2.3,
  /** Held before his chest, then up to his mouth over this. */
  lift: [0.8, 1.3] as const,
  /** Chewing, the mushroom bitten down. */
  chew: [1.35, 2.45] as const,
  /** Where his hand and elbow hold it before his chest (his body's frame, metres: across, up from his feet, forward). */
  held: [-0.15, 1.2, 0.27] as const, heldElbow: [-0.31, 1.06, 0.03] as const,
} as const;

/**
 * How much of his right arm is its own easy hang, `t` s into a snack (null: no snack): all that the snack does not
 * hold (snackPose's `w`), so the two are always the whole arm and the hang is whole again as the snack ends.
 */
export function snackRest(t: number | null): number {
  return t === null ? 1 : 1 - snackPose(t).w;
}

export function snackPose(t: number): { w: number; up: number; shown: boolean; left: number; chew: number; done: boolean } {
  const w = Math.max(0, Math.min(1, t / 0.4) * Math.min(1, (SNACK.len - t) / 0.5));
  const up = smooth((t - SNACK.lift[0]) / (SNACK.lift[1] - SNACK.lift[0]));
  const chewing = t > SNACK.chew[0] && t < SNACK.chew[1];
  return {
    w, up,
    shown: t >= SNACK.show && t < SNACK.gone,
    left: t < SNACK.chew[0] ? 1 : Math.max(0.25, 1 - (t - SNACK.chew[0]) / 0.75),
    chew: chewing ? Math.sin((t - SNACK.chew[0]) * 16) : 0,
    done: t > SNACK.len,
  };
}
