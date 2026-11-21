import { describe, expect, it } from 'vitest';
import { LEAN_QUARTER } from '../data/world';
import { SNOW_GATE } from '../data/sculpts';
import { CHAPEL_DOOR } from './Interiors';

/** Where a point stands against the chapel: metres out along the way it faces (to the gate), and to its side. */
function rel(p: { x: number; z: number }) {
  const c = LEAN_QUARTER.chapel;
  const len = Math.hypot(SNOW_GATE.x - c.x, SNOW_GATE.z - c.z);
  const f = { x: (SNOW_GATE.x - c.x) / len, z: (SNOW_GATE.z - c.z) / len };
  return { out: (p.x - c.x) * f.x + (p.z - c.z) * f.z, side: (p.x - c.x) * -f.z + (p.z - c.z) * f.x };
}

describe('the crypt\'s door is the chapel\'s archway (the playtest of 2026-11-21: "press F" stood away from it)', () => {
  // Measured headless (horizontal rays across the chapel's front, scripts/perf/play/_v142-chapel.js): the opening runs
  // side -1.45..-0.25, its jambs 0.2-1.5 m out, the ground in front of it walkable from 1.5 m out (28.3).
  it('stands just in front of the opening, in line with it', () => {
    const r = rel(CHAPEL_DOOR);
    expect(r.out).toBeGreaterThanOrEqual(1.5);
    expect(r.out).toBeLessThanOrEqual(2.5);
    expect(r.side).toBeGreaterThan(-1.45);
    expect(r.side).toBeLessThan(-0.25);
  });
});
