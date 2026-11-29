import { describe, expect, it } from 'vitest';
import { Chain, coil, fabrik } from './Fabrik';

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

// The playtest of 2026-11-28: "the tentacle should wrap around the character". The last joints of a chain lie on a
// helix round a body; the rest of it bends to reach where the coil begins.
describe('coil (a chain\'s end wound round a body)', () => {
  it('winds the last joints round the axis at the radius, over a turn, rising, with the root fixed', async () => {
    const { Chain, coil } = await import('./Fabrik');
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0.2, z: 0 }, 24, 9);
    const center = { x: 5, y: 3, z: 1 };
    coil(c, center, { from: 14, radius: 0.45, bottom: -0.7, top: 0.5 });
    expect([c.x[0], c.y[0], c.z[0]]).toEqual([0, 0, 0]);
    let angle = 0, prev: number | null = null;
    for (let i = 14; i <= 24; i++) {
      expect(Math.hypot(c.x[i] - center.x, c.z[i] - center.z)).toBeCloseTo(0.45, 2);
      expect(c.y[i]).toBeGreaterThanOrEqual(center.y - 0.71);
      expect(c.y[i]).toBeLessThanOrEqual(center.y + 0.51);
      const a = Math.atan2(c.z[i] - center.z, c.x[i] - center.x);
      if (prev !== null) angle += Math.abs(Math.atan2(Math.sin(a - prev), Math.cos(a - prev)));
      prev = a;
    }
    expect(angle).toBeGreaterThan(Math.PI * 2);
    expect(c.y[24]).toBeGreaterThan(c.y[14]);
    // No joint farther than a bone and a half from the next: the arm stays whole up to the coil.
    for (let i = 0; i < 24; i++) expect(Math.hypot(c.x[i + 1] - c.x[i], c.y[i + 1] - c.y[i], c.z[i + 1] - c.z[i])).toBeLessThan(c.bones[i] * 1.5);
  });

  it('curl: the last joints roll up into a flat spiral that tightens toward the tip', async () => {
    const { Chain, curl } = await import('./Fabrik');
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 24, 9);
    curl(c, 16, 1.2, { x: 0, y: 1, z: 0 });
    // The tip comes back over the arm: rolled up, not straight out.
    expect(c.x[24]).toBeLessThan(c.x[16] + 1.2);
    expect(c.y[24]).toBeGreaterThan(c.y[16]);
    for (let i = 16; i < 24; i++) expect(Math.hypot(c.x[i + 1] - c.x[i], c.y[i + 1] - c.y[i], c.z[i + 1] - c.z[i])).toBeCloseTo(c.bones[i], 1);
  });
});

// Review 2026-11-29: out of the arm's reach the joint before the coil was snapped onto it, one bone stretched metres.
describe('coil out of reach', () => {
  it('never stretches a bone: the arm reaches out straight toward whom it cannot wind round', () => {
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 32, 13);
    coil(c, { x: 20, y: 0, z: 0 }, { radius: 0.42, bottom: -0.5, top: 0.5, from: 18 });
    for (let i = 0; i < 32; i++) {
      const l = Math.hypot(c.x[i + 1] - c.x[i], c.y[i + 1] - c.y[i], c.z[i + 1] - c.z[i]);
      expect(l).toBeLessThan(c.bones[i] * 1.05);
    }
    expect(c.x[32]).toBeGreaterThan(12);
  });
});
