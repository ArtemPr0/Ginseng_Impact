/**
 * The hero held in Big Gerald's coil (the playtest of 2026-11-28: "the tentacle should wrap around the character"):
 * they struggle in it, legs kicking against each other, the free (right) arm flailing up, the other pressed down on
 * the coil, the back arching and the head thrashing. Radians for Rig's turns (FORWARD for the arms: right negative is
 * up, left negative is in; LATERAL for the legs and spine; UP for the head), eased in over the first half second.
 */
export interface SqueezeTurns { lLeg: number; rLeg: number; rArm: number; lArm: number; spine: number; head: number }

export function squeezeTurns(t: number): SqueezeTurns {
  const k = Math.min(1, t / 0.5) ** 2;
  const kick = Math.sin(t * 9.5);
  return {
    lLeg: 0.45 * kick * k,
    rLeg: -0.45 * kick * k,
    rArm: (-0.9 + 0.35 * Math.sin(t * 6.3)) * k,
    lArm: (-0.35 - 0.1 * Math.sin(t * 4.1)) * k - 1e-3,
    spine: (-0.18 - 0.06 * Math.sin(t * 3.2)) * k,
    head: 0.35 * Math.sin(t * 2.7) * k,
  };
}
