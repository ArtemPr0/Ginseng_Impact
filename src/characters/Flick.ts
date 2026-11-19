/**
 * Sir Aldric's cup-hand flick (playtest 2026-11-19: "when we click to throw the wall the character should move his hand
 * that's holding the cup slightly forward ... a smooth little gesture that looks effortless ... and it spills a little"):
 * the left arm eases a little way toward where the wall flies, holds a beat and settles back, the cup tipping forward
 * with it and a few drops of moonsap flung over the rim as the hand snaps out. Pure timing; Rig.animateCup poses it.
 */
export const FLICK = {
  /** Seconds to full reach (eased in and out). */
  out: 0.28,
  /** Held at full reach until this many seconds. */
  hold: 0.4,
  /** Back at rest by this many seconds. */
  seconds: 1.0,
  /** How far the hand travels toward the throw at full reach (m): a hand's breadth or two, not a punch. */
  reach: 0.15,
  /** And how far it lifts as it goes (m). */
  lift: 0.03,
  /** How far the cup tips forward at full reach (radians from upright). */
  tilt: 0.5,
  /** The drops flung over the rim, spread over this window of the flick (seconds). */
  spill: [0.14, 0.34] as const,
  drops: 7,
} as const;

const smooth = (x: number): number => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

/** How far into its reach the flick is `t` seconds after the throw (0 at rest, 1 at full reach). */
export function flickWeight(t: number): number {
  if (t <= 0 || t >= FLICK.seconds) return 0;
  if (t < FLICK.out) return smooth(t / FLICK.out);
  if (t < FLICK.hold) return 1;
  return 1 - smooth((t - FLICK.hold) / (FLICK.seconds - FLICK.hold));
}

/** How many drops spill over the rim between `t0` and `t1` seconds into the flick (they add up to FLICK.drops). */
export function flickSpill(t0: number, t1: number): number {
  const [a, b] = FLICK.spill;
  const n = (t: number) => Math.floor(Math.min(1, Math.max(0, (t - a) / (b - a))) * FLICK.drops + 1e-9);
  return Math.max(0, n(t1) - n(t0));
}
