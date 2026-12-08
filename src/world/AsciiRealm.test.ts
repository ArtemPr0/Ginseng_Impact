import { describe, expect, it } from 'vitest';
import { ASCII } from '../data/world';
import { MODELS } from '../data/models';
import { STEP_UP } from '../combat/Enemy';
import { ASCII_FALLS, CLIFF, FENCE, asciiCliffs } from './AsciiRealm';

const C = ASCII;
/** A cliff's footprint (axis-aligned: every cliff faces across the gorge or down it). */
const box = (c: { x: number; z: number; scale: number; across: boolean }) => {
  const w = CLIFF.width * CLIFF.height * c.scale / 2, d = CLIFF.depth * CLIFF.height * c.scale / 2;
  return c.across ? { x0: c.x - d, x1: c.x + d, z0: c.z - w, z1: c.z + w } : { x0: c.x - w, x1: c.x + w, z0: c.z - d, z1: c.z + d };
};

describe('the Glyph Gorge (round 9 Df-HyTeOhox)', () => {
  const cliffs = asciiCliffs(() => 0.5);
  const head = cliffs.filter((c) => !c.across).map(box);
  const sides = (s: number) => cliffs.filter((c) => c.across && Math.sign(c.x - C.x) === s).map(box).sort((a, b) => a.z0 - b.z0);

  it('the falls pour off the head wall, not out of the air in front of it', () => {
    const face = Math.max(...head.map((b) => b.z1));
    expect(Math.abs(ASCII_FALLS.z - face)).toBeLessThan(1);
  });

  it('the head wall closes the gorge from side wall to side wall', () => {
    const xs = head.sort((a, b) => a.x0 - b.x0);
    for (let i = 1; i < xs.length; i++) expect(xs[i].x0).toBeLessThanOrEqual(xs[i - 1].x1);
    for (const s of [-1, 1]) {
      const inner = s < 0 ? Math.max(...sides(-1).map((b) => b.x1)) : Math.min(...sides(1).map((b) => b.x0));
      expect(s < 0 ? xs[0].x0 : xs[xs.length - 1].x1).toSatisfy((v: number) => (s < 0 ? v <= inner : v >= inner));
    }
  });

  it('the side walls have no slits between their cliffs', () => {
    for (const s of [-1, 1]) {
      const w = sides(s);
      for (let i = 1; i < w.length; i++) expect(w[i].z0).toBeLessThanOrEqual(w[i - 1].z1);
    }
  });

  it('the church railing is too tall for a mob to step onto, and its panels meet without doubling', () => {
    expect(FENCE.top * MODELS['iron-fence'].height).toBeGreaterThan(STEP_UP);
    const length = MODELS['iron-fence'].height * FENCE.aspect;
    expect(FENCE.step).toBeGreaterThanOrEqual(length - 0.1);
    expect(FENCE.step).toBeLessThanOrEqual(length + 0.05);
  });
});
