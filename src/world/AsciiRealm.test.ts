import { describe, expect, it } from 'vitest';
import { ASCII } from '../data/world';
import { MODELS } from '../data/models';
import { STEP_UP } from '../combat/Enemy';
import { COLLIDER_GRIDS } from '../data/colliderGrids';
import { ENEMY_SPAWNS } from '../data/enemies';
import { POND, SPOTS, START, biterDown, infectAt, infectEnd, type InfectInput } from '../game/TypoInfect';
import { SPAWNS, DOOR } from '../game/TypoWave';
import { ASCII_CHURCH, ASCII_FALLS, ASCII_ROAD, ASCII_WATCHERS, CLIFF, FENCE, asciiCliffs, asciiRiver } from './AsciiRealm';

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

describe('the watchers in the yard (Dg-6zsGzvl-: robed, hatted figures stand in the background of "typos infect")', () => {
  const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

  it('three of them, in the yard, each facing the dark pond', () => {
    expect(ASCII_WATCHERS.length).toBe(3);
    for (const w of ASCII_WATCHERS) {
      // (A mob's yaw: the way (cos, sin) points.)
      expect(Math.cos(w.yaw)).toBeCloseTo((POND.x - w.x) / far(w, POND), 9);
      expect(Math.sin(w.yaw)).toBeCloseTo((POND.z - w.z) / far(w, POND), 9);
      // Near enough to be part of the scene, and well inside the realm's edge.
      expect(far(w, POND)).toBeLessThan(20);
      expect(far(w, C)).toBeLessThan(C.bound! - 8);
    }
    // Not shoulder to shoulder, not in a ruled line.
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(far(ASCII_WATCHERS[i], ASCII_WATCHERS[j])).toBeGreaterThan(3);
    const [a, b, c] = ASCII_WATCHERS;
    expect(Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x))).toBeGreaterThan(2);
  });

  it('stand clear of the pond, the tree, the way back, the railing and its lamps, the church and where the wave comes out', () => {
    const church = COLLIDER_GRIDS['drowned-church'];
    const hw = -church.minX * church.h, hd = -church.minZ * church.h;
    for (const w of ASCII_WATCHERS) {
      expect(far(w, POND)).toBeGreaterThan(4.5 + 3);
      expect(far(w, { x: -985, z: 3034 })).toBeGreaterThan(8);
      expect(far(w, { x: -1010, z: 3017 })).toBeGreaterThan(8);
      // The railing down both sides of the street (x -1000 +/- 4.2, z 3022 to 3046) and the lamps just outside it.
      if (w.z > 3020 && w.z < 3048) expect(Math.abs(w.x - C.x)).toBeGreaterThan(4.2 + 3);
      // The church's own footprint (it faces up the street), and its door.
      const inChurch = Math.abs(w.x - ASCII_CHURCH.x) < hw + 1.5 && Math.abs(w.z - ASCII_CHURCH.z) < hd + 1.5;
      expect(inChurch).toBe(false);
      for (const p of SPAWNS) expect(far(w, p)).toBeGreaterThan(3);
      // Nor on a mob's own spot or its round.
      for (const m of ENEMY_SPAWNS) {
        if (far(m, C) > C.radius) continue;
        expect(far(w, m)).toBeGreaterThan(3);
        for (const [x, z] of m.patrol ?? []) expect(far(w, { x, z })).toBeGreaterThan(3);
      }
    }
  });

  it('are never in an actor\'s way: nobody in the scene comes within 3.5 m of one, however it goes', () => {
    const plays: InfectInput[][] = [[], [biterDown(0, 2)], [biterDown(0, 6), biterDown(1, 6), biterDown(2, 6)], [biterDown(1, 9), biterDown(2, 9.5)]];
    for (const inputs of plays) {
      for (let t = 0; t <= infectEnd(inputs) + 0.5; t += 0.05) {
        const st = infectAt(t, inputs);
        for (const who of [...st.victims, ...st.biters]) {
          if (!who.pose) continue;
          for (const w of ASCII_WATCHERS) expect(far(w, who.pose), `t ${t}`).toBeGreaterThan(3.5);
        }
      }
    }
    for (const w of ASCII_WATCHERS) {
      expect(far(w, START)).toBeGreaterThan(6);
      for (const p of SPOTS) expect(far(w, p)).toBeGreaterThan(5);
    }
  });
});

// The playtest of 2026-12-27, the fifth look: "copy exactly how it is on the reels i sent you". The reel's horde comes
// down a road of flagstones (DhGcxAGzOlX); the church street was lawn from railing to railing.
describe('the church street is paved, as the reel\'s is', () => {
  it('between the railings, from the river\'s mouth to the church door', () => {
    expect(ASCII_ROAD.x).toBe(ASCII_CHURCH.x);
    // (Inside the railing at x +/- 4.2, clear of its posts.)
    expect(ASCII_ROAD.hw).toBeLessThanOrEqual(4.2 - 0.4);
    expect(ASCII_ROAD.hw).toBeGreaterThanOrEqual(3);
    const mouth = Math.max(...asciiRiver().map((p) => p[2]));
    expect(ASCII_ROAD.z0).toBeGreaterThan(mouth);
    expect(ASCII_ROAD.z0).toBeLessThan(mouth + 3);
    expect(ASCII_ROAD.z1).toBeGreaterThanOrEqual(DOOR.z - 0.5);
    expect(ASCII_ROAD.z1).toBeLessThanOrEqual(DOOR.z + 1.5);
  });
});
