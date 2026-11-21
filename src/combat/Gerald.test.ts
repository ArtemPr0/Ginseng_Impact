import { describe, expect, it } from 'vitest';
import { bossPhase, HOLD, holdAt, RESCUE_HITS, Seize, throwDir } from './Gerald';

describe('Big Gerald reborn (round 2 of the co-op playtest, 2026-11-21)', () => {
  it('fights in three phases by his health: slams, then ink and the floor, then enraged', () => {
    expect(bossPhase(1)).toBe(1);
    expect(bossPhase(0.7)).toBe(1);
    expect(bossPhase(0.5)).toBe(2);
    expect(bossPhase(0.2)).toBe(3);
  });
  it('a seized hero is lifted to his swing, swung round him, and the hold ends in a throw', () => {
    const g = { x: 0, y: 0, z: 0 };
    const start = { x: 8, y: 0, z: 0 };
    const a = holdAt(g, start, 0);
    expect(a.x).toBeCloseTo(8, 5);
    const b = holdAt(g, start, HOLD.lift);
    expect(b.y).toBeCloseTo(HOLD.height, 5);
    expect(Math.hypot(b.x, b.z)).toBeCloseTo(HOLD.radius, 5);
    const c = holdAt(g, start, HOLD.lift + HOLD.swing * 0.4);
    expect(Math.hypot(c.x, c.z)).toBeCloseTo(HOLD.radius, 5);
    expect(Math.abs(Math.atan2(c.z, c.x) - Math.atan2(b.z, b.x))).toBeGreaterThan(0.5);
  });
  it('the throw goes on along the swing; enraged, at the church', () => {
    const g = { x: 0, y: 0, z: 0 };
    const at = { x: 6, y: 7, z: 0 };
    const [sx, sz] = throwDir(g, at, 1, { x: 50, z: 50 });
    expect(Math.abs(sx)).toBeLessThan(0.2);
    expect(Math.abs(sz)).toBeCloseTo(1, 1);
    const [cx, cz] = throwDir(g, at, 3, { x: 6, z: 40 });
    expect(cx).toBeCloseTo(0, 5);
    expect(cz).toBeCloseTo(1, 5);
  });
  it('three blows on the arm holding someone make it let go, and the arm is stunned a while', () => {
    const s = new Seize();
    s.grab(0);
    for (let i = 1; i < RESCUE_HITS; i++) expect(s.armHit()).toBe(false);
    expect(s.armHit()).toBe(true);
    expect(s.held).toBe(false);
    expect(s.canGrab()).toBe(false);
    s.update(10);
    expect(s.canGrab()).toBe(true);
  });
});
