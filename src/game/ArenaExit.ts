/**
 * Where a player belongs in the world when the game asks from inside an arena-only realm (the Pit): the save, and the
 * way out when co-op starts (the playtest of 2026-11-21).
 */
import { ARENA_ONLY_ZONES } from '../data/arenas';

export interface Spot { zone: string; x: number; y: number; z: number; yaw: number }

/** `here` unless it is in an arena-only realm; then the last world spot (`last`), or `spawn` if there was none. */
export function worldSpot(here: Spot, last: Spot | null, spawn: Spot): Spot {
  if (!ARENA_ONLY_ZONES.has(here.zone)) return here;
  return last ?? spawn;
}
