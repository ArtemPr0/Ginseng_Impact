import { describe, expect, it } from 'vitest';
import { BOSS_HOLD, BossRoster, MAX_BOSS_BARS } from './BossRoster';

describe('BossRoster (the playtest of 2026-11-25: two bosses at once, bars flicking between them)', () => {
  it('shows every boss in the fight, in the order they were met, whichever comes first in the list', () => {
    const r = new BossRoster<string>();
    expect(r.update(['troll'], 0.1, () => true)).toEqual(['troll']);
    expect(r.update(['beast', 'troll'], 0.1, () => true)).toEqual(['troll', 'beast']);
    expect(r.update(['beast', 'troll'], 0.1, () => true)).toEqual(['troll', 'beast']);
  });

  it('holds a bar through a moment out of the fight (a boss turning home, a step past its leash), no blinking', () => {
    const r = new BossRoster<string>();
    r.update(['troll', 'beast'], 0.1, () => true);
    for (let i = 0; i < 10; i++) {
      expect(r.update(i % 2 ? ['beast'] : ['troll'], 0.1, () => true)).toEqual(['troll', 'beast']);
    }
  });

  it('lets a bar go BOSS_HOLD after its boss leaves the fight, and at once when it dies', () => {
    const r = new BossRoster<string>();
    r.update(['troll', 'beast'], 0.1, () => true);
    let shown: string[] = [];
    for (let t = 0; t < BOSS_HOLD + 0.2; t += 0.1) shown = r.update(['beast'], 0.1, () => true);
    expect(shown).toEqual(['beast']);
    expect(r.update([], 0.1, (b) => b !== 'beast')).toEqual([]);
  });

  it('keeps every boss in the fight (the card shows the first MAX_BOSS_BARS, every one keeps its tag: review of 2026-11-25)', () => {
    const r = new BossRoster<number>();
    expect(r.update([1, 2, 3, 4, 5], 0.1, () => true)).toEqual([1, 2, 3, 4, 5]);
    expect(MAX_BOSS_BARS).toBe(3);
  });
});
