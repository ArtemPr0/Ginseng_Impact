import { describe, expect, it } from 'vitest';
import { STARSEA, REALMS } from '../data/world';
import { MODELS } from '../data/models';
import { RAIL, SHIPS, STAR_ARRIVAL, STAR_FLOOR, STAR_LAVA, STAR_SHOP, STAR_TOWERS, TOWER_HALF, starBridge, starLava, starRiver, surferAt } from './StarSea';

const onFloor = (x: number, z: number) => Math.abs(x - STARSEA.x) <= STAR_FLOOR.hw && Math.abs(z - STARSEA.z) <= STAR_FLOOR.hd;

describe('The Star Sea (vael.stry, Dfe2AcaPqWM): a realm of its own', () => {
  it('is a realm far from every other', () => {
    expect(REALMS).toContain(STARSEA);
    for (const r of REALMS) if (r !== STARSEA) expect(Math.hypot(r.x - STARSEA.x, r.z - STARSEA.z)).toBeGreaterThan(r.radius + STARSEA.radius);
  });
  it('every subject of the reel has its model: the goggled skeleton wizard, the sky galleon, the rail bridge', () => {
    for (const id of ['goggle-wizard', 'sky-galleon', 'rail-bridge']) expect(MODELS[id]?.label).toMatch(/Dfe2AcaPqWM/);
  });
  it('you arrive on the street, the shop is on it, the towers stand at its edges', () => {
    expect(onFloor(STAR_ARRIVAL.x, STAR_ARRIVAL.z)).toBe(true);
    expect(onFloor(STAR_SHOP.x, STAR_SHOP.z)).toBe(true);
    // (The playtest of 2026-12-26, the third: "some of the rocks with castles on top kind of go off land. expand the
    // land". Each crag's centre was a metre in from the edge: half of it hung over the cloud sea.)
    for (const t of STAR_TOWERS) {
      const outer = Math.abs(t.x - STARSEA.x) + TOWER_HALF * t.scale;
      expect(outer, 'the whole crag on the land').toBeLessThanOrEqual(STAR_FLOOR.hw - 2);
      expect(outer, 'and still at its edge').toBeGreaterThan(STAR_FLOOR.hw - 10);
      expect(Math.abs(t.z - STARSEA.z) + TOWER_HALF * t.scale).toBeLessThanOrEqual(STAR_FLOOR.hd - 2);
    }
  });
  it('lava pours off both long edges of the land into the cloud sea ("have lava going off the edges of the land")', () => {
    const falls = starLava();
    for (const side of [-1, 1]) {
      const mine = falls.filter((f) => Math.sign(f.x - STARSEA.x) === side).sort((a, b) => a.z - b.z);
      expect(mine.length).toBeGreaterThanOrEqual(5);
      for (const f of mine) {
        // At the edge, pouring outward (a fall's yaw 0 pours toward +z; a quarter turn toward +x).
        expect(Math.abs(f.x - STARSEA.x)).toBeCloseTo(STAR_FLOOR.hw, 6);
        expect(Math.sin(f.yaw) * side).toBeCloseTo(1, 6);
        expect(Math.abs(f.z - STARSEA.z) + f.width / 2).toBeLessThanOrEqual(STAR_FLOOR.hd);
      }
      // Separate falls, with stone between them; spread down the whole street.
      for (let i = 1; i < mine.length; i++) expect(mine[i].z - mine[i - 1].z).toBeGreaterThan((mine[i].width + mine[i - 1].width) / 2 + 2);
      expect(mine.at(-1)!.z - mine[0].z).toBeGreaterThan(STAR_FLOOR.hd);
    }
    // None pours onto a galleon's deck.
    for (const f of falls) for (const s of SHIPS) expect(Math.hypot(f.x - s.x, f.z - s.z)).toBeGreaterThan(12);
  });
  // The review of 2026-12-27: the gutter ended 0.7 m short of the edge, so the falls began from bare stone.
  it('the lava gutter runs to the land\'s lip, where the falls leave it', () => {
    expect(STAR_LAVA.in).toBeLessThanOrEqual(STAR_LAVA.half);
    expect(STAR_LAVA.in).toBeGreaterThan(0);
  });
  it('the galleons hang off the street over the cloud sea, never over the street', () => {
    expect(SHIPS.length).toBeGreaterThanOrEqual(3);
    for (const s of SHIPS) expect(Math.abs(s.x - STARSEA.x)).toBeGreaterThan(STAR_FLOOR.hw + 8);
  });
});

describe('the glowing cosmic river and its surfer (8-10 s)', () => {
  it('runs the length of the street, on it, and pours off its south end', () => {
    const r = starRiver();
    for (const [x, , z] of r) expect(onFloor(x, z)).toBe(true);
    expect(r[0][2]).toBeLessThan(STARSEA.z - STAR_FLOOR.hd + 10);
    expect(r.at(-1)![2]).toBeGreaterThan(STARSEA.z + STAR_FLOOR.hd - 4);
  });
  it('the skeleton surfs it downstream, on it, facing the way he goes, and starts again up top', () => {
    const r = starRiver();
    let last = surferAt(0);
    for (let t = 0.2; t < 20; t += 0.2) {
      const s = surferAt(t);
      const near = Math.min(...r.map(([x, , z]) => Math.hypot(x - s.x, z - s.z)));
      expect(near).toBeLessThan(3.5);
      if (s.z > last.z) {
        expect(Math.cos(s.heading) * (s.x - last.x) + Math.sin(s.heading) * (s.z - last.z)).toBeGreaterThan(0);
      }
      last = s;
    }
    // (It loops: back at the top once it reaches the falls.)
    const zs = Array.from({ length: 200 }, (_, i) => surferAt(i * 0.3).z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(STAR_FLOOR.hd);
  });
});

describe('the red-lit rail bridge into the vortex (0-3 s)', () => {
  it('its sections run on from the street\'s north end without a gap, each solid underfoot', () => {
    const b = starBridge();
    expect(b.length).toBeGreaterThanOrEqual(4);
    expect(Math.abs(b[0].z + RAIL.length / 2 - (STARSEA.z - STAR_FLOOR.hd))).toBeLessThan(0.6);
    for (let i = 1; i < b.length; i++) expect(Math.abs(b[i - 1].z - b[i].z - RAIL.length)).toBeLessThan(0.01);
    for (const s of b) expect(s.top).toBeGreaterThanOrEqual(STARSEA.y);
  });
  it('surferAt reuses a caller scratch and the river (no per-frame arrays)', () => {
    const out = { x: 0, z: 0, heading: 0 };
    const a = surferAt(5);
    expect(surferAt(5, out)).toBe(out);
    expect(out).toEqual(a);
    expect(surferAt(9.5, out)).toBe(out);
    expect(out).toEqual(surferAt(9.5));
  });
});
