/**
 * When the fog sets a falling hero back on the last solid ground they stood on: only over the void, never for a real
 * drop onto land below (the playtest of 2026-11-21: jumping off a mountain put you back on its top).
 */
import type { Mode } from './CharacterController';

/** Metres fallen below the last safe stand, over the void, before the fog takes you back. */
export const FALL_RECOVER = 24;

export interface FallState {
  y: number;
  mode: Mode;
  /** The highest surface under the hero (terrain, realm floor or collider); at or under `abyss` when there is none. */
  under: number;
  /** Height of the last solid ground they stood on. */
  safeY: number;
  /** Below this there is nothing: the void's line. */
  abyss: number;
}

export function needsRecover(s: FallState): boolean {
  if (s.y < s.abyss) return true;
  if (s.mode === 'fly' || s.under > s.abyss) return false;
  return s.y < s.safeY - FALL_RECOVER;
}
