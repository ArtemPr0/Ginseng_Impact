import { describe, expect, it } from 'vitest';
import { WHIRLS, whirlOffset } from './Whirls';

describe('fish swirl round a tornado or black hole (round 2 of the co-op playtest, 2026-11-21)', () => {
  it('a fish within reach is turned round the funnel and drawn in; one far off, or with none open, is left be', () => {
    WHIRLS.length = 0;
    const p = { x: 10, y: 2, z: 0 };
    expect(whirlOffset(p)).toEqual(p);
    WHIRLS.push({ x: 0, y: 0, z: 0, r: 9, s: 1, t: 1 });
    const q = whirlOffset(p);
    expect(Math.hypot(q.x, q.z)).toBeLessThan(10);
    expect(Math.abs(q.z)).toBeGreaterThan(0.5);
    expect(q.y).toBeGreaterThan(2);
    expect(whirlOffset({ x: 40, y: 2, z: 0 })).toEqual({ x: 40, y: 2, z: 0 });
    // Fading out, it lets go smoothly.
    WHIRLS[0].s = 0;
    expect(whirlOffset(p)).toEqual(p);
    WHIRLS.length = 0;
  });
});
