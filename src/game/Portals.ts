/**
 * Whether stepping into a portal crosses it now: never in a PvP match, never inside the Frog King's dream, and never in
 * a boss fight (the 4-player playtest of 2026-11-22: the Lake Lurker swims over the Sunken City's portal, and a knight
 * chasing him fell through it mid-fight).
 */
export function portalsOpen(s: { bossFight: boolean; versus: boolean; dream: boolean }): boolean {
  return !s.bossFight && !s.versus && !s.dream;
}

/** A boss that shuts portals: alive, angry, and fighting here (never one merely wounded, like the passive moon-snail). */
export function shutsPortals(e: { boss: boolean; aggro: boolean; alive: boolean; here: boolean }): boolean {
  return e.boss && e.aggro && e.alive && e.here;
}

/** How long after this hero's last blow on a boss its portals stay shut (stop fighting to leave). */
export const PORTAL_HOLD = 6;

/** In a boss fight for the portals: an angry boss here (`shut`) that this hero struck within PORTAL_HOLD seconds. */
export function fightingBoss(shut: boolean, sinceBlow: number): boolean {
  return shut && sinceBlow < PORTAL_HOLD;
}
