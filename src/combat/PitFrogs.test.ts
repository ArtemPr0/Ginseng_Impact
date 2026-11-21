import { describe, expect, it } from 'vitest';
import { ARENAS } from '../data/arenas';
import { ENEMY_DEFS } from '../data/enemies';
import { canHandGrab, canLift } from './Carry';
import { FROG_BACK, frogSpots, frogStep } from './PitFrogs';

describe('the Pit\'s frogs to grab and throw (round 2 of the co-op playtest, 2026-11-21)', () => {
  it('five frogs sit inside the ring, apart from each other, the same on every screen', () => {
    const a = ARENAS.pit;
    const s = frogSpots(a);
    expect(s.length).toBe(5);
    for (const p of s) expect(Math.hypot(p.x - a.x, p.z - a.z)).toBeLessThan(a.r - 2);
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) expect(Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z)).toBeGreaterThan(3);
    expect(frogSpots(a)).toEqual(s);
  });
  it('a frog never fights, and both Aldric\'s hand and Orlan\'s mind can take it', () => {
    const d = ENEMY_DEFS['pit-frog'];
    expect(d.passive).toBe(true);
    expect(d.atk).toBe(0);
    expect(canHandGrab(d)).toBe(true);
    expect(canLift(d)).toBe(true);
    // (Its leash never snaps a thrown frog back: it lies where it landed until it hops home, the same on every screen.)
    expect(d.leash ?? 0).toBeGreaterThan(20);
  });
  it('thrown and landed away from its spot, it hops home after a while; held or flying, it waits', () => {
    const f = { away: 0 };
    expect(frogStep(f, 1, { held: false, flying: false, off: 6 })).toBe(false);
    expect(frogStep(f, FROG_BACK, { held: false, flying: false, off: 6 })).toBe(true);
    expect(f.away).toBe(0);
    expect(frogStep(f, 10, { held: true, flying: false, off: 6 })).toBe(false);
    expect(frogStep(f, 10, { held: false, flying: true, off: 6 })).toBe(false);
    expect(frogStep(f, 10, { held: false, flying: false, off: 1 })).toBe(false);
  });
});
