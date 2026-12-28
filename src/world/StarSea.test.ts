import { describe, expect, it } from 'vitest';
import { CLOUD_LEVEL, STARSEA, REALMS, fallLine, fallenFrom } from '../data/world';
import { ENEMY_DEFS, ENEMY_SPAWNS } from '../data/enemies';
import { MODELS } from '../data/models';
import { SHORE } from '../render/Lava';
import { RAIL, SHIPS, STAR_ARRIVAL, STAR_FLOOR, STAR_SEA, STAR_SHOP, STAR_TOWERS, TOWER_HALF, starBridge, starRiver, starShores, surferAt } from './StarSea';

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
  // The playtest of 2026-12-27, the fifth look: "the lava should also go to the end of the shot so you can't see it
  // breaking. on this video shot we shouldn't see end of the map so it looks like a bigger biome". The lava was twelve
  // falls off the land's edges, hung over a dark gap; it is a sea now, round the land and out past the fog.
  it('a sea of lava lies round the land, a step under it, and no one on the land or the bridge can see where it ends', () => {
    expect(STAR_SEA.drop).toBeGreaterThanOrEqual(0.3);
    expect(STAR_SEA.drop).toBeLessThanOrEqual(0.8);
    // (Where the fog leaves a fiftieth of what is behind it.)
    const gone = Math.sqrt(-Math.log(0.02)) / STARSEA.fog.density;
    const far = starBridge().at(-1)!;
    const stands = [
      [STARSEA.x - STAR_FLOOR.hw, STARSEA.z - STAR_FLOOR.hd], [STARSEA.x + STAR_FLOOR.hw, STARSEA.z + STAR_FLOOR.hd],
      [STARSEA.x + STAR_FLOOR.hw, STARSEA.z - STAR_FLOOR.hd], [STARSEA.x - STAR_FLOOR.hw, STARSEA.z + STAR_FLOOR.hd],
      [far.x - 18, far.z - RAIL.length / 2 - 28], [far.x + 18, far.z - RAIL.length / 2 - 28],
    ];
    for (const [x, z] of stands) expect(STAR_SEA.r - Math.hypot(x - STARSEA.x, z - STARSEA.z), `${x},${z}`).toBeGreaterThan(gone);
  });
  // "we shouldn't see end of the map": the lands' own straight edges are hidden by a shore of cooled rock, ragged,
  // and rock to stand on (the standing rule: nothing to walk through).
  it('both lands have a shore of cooled rock in the lava, open where the river leaves the street', () => {
    const shores = starShores();
    expect(shores.length).toBe(2);
    expect(shores[0]).toMatchObject({ x: STARSEA.x, z: STARSEA.z, hw: STAR_FLOOR.hw, hd: STAR_FLOOR.hd });
    const mouth = starRiver().at(-1)!;
    expect(shores[0].gaps.some((g) => Math.abs(g.x - mouth[0]) < 0.01 && Math.abs(g.z - (STARSEA.z + STAR_FLOOR.hd)) < 0.01 && g.r >= 2.4)).toBe(true);
    // (The landing: the land the rail bridge ends at.)
    const far = starBridge().at(-1)!;
    expect(shores[1].z + shores[1].hd).toBeCloseTo(far.z - RAIL.length / 2, 6);
    expect(Math.abs(far.x - shores[1].x)).toBeLessThan(shores[1].hw);
  });
  it('no cloud sea under a sea of lava', () => {
    expect(CLOUD_LEVEL.starsea).toBeNull();
  });
  it('who falls in is taken back to the land before he is out of sight under it, and it burns', () => {
    expect(STARSEA.sink).toBeGreaterThan(STAR_SEA.drop + 1);
    expect(STARSEA.sink).toBeLessThanOrEqual(STAR_SEA.drop + 3);
    expect(fallLine(STARSEA)).toBe(STARSEA.y - STARSEA.sink!);
    expect(STAR_SEA.burn).toBeGreaterThan(0);
  });
  // The review of 2026-12-28: the realm's radius (170) ended short of the landing at the rail bridge's far end, so out
  // there the game took the hero for being on the island (its music, its map, its fall line).
  it('the realm holds both its lands and their shores, out to where the rock goes under', () => {
    for (const sh of starShores()) {
      const far = SHORE.line[1] + SHORE.past;
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        expect(Math.hypot(sh.x + sx * (sh.hw + far) - STARSEA.x, sh.z + sz * (sh.hd + far) - STARSEA.z), `${sh.x},${sh.z}`).toBeLessThan(STARSEA.radius);
      }
    }
  });
  // The review of 2026-12-28: the landing at the rail bridge's far end lies past the realm's radius, and who fell in
  // the lava off its shore sank 70 m unburnt and woke on the island.
  it('off either land he has fallen in the Star Sea\'s lava, the far landing\'s shore too; on the land he has not', () => {
    for (const sh of starShores()) {
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const p = { x: sh.x + sx * (sh.hw + SHORE.line[1] + SHORE.past), y: fallLine(STARSEA) - 0.1, z: sh.z + sz * (sh.hd + SHORE.line[1] + SHORE.past) };
        expect(fallenFrom(p, 'starsea')?.realm?.id, `${p.x},${p.z}`).toBe('starsea');
        expect(fallenFrom({ ...p, y: STARSEA.y }, 'starsea'), `${p.x},${p.z}`).toBeNull();
      }
    }
    // (The island: its own line, far under it, and no realm to go back to.)
    expect(fallenFrom({ x: 0, y: -20, z: 40 }, null)).toBeNull();
    expect(fallenFrom({ x: 0, y: -71, z: 40 }, null)).toEqual({ realm: undefined });
  });
  // "also there should be a few mobs around there like lava mobs ... add some cool lava mobs in there."
  it('the lava has its own: trolls of cooling slag and blobs of it, on the land, clear of what stands there', () => {
    const mine = ENEMY_SPAWNS.filter((m) => Math.hypot(m.x - STARSEA.x, m.z - STARSEA.z) < STARSEA.radius);
    const trolls = mine.filter((m) => m.kind === 'magma-troll'), blobs = mine.filter((m) => m.kind === 'lava-blob');
    expect(trolls.length).toBeGreaterThanOrEqual(2);
    expect(blobs.length).toBeGreaterThanOrEqual(4);
    expect(mine.length).toBe(trolls.length + blobs.length);
    const river = starRiver();
    for (const m of mine) {
      const r = ENEMY_DEFS[m.kind].bodyRadius;
      for (const [x, z] of [[m.x, m.z], ...(m.patrol ?? [])]) {
        expect(Math.abs(x - STARSEA.x) + r, m.kind).toBeLessThan(STAR_FLOOR.hw - 1);
        expect(Math.abs(z - STARSEA.z) + r, m.kind).toBeLessThan(STAR_FLOOR.hd - 1);
        for (const t of STAR_TOWERS) expect(Math.hypot(x - t.x, z - t.z), m.kind).toBeGreaterThan(TOWER_HALF * t.scale + r + 1);
        for (const [rx, , rz] of river) expect(Math.hypot(x - rx, z - rz), m.kind).toBeGreaterThan(2.4 + r);
        expect(Math.hypot(x - STAR_SHOP.x, z - STAR_SHOP.z)).toBeGreaterThan(8);
        expect(Math.hypot(x - STAR_ARRIVAL.x, z - STAR_ARRIVAL.z)).toBeGreaterThan(20);
        // (Nor within sight of the realm's middle, where who fell in the lava is put back, or of the shop's customer.)
        const sight = ENEMY_DEFS[m.kind].brain?.aggroRange ?? 12;
        expect(Math.hypot(x - STARSEA.x, z - STARSEA.z), `${m.kind} by the middle`).toBeGreaterThan(sight + 4);
        expect(Math.hypot(x - STAR_SHOP.x, z - STAR_SHOP.z), `${m.kind} by the shop`).toBeGreaterThan(sight + 4);
      }
    }
    // (A blob is a blob of the lava: by the shore it hopped out at.)
    for (const b of blobs) expect(STAR_FLOOR.hw - Math.abs(b.x - STARSEA.x)).toBeLessThan(12);
  });
  it('they are bodies the game has, molten: the rock troll smaller and cracked with fire, the moonsap bubble as magma', () => {
    expect(MODELS['magma-troll'].file).toBe(MODELS.troll.file);
    expect(MODELS['magma-troll'].height).toBeLessThan(MODELS.troll.height);
    expect(ENEMY_DEFS['magma-troll'].molten).toBe(true);
    expect(ENEMY_DEFS['magma-troll'].boss).toBeUndefined();
    expect(ENEMY_DEFS['magma-troll'].height).toBe(MODELS['magma-troll'].height);
    expect(ENEMY_DEFS['lava-blob'].body).toBe('bubble');
    expect(ENEMY_DEFS['lava-blob'].bubble).toBe('magma');
    for (const k of ['magma-troll', 'lava-blob'] as const) expect(ENEMY_DEFS[k].leash, k).toBeDefined();
  });
  it('the galleons hang off the street over the lava, never over the street', () => {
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
