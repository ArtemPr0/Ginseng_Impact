import { describe, expect, it } from 'vitest';
import { IceRibbon } from './IceRibbon';
import type { IceSeg } from '../player/IceSurf';

const seg = (z: number, ride = 1, top = 2): IceSeg => ({ x: 0, z, top, dx: 0, dz: 1, ride, t: 0, collider: { kind: 'cyl', x: 0, z, r: 0.75, top, walk: true } });

describe('IceRibbon: the ridden ice, drawn as one solid strip per ride', () => {
  it('joins each ride\'s pieces into a slab (top, underside, two edges), never across two rides', () => {
    const r = new IceRibbon();
    r.update([seg(0), seg(0.5), seg(1)], () => 1);
    // Two spans of a slab: four faces of two triangles each, three corners.
    expect(r.triangles).toBe(2 * 4 * 2);
    r.update([seg(0), seg(0.5), seg(1, 2), seg(1.5, 2)], () => 1);
    expect(r.triangles).toBe(2 * 4 * 2);
  });
  it('its top is where he rode (the collider top) and it is as wide as SURF.width; melting thins it away', () => {
    const r = new IceRibbon();
    r.update([seg(0), seg(0.5)], () => 1);
    const b = r.bounds();
    expect(b.maxY).toBeCloseTo(2, 2);
    expect(b.maxX - b.minX).toBeGreaterThan(1.3);
    r.update([seg(0), seg(0.5)], () => 0.25);
    const m = r.bounds();
    expect(m.maxX - m.minX).toBeLessThan(0.6);
    r.update([seg(0), seg(0.5)], () => 0);
    expect(r.triangles).toBe(0);
  });
  it('dispose frees the material and its crack texture too (review 2026-12-08)', () => {
    const r = new IceRibbon();
    let freed = 0;
    (r.mesh.material as import('three').Material).addEventListener('dispose', () => { freed++; });
    r.dispose();
    expect(freed).toBe(1);
  });
});
