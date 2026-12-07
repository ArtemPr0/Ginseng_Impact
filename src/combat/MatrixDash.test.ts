import { describe, expect, it } from 'vitest';
import { MATRIX, matrixDashes } from './MatrixDash';

describe("the dokkaebi's Matrix dash (DgDis3ozpku)", () => {
  const free = () => false;
  it('three dashes round the hero, each a step away, on three different sides', () => {
    const d = matrixDashes({ x: 10, z: 5 }, { x: 0, z: 5 }, free);
    expect(d).toHaveLength(3);
    for (const p of d) expect(Math.hypot(p.x - 10, p.z - 5)).toBeCloseTo(MATRIX.ring, 5);
    const ang = d.map((p) => Math.atan2(p.z - 5, p.x - 10));
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
      const gap = Math.abs(Math.atan2(Math.sin(ang[i] - ang[j]), Math.cos(ang[i] - ang[j])));
      expect(gap).toBeGreaterThan(Math.PI / 2);
    }
  });
  it('the last dash lands behind the hero, on the far side from where it started', () => {
    const d = matrixDashes({ x: 10, z: 5 }, { x: 0, z: 5 }, free);
    expect(d[2].x).toBeGreaterThan(10);
  });
  it('never dashes into a wall: a blocked side is skipped for an open one', () => {
    const d = matrixDashes({ x: 0, z: 0 }, { x: -10, z: 0 }, (x) => x > 1);
    expect(d.length).toBeGreaterThan(0);
    for (const p of d) expect(p.x).toBeLessThanOrEqual(1);
  });
  it('the vision lasts the whole dance', () => {
    expect(MATRIX.vision).toBeGreaterThan(MATRIX.step * 3);
  });
});

describe('the dashes follow the hero', () => {
  it('a landing picked round where the hero stood moves with them when they step away', async () => {
    const { followHero } = await import('./MatrixDash');
    const p = followHero({ x: 13, z: 5 }, { x: 10, z: 5 }, { x: 14, z: 8 });
    expect(p).toEqual({ x: 17, z: 8 });
  });
});
