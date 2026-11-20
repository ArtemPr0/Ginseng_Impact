import { describe, expect, it } from 'vitest';
import { ArenaRank, MAX_RANK, matchXp, rankOf, tierOf, unlocksAt } from './ArenaRank';
import { coopHpScale, shareXp } from './Scaling';
import { PVP, pvpDamage } from './PvpTuning';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe('arena rank', () => {
  it('climbs with XP, slower the higher it gets, up to the top rank', () => {
    expect(rankOf(0)).toBe(1);
    const r5 = rankOf(5000), r10 = rankOf(10000);
    expect(r10).toBeGreaterThan(r5);
    expect(r10 - r5).toBeLessThan(r5);
    expect(rankOf(1e12)).toBe(MAX_RANK);
    expect(tierOf(1)).toBe('Moth');
    expect(tierOf(MAX_RANK)).toBe('Moon');
  });

  it('pays for winning, kills and awards, double for the first win of the day', () => {
    const base = matchXp({ won: false, kills: 0, assists: 0, awards: 0, firstWinToday: false });
    const win = matchXp({ won: true, kills: 4, assists: 1, awards: 1, firstWinToday: false });
    const first = matchXp({ won: true, kills: 4, assists: 1, awards: 1, firstWinToday: true });
    expect(base).toBeGreaterThan(0);
    expect(win).toBeGreaterThan(base + 100);
    expect(first).toBe(win * 2);
  });

  it('remembers itself, reports rank-ups with what they unlocked, and knows today\'s first win', () => {
    const store = mem();
    const a = new ArenaRank(store, () => new Date('2026-11-20T10:00:00Z'));
    expect(a.firstWinToday).toBe(true);
    const out = a.record({ won: true, kills: 30, assists: 5, awards: 3, mode: 'ffa' });
    expect(out.rankAfter).toBeGreaterThan(out.rankBefore);
    expect(out.unlocked.length).toBeGreaterThan(0);
    expect(a.firstWinToday).toBe(false);
    const b = new ArenaRank(store, () => new Date('2026-11-20T18:00:00Z'));
    expect(b.xp).toBe(a.xp);
    expect(b.history.length).toBe(1);
    expect(b.firstWinToday).toBe(false);
    const c = new ArenaRank(store, () => new Date('2026-11-21T08:00:00Z'));
    expect(c.firstWinToday).toBe(true);
    expect(unlocksAt(2).length + unlocksAt(3).length).toBeGreaterThan(0);
  });

  it('survives storage that is broken or holds junk', () => {
    const broken = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    const a = new ArenaRank(broken, () => new Date());
    expect(a.rank).toBe(1);
    a.record({ won: false, kills: 0, assists: 0, awards: 0, mode: 'duo' });
    const junk = mem();
    junk.setItem('ginseng.arena.v1', '{not json');
    expect(new ArenaRank(junk, () => new Date()).xp).toBe(0);
  });
});

describe('co-op scaling and PvP tuning', () => {
  it('mobs get tougher with each friend; bosses more', () => {
    expect(coopHpScale(1, false)).toBe(1);
    expect(coopHpScale(4, false)).toBeCloseTo(2.8, 6);
    expect(coopHpScale(4, true)).toBeGreaterThan(coopHpScale(4, false));
    expect(shareXp(30)).toBe(true);
    expect(shareXp(90)).toBe(false);
  });

  it('no hit takes more than a share of a player\'s health', () => {
    expect(pvpDamage(5000, 1000, 'fireball')).toBe(Math.round(1000 * PVP.cap));
    expect(pvpDamage(100, 1000, 'fireball')).toBe(Math.round(100 * PVP.scale));
    expect(pvpDamage(0, 1000, 'x')).toBe(0);
  });
});
