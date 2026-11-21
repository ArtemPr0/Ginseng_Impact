import { describe, expect, it } from 'vitest';
import { Chain, fabrik } from './Fabrik';

const len = (c: Chain, i: number) => Math.hypot(c.x[i + 1] - c.x[i], c.y[i + 1] - c.y[i], c.z[i + 1] - c.z[i]);

describe('FABRIK (Big Gerald\'s tentacles, the Warden\'s whip; round 2 of the co-op playtest, 2026-11-21)', () => {
  it('a 12-bone chain reaches a target within its length, root fixed, every bone its own length', () => {
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 12, 9);
    fabrik(c, { x: 3, y: 4, z: 2 });
    const n = c.x.length - 1;
    expect(Math.hypot(c.x[n] - 3, c.y[n] - 4, c.z[n] - 2)).toBeLessThan(0.01);
    expect(c.x[0]).toBe(0); expect(c.y[0]).toBe(0); expect(c.z[0]).toBe(0);
    for (let i = 0; i < n; i++) expect(len(c, i)).toBeCloseTo(0.75, 4);
  });
  it('out of reach, it stretches straight toward the target', () => {
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 12, 9);
    fabrik(c, { x: 0, y: 30, z: 0 });
    const n = c.x.length - 1;
    expect(c.y[n]).toBeCloseTo(9, 3);
    expect(Math.abs(c.x[n])).toBeLessThan(1e-6);
  });
});
