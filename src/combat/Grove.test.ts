import { describe, expect, it } from 'vitest';
import { groveToss } from './Grove';

describe('the grove\'s toss (round 2 of the co-op playtest, 2026-11-21)', () => {
  it('throws the hero off the trunk, away from its middle', () => {
    const [dx, dz] = groveToss({ x: 11, z: 10 }, { x: 10, z: 10 }, { x: 0, z: 0 });
    expect(dx).toBeCloseTo(1, 5);
    expect(dz).toBeCloseTo(0, 5);
  });
  it('right over the trunk, away from the Warden: never straight up onto the tree', () => {
    const [dx, dz] = groveToss({ x: 10, z: 10 }, { x: 10, z: 10 }, { x: 10, z: 0 });
    expect(Math.hypot(dx, dz)).toBeCloseTo(1, 5);
    expect(dz).toBeCloseTo(1, 5);
  });
});

describe('a grove tree turns solid only once nobody stands where it grew', () => {
  it('not while the hero or a companion is on its spot; once they are clear', async () => {
    const { groveClear, GROVE_TRUNK } = await import('./Grove');
    const tree = { x: 0, z: 0 };
    expect(groveClear(tree, { x: 0.2, z: 0 }, [])).toBe(false);
    expect(groveClear(tree, { x: 5, z: 0 }, [{ pos: { x: GROVE_TRUNK, z: 0 }, hp: 10 }])).toBe(false);
    expect(groveClear(tree, { x: 5, z: 0 }, [{ pos: { x: 0, z: 0 }, hp: 0 }])).toBe(true);
    expect(groveClear(tree, { x: 2, z: 0 }, [])).toBe(true);
  });
});
