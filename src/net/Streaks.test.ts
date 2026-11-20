import { describe, expect, it } from 'vitest';
import { BOUNTY_AT, MULTI_WINDOW, Streaks, underdog } from './Streaks';

describe('kill callouts', () => {
  it('first blood, then multi-kills inside the window', () => {
    const s = new Streaks();
    expect(s.kill(0, 1, 0).map((c) => c.id)).toEqual(['first-blood']);
    expect(s.kill(0, 2, 1).map((c) => c.id)).toContain('double');
    expect(s.kill(0, 3, 2).map((c) => c.id)).toContain('triple');
    expect(s.kill(0, 1, 3).map((c) => c.id)).toContain('quad');
    // Too slow: no multi.
    const t = new Streaks();
    t.kill(0, 1, 0);
    expect(t.kill(0, 2, MULTI_WINDOW + 0.1).some((c) => c.id === 'double')).toBe(false);
  });

  it('a streak without dying earns a bounty; ending it is a shutdown worth a bonus', () => {
    const s = new Streaks();
    let calls: string[] = [];
    for (let i = 0; i < BOUNTY_AT; i++) calls = s.kill(0, 1 + (i % 2), i * 10).map((c) => c.id);
    expect(calls).toContain('spree');
    expect(s.bounty(0)).toBe(true);
    const end = s.kill(1, 0, 100);
    expect(end.map((c) => c.id)).toContain('shutdown');
    expect(s.bonus(end)).toBe(1);
    expect(s.bounty(0)).toBe(false);
    expect(s.streak(0)).toBe(0);
  });

  it('revenge on whoever killed you last', () => {
    const s = new Streaks();
    s.kill(1, 0, 0);
    expect(s.kill(0, 1, 20).map((c) => c.id)).toContain('revenge');
  });

  it('a death by the world resets the streak and is nobody\'s kill', () => {
    const s = new Streaks();
    s.kill(0, 1, 0);
    s.kill(0, 2, 10);
    expect(s.kill(-1, 0, 20)).toEqual([]);
    expect(s.streak(0)).toBe(0);
  });

  it('the last-placed player far behind the leader is the underdog', () => {
    expect(underdog({ 0: 6, 1: 2, 2: 5 })).toBe(1);
    expect(underdog({ 0: 3, 1: 2 })).toBe(-1);
  });
});
