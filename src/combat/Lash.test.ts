import { describe, expect, it } from 'vitest';
import { Chain } from './Fabrik';
import { LASH, whipPose } from './Lash';

describe('the Warden\'s whip branch: rears up, then cracks forward along its lane', () => {
  const tip = (c: Chain) => c.x.length - 1;
  it('bursts up nearly upright, leaning back before the crack', () => {
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 12, 6);
    whipPose(c, { x: 0, y: 0, z: 0 }, { x: 1, z: 0 }, 6, LASH.crack * 0.5);
    expect(c.y[tip(c)]).toBeGreaterThan(4.5);
    expect(c.x[tip(c)]).toBeLessThan(0.5);
  });
  it('after the crack its tip lies far down its lane, low over the ground', () => {
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 12, 6);
    whipPose(c, { x: 0, y: 0, z: 0 }, { x: 0, z: 1 }, 6, LASH.crack + 0.4);
    expect(c.z[tip(c)]).toBeGreaterThan(4.5);
    expect(c.y[tip(c)]).toBeLessThan(1.5);
    expect(Math.abs(c.x[tip(c)])).toBeLessThan(1e-6);
  });
  it('the tip lags the root: mid-crack the base is ahead of the tip (a whip, not a stick)', () => {
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 12, 6);
    whipPose(c, { x: 0, y: 0, z: 0 }, { x: 1, z: 0 }, 6, LASH.crack - 0.05);
    const seg = (i: number) => Math.atan2(c.x[i + 1] - c.x[i], c.y[i + 1] - c.y[i]);
    expect(seg(0)).toBeGreaterThan(seg(10));
  });
});
