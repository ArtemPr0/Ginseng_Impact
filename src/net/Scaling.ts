/** Co-op difficulty: every friend who joins makes the mobs tougher (bosses more so), and kills are shared nearby. */
export const coopHpScale = (players: number, boss: boolean): number => 1 + (boss ? 0.8 : 0.6) * Math.max(0, players - 1);

/** Within this far of a kill, a player shares its XP and gets their own loot roll. */
export const SHARE_RANGE = 60;
export const shareXp = (distance: number): boolean => distance <= SHARE_RANGE;
