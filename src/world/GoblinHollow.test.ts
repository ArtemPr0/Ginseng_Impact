import { describe, expect, it } from 'vitest';
import { GOBLINS, REALMS } from '../data/world';
import { MODELS } from '../data/models';
import { gobLamps, GOB_WALKS, gobReturn, GOB_GATE, GOB_ARRIVAL, GOB_CROWD, GOB_FLOOR, GOB_FOUNTAIN, GOB_HOUSES, GOB_HUT, GOB_MERCHANT, gobPath } from './GoblinHollow';

const onFloor = (x: number, z: number) => Math.abs(x - GOBLINS.x) <= GOB_FLOOR.hw && Math.abs(z - GOBLINS.z) <= GOB_FLOOR.hd;
const inHouse = (x: number, z: number) => GOB_HOUSES.some((h) => Math.hypot(h.x - x, h.z - z) < h.r);

describe('Goblin Hollow (vael.stry, DfaZGEXvxZt): a realm of its own', () => {
  it('is a realm far from every other', () => {
    expect(REALMS).toContain(GOBLINS);
    for (const r of REALMS) if (r !== GOBLINS) expect(Math.hypot(r.x - GOBLINS.x, r.z - GOBLINS.z)).toBeGreaterThan(r.radius + GOBLINS.radius);
  });
  it('the reel\'s new subjects have their models: the blue goblin merchant, the monster-mouth hut', () => {
    for (const id of ['goblin-merchant', 'monster-hut']) expect(MODELS[id]?.label).toMatch(/DfaZGEXvxZt/);
  });
  it('you arrive on the square, the houses ring it, none of them on top of another', () => {
    expect(onFloor(GOB_ARRIVAL.x, GOB_ARRIVAL.z)).toBe(true);
    expect(inHouse(GOB_ARRIVAL.x, GOB_ARRIVAL.z)).toBe(false);
    expect(GOB_HOUSES.length).toBeGreaterThanOrEqual(6);
    for (const h of GOB_HOUSES) expect(onFloor(h.x, h.z)).toBe(true);
    for (let i = 0; i < GOB_HOUSES.length; i++) for (let j = i + 1; j < GOB_HOUSES.length; j++) {
      const a = GOB_HOUSES[i], b = GOB_HOUSES[j];
      expect(Math.hypot(a.x - b.x, a.z - b.z), `${i}-${j}`).toBeGreaterThan(a.r + b.r);
    }
  });
  it('a crowd of goblins on the square (0-3 s), none inside a house, the merchant at his stall', () => {
    expect(GOB_CROWD.length).toBeGreaterThanOrEqual(10);
    for (const g of [...GOB_CROWD, GOB_MERCHANT, GOB_FOUNTAIN]) {
      expect(onFloor(g.x, g.z)).toBe(true);
      expect(inHouse(g.x, g.z)).toBe(false);
    }
  });
  it('a path runs from the square to the monster-mouth hut in the woods (6-9 s), clear of the houses', () => {
    const p = gobPath();
    expect(Math.hypot(p[0][0] - GOBLINS.x, p[0][1] - GOBLINS.z)).toBeLessThan(25);
    const last = p.at(-1)!;
    expect(Math.hypot(last[0] - GOB_HUT.x, last[1] - GOB_HUT.z)).toBeLessThan(GOB_HUT.r + 3);
    for (const [x, z] of p) { expect(onFloor(x, z)).toBe(true); expect(inHouse(x, z)).toBe(false); }
  });
  it('no lantern post stands in a walking goblin\'s lane (the review: two posts on the north lane)', () => {
    const lamps = gobLamps();
    expect(lamps.length).toBeGreaterThan(6);
    const segDist = (px: number, pz: number, [ax, az]: [number, number], [bx, bz]: [number, number]) => {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
      return Math.hypot(px - ax - t * dx, pz - az - t * dz);
    };
    for (const l of lamps) for (const loop of GOB_WALKS) for (let i = 1; i < loop.length; i++) expect(segDist(l.x, l.z, loop[i - 1], loop[i])).toBeGreaterThan(1.2);
  });
  it('the way home lands you in front of the island gate, walking out of its face', () => {
    const r = gobReturn();
    // (The gate faces +x: you land on its axis, facing away from it.)
    expect(r.z).toBeCloseTo(GOB_GATE.z, 5);
    expect(r.x - GOB_GATE.x).toBeGreaterThan(3);
    expect(r.yaw).toBeCloseTo(0, 5);
    // (Review W4: the camera behind you. Controller yaw 0 walks +x; the camera looks down (-sin, -cos) of its yaw.)
    expect(-Math.sin(r.cameraYaw)).toBeCloseTo(1, 5);
    expect(-Math.cos(r.cameraYaw)).toBeCloseTo(0, 5);
  });
});
