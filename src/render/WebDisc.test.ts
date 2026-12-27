import { describe, expect, it } from 'vitest';
import { LineSegments, Mesh, type BufferGeometry, type MeshBasicMaterial } from 'three';
import { WEB, silkWidth, webDisc, webStrands } from './WebDisc';

// The playtest of 2026-12-27: "the spider house boss ... should throw spider webs at the same time as we throw the sun
// at him". It did, and they could not be seen: the silk was drawn as lines one pixel wide, which on a sharp screen (or
// in a take drawn at twice its size) is a hair, at thirty metres nothing.
describe('a spun web: spokes and rings of silk that can be seen from across a graveyard', () => {
  it('its strands: spokes out from the middle and sagging rings between them, none past its rim', () => {
    const r = 1.4, s = webStrands(r);
    expect(s.length).toBe(WEB.spokes + WEB.rings.length * WEB.spokes * 2);
    for (let i = 0; i < WEB.spokes; i++) {
      expect(Math.hypot(s[i][0], s[i][1])).toBe(0);
      expect(Math.hypot(s[i][2], s[i][3])).toBeCloseTo(r, 9);
    }
    for (const [x0, y0, x1, y1] of s) {
      expect(Math.hypot(x0, y0)).toBeLessThanOrEqual(r + 1e-9);
      expect(Math.hypot(x1, y1)).toBeLessThanOrEqual(r + 1e-9);
      expect(Math.hypot(x1 - x0, y1 - y0)).toBeGreaterThan(0.01);
    }
    // (Sagging: a ring's middle point between two spokes is nearer the middle than its ends.)
    const ring = s[WEB.spokes];
    expect(Math.hypot(ring[2], ring[3])).toBeLessThan(Math.hypot(ring[0], ring[1]));
  });
  it('the silk has a width in the world, wider for a bigger web, never a hair and never a rope', () => {
    expect(silkWidth(0.9)).toBeGreaterThanOrEqual(WEB.thin);
    expect(silkWidth(1.43)).toBeGreaterThan(silkWidth(0.9));
    expect(silkWidth(4.2)).toBeLessThanOrEqual(WEB.thick);
    expect(silkWidth(40)).toBe(WEB.thick);
    expect(silkWidth(0.01)).toBe(WEB.thin);
    // (The Chapel's spat web, 1.43 m to its rim, seen from 30 m through the game's lens on a 1080-line screen: over a
    // pixel wide. The line it was drawn with is half a pixel in a take drawn at twice its size.)
    const pxPerMetre = 1080 / (2 * 30 * Math.tan((32 * Math.PI) / 180));
    expect(silkWidth(1.43) * pxPerMetre).toBeGreaterThan(1.2);
  });
  it('it is drawn as ribbons of that width, a mesh: no line one pixel wide', () => {
    const r = 1.43, g = webDisc(r, 0.85);
    const lines: unknown[] = [], meshes: Mesh[] = [];
    g.traverse((o) => { if (o instanceof LineSegments) lines.push(o); if (o instanceof Mesh) meshes.push(o); });
    expect(lines.length).toBe(0);
    expect(meshes.length).toBe(1);
    const geo = meshes[0].geometry as BufferGeometry, pos = geo.getAttribute('position'), idx = geo.getIndex()!;
    const strands = webStrands(r);
    expect(pos.count).toBe(strands.length * 4);
    expect(idx.count).toBe(strands.length * 6);
    // Flat, in its own plane (it flies face-on), and its ribbons' area is each strand's length by the silk's width.
    let area = 0;
    for (let i = 0; i < pos.count; i++) expect(pos.getZ(i)).toBe(0);
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
      area += Math.abs((pos.getX(b) - pos.getX(a)) * (pos.getY(c) - pos.getY(a)) - (pos.getX(c) - pos.getX(a)) * (pos.getY(b) - pos.getY(a))) / 2;
    }
    const length = strands.reduce((n, [x0, y0, x1, y1]) => n + Math.hypot(x1 - x0, y1 - y0), 0);
    expect(area).toBeCloseTo(length * silkWidth(r), 6);
    // Seen from both sides (it turns as it flies), pale, see-through, never hiding what is behind it in the depth buffer.
    const m = meshes[0].material as MeshBasicMaterial;
    expect(m.transparent).toBe(true);
    expect(m.opacity).toBe(0.85);
    expect(m.depthWrite).toBe(false);
    expect(m.side).toBe(2);
    expect(m.toneMapped).toBe(false);
  });
});
