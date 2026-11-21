/**
 * Host migration (the playtest of 2026-11-21): when the host leaves a co-op room, the friend with the lowest slot
 * left takes it over under the same code (claims the room's peer id once the signalling server lets go of it), and
 * everyone else, the one who left included, dials that code again.
 */

/** How long a migration keeps trying (claiming the id, or dialling it) before giving up. */
export const MIGRATE_FOR = 60_000;

/** The slot that takes the room over: the lowest one still here besides the host's (0); -1 if nobody is left. */
export function heirOf(members: ReadonlyArray<{ slot: number }>, gone = 0): number {
  let best = -1;
  for (const m of members) if (m.slot !== gone && (best < 0 || m.slot < best)) best = m.slot;
  return best;
}

/** Milliseconds before attempt `n` (0 first): 1 s, 2 s, 4 s, then every 8 s. */
export function retryDelay(n: number): number {
  return Math.min(8000, 1000 * 2 ** Math.max(0, n));
}

/**
 * Whether attempt `n` of a migration claims the room's id (true) or dials it (false). The heir tries both, turn about:
 * the host may not have left at all (it dropped this player and still holds the id), or another friend took it first.
 */
export function claimsRoom(heir: boolean, n: number): boolean {
  return heir && n % 2 === 0;
}
