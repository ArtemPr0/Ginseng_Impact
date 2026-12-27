import { describe, expect, it } from 'vitest';
import { CAUSTIC_BED, causticBedGrid } from './Underwater';

/** Dunes and a fall into the deep past 150 m, as the drowned city's sea bed has them. */
const bed = (x: number, z: number): number => {
  const d = Math.hypot(x + 1000, z);
  return -48 + 1.2 * Math.sin(x * 0.21) * Math.cos(z * 0.17) - Math.max(0, d - 150) * 0.6;
};

describe("the sea bed's caustic light (the playtest of 2026-12-27: \"the floor looks like it's got edges\")", () => {
  const R = 200;
  const g = causticBedGrid(-1000, 0, R, bed);
  const at = (i: number) => ({ x: g.positions[i * 3], y: g.positions[i * 3 + 1], z: g.positions[i * 3 + 2] });
  const count = g.positions.length / 3;

  it('lies on the ground it lights, dunes and all: never under it, at a vertex or between two', () => {
    const s = CAUSTIC_BED.step / 2;
    for (let i = 0; i < count; i += 7) {
      const p = at(i);
      let top = -Infinity;
      for (const dx of [-s, 0, s]) for (const dz of [-s, 0, s]) top = Math.max(top, bed(p.x + dx, p.z + dz));
      expect(p.y, `vertex ${i}`).toBeCloseTo(top + CAUSTIC_BED.lift, 4);
    }
  });

  it('is at full strength over all the land and gone at its own rim: it ends in the murk, not at a line', () => {
    let inner = 0;
    for (let i = 0; i < count; i++) {
      const p = at(i), d = Math.hypot(p.x + 1000, p.z);
      if (d <= R * (1 - CAUSTIC_BED.fade)) { expect(g.fade[i], `at ${d.toFixed(0)} m`).toBe(1); inner++; }
      if (d >= R) expect(g.fade[i], `at ${d.toFixed(0)} m`).toBe(0);
      expect(g.fade[i]).toBeGreaterThanOrEqual(0);
      expect(g.fade[i]).toBeLessThanOrEqual(1);
    }
    expect(inner).toBeGreaterThan(1000);
  });

  it('draws nothing where it has no light: every triangle has a lit corner, and none is left out that has', () => {
    const n = g.n;
    const lit = new Set<number>();
    for (let k = 0; k < g.index.length; k += 3) {
      const tri = [g.index[k], g.index[k + 1], g.index[k + 2]];
      expect(tri.some((v) => g.fade[v] > 0)).toBe(true);
      for (const v of tri) lit.add(v);
    }
    for (let i = 0; i < n * n; i++) if (g.fade[i] > 0) expect(lit.has(i), `lit vertex ${i} is drawn`).toBe(true);
  });

  it('keeps its vertices on the ground\'s own grid lines, so the two surfaces bend together', () => {
    for (let i = 0; i < count; i += 11) {
      const p = at(i);
      expect(Math.abs(p.x / CAUSTIC_BED.step - Math.round(p.x / CAUSTIC_BED.step))).toBeLessThan(1e-6);
      expect(Math.abs(p.z / CAUSTIC_BED.step - Math.round(p.z / CAUSTIC_BED.step))).toBeLessThan(1e-6);
    }
  });
});
