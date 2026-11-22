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
