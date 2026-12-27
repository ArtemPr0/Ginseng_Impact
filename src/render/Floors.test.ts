import { describe, expect, it } from 'vitest';
import { ShaderMaterial } from 'three';
import { PAVING, paveAt, pavedRoad } from './Floors';

// The playtest of 2026-12-27, the fifth look, the burning horde in the text world: "copy exactly how it is on the
// reels i sent you". The reel's street (DhGcxAGzOlX) is a road of long flagstones laid in rows, each a block of dim
// text with a black seam round it, and that is what the eye holds the horde against. Ours was an even lawn: one
// field of letters with nothing in it.
describe('the paved road: long slabs in rows, a dark seam between', () => {
  it('rows of one depth across the road, each row its own slab length within the range', () => {
    for (const z of [0.1, 3.33, 17.2, -4.4, 3046.9]) {
      const a = paveAt(-1000.3, z), b = paveAt(-997.1, z);
      expect(a.row).toBe(Math.floor(z / PAVING.row));
      expect(b.row).toBe(a.row);
      expect(a.len).toBe(b.len);
      expect(a.len).toBeGreaterThanOrEqual(PAVING.len[0]);
      expect(a.len).toBeLessThanOrEqual(PAVING.len[1]);
      // (Longer than deep, every one: flagstones laid across the road, not cobbles.)
      expect(a.len).toBeGreaterThan(PAVING.row * 1.4);
    }
  });
  it('a point is `edge` from its slab\'s rim: the middle of a slab half a row in, a joint none', () => {
    const z = 10 * PAVING.row + PAVING.row / 2;
    let most = 0, least = 9;
    for (let x = -1004; x < -996; x += 0.01) { const e = paveAt(x, z).edge; most = Math.max(most, e); least = Math.min(least, e); }
    expect(most).toBeCloseTo(PAVING.row / 2, 2);
    expect(least).toBeLessThan(0.006);
    expect(paveAt(-1000, 10 * PAVING.row + 0.001).edge).toBeLessThan(0.002);
  });
  it('laid in bond: the joints of one row do not run on into the next (few rows in forty line up)', () => {
    let lined = 0;
    for (let r = 0; r < 40; r++) {
      const z0 = (r + 0.5) * PAVING.row, z1 = (r + 1.5) * PAVING.row;
      // the first joint east of x = -1000 in each row
      const joint = (z: number) => { const c = paveAt(-1000, z).col; let x = -1000; while (paveAt(x, z).col === c) x += 0.005; return x; };
      if (Math.abs(joint(z0) - joint(z1)) < 0.08) lined++;
    }
    expect(lined).toBeLessThan(6);
  });
  it('the seam is wide enough to be a dark cell of text from where the street is watched, and narrow beside a slab', () => {
    expect(PAVING.seam).toBeGreaterThanOrEqual(0.08);
    expect(PAVING.seam).toBeLessThan(PAVING.row / 4);
  });
  it('the road is those slabs drawn: a plane over its length, ragged down both sides, its shader the same numbers', () => {
    const m = pavedRoad(-1000, 3033.75, 3.5, 27.5, 0.01);
    expect(m.position.x).toBe(-1000);
    expect(m.position.z).toBe(3033.75);
    expect(m.position.y).toBeGreaterThan(0.012);
    const f = (m.material as ShaderMaterial).fragmentShader;
    expect(f).toContain(`${PAVING.row.toFixed(3)}`);
    expect(f).toContain(`${PAVING.seam.toFixed(3)}`);
    expect(f).toContain('discard');
  });
});
