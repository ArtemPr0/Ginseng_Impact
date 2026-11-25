/** How long a boss's bar stays after it leaves the fight (turns home, steps past its leash) (seconds). */
export const BOSS_HOLD = 2;
/** Boss bars on the card at once (each boss in the fight keeps its tag over its head). */
export const MAX_BOSS_BARS = 3;

/**
 * The bosses this screen's fight shows bars for (the playtest of 2026-11-25: near two bosses, the one bar flicked
 * between them and the other boss had none). Each boss in the fight gets its own bar, in the order they were met, and
 * keeps it for BOSS_HOLD after it leaves the fight, so a boss stepping out and back in for a moment does not blink.
 */
export class BossRoster<T> {
  private readonly slots: { boss: T; left: number }[] = [];

  /** `fighting`: the bosses in the fight this step; `keep`: false drops a bar at once (its boss died or is gone). */
  update(fighting: readonly T[], dt: number, keep: (boss: T) => boolean): T[] {
    for (let i = this.slots.length - 1; i >= 0; i--) {
      const s = this.slots[i];
      s.left = fighting.includes(s.boss) ? BOSS_HOLD : s.left - dt;
      if (s.left <= 0 || !keep(s.boss)) this.slots.splice(i, 1);
    }
    for (const boss of fighting) if (keep(boss) && !this.slots.some((s) => s.boss === boss)) this.slots.push({ boss, left: BOSS_HOLD });
    return this.slots.map((s) => s.boss);
  }
}
