import { describe, expect, it } from 'vitest';
import { BONES, CLOUD_LEVEL, REALMS, REALM_SKY, ZONE_LIGHT } from '../data/world';
import { MODELS } from '../data/models';
import { FOLK } from '../data/folk';
import { LOOKS } from '../render/Renderer';
import { SKIES } from '../render/Sky';
import {
  BONE_ARRIVAL, BONE_BACK, BONE_BAY, BONE_CARDS, BONE_LANDINGS, BONE_CASH, BONE_CREW, BONE_GATE, BONE_GROUND, BONE_HOUSES, BONE_PARKED, BONE_PARTY, BONE_STREET, boneCrowd,
  bonePalms, boneReturn, boneTorches, hopAt,
} from './BoneQuarter';

const C = BONES;
const onGround = (x: number, z: number) => x >= BONE_GROUND.x0 && x <= BONE_GROUND.x1 && z >= BONE_GROUND.z0 && z <= BONE_GROUND.z1;
const inHouse = (x: number, z: number) => BONE_HOUSES.some((h) => Math.hypot(h.x - x, h.z - z) < h.r);
/** Everyone and everything that stands somewhere on the street. */
const spots = (): Array<{ x: number; z: number; what: string }> => [
  { ...BONE_ARRIVAL, what: 'arrival' }, { ...BONE_BACK, what: 'way back' },
  ...BONE_CREW.skeletons.map((s, i) => ({ ...s, what: `crew ${i}` })), { ...BONE_CREW.car, what: 'quay car' }, { ...BONE_CREW.box, what: 'boombox' },
  { ...BONE_CASH.table, what: 'cash table' }, { ...BONE_CASH.boss, what: 'boss' }, ...BONE_CASH.goblins.map((g, i) => ({ ...g, what: `cash goblin ${i}` })),
  { ...BONE_CARDS.table, what: 'card table' }, ...BONE_CARDS.players.map((p, i) => ({ ...p, what: `card player ${i}` })),
  { ...BONE_PARTY.car, what: 'party car' }, ...BONE_PARKED.map((c, i) => ({ ...c, what: `parked car ${i}` })), ...BONE_PARTY.speakers.map((s, i) => ({ ...s, what: `speaker ${i}` })),
  ...boneCrowd().map((c, i) => ({ ...c, what: `crowd ${i}` })),
];

describe('The Bone Quarter (Dgsyfypzjri, "Grove Street in another universe"): a realm of its own', () => {
  it('is a realm far from every other, with its own look, sky, light and cloud level', () => {
    expect(REALMS).toContain(C);
    for (const r of REALMS) if (r !== C) expect(Math.hypot(r.x - C.x, r.z - C.z), r.id).toBeGreaterThan(r.radius + C.radius);
    expect(LOOKS.bones).toBeDefined();
    expect(SKIES.bones).toBeDefined();
    expect(ZONE_LIGHT.bones).toBeDefined();
    expect(REALM_SKY.bones).toBeDefined();
    expect(CLOUD_LEVEL.bones).not.toBeUndefined();
  });

  it('its houses can be broken (it opts in); the realms whose walls hold them together do not (code review, round 10)', () => {
    expect(C.breakable).toBe(true);
    for (const r of REALMS) if (['ascii', 'starsea', 'goblins'].includes(r.id)) expect(r.breakable, r.id).toBeFalsy();
  });

  it('no fall into the void anywhere in it: past the quay\'s edges, every way, is the bay, with a bed under it (code review)', () => {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 32) for (const r of [60, 90, 140, C.radius]) {
      const x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r;
      if (onGround(x, z)) continue;
      expect(x >= BONE_BAY.x0 && x <= BONE_BAY.x1 && z >= BONE_BAY.z0 && z <= BONE_BAY.z1, `${x.toFixed(0)},${z.toFixed(0)} in the bay`).toBe(true);
    }
    expect(BONE_BAY.y).toBeLessThan(C.y);
  });

  it('a swimmer gets out: landings on every side of the quay, low enough to climb onto from the bay and to step up from (code review)', () => {
    const G = BONE_GROUND;
    const touches = (l: { x: number; z: number; hw: number; hd: number }, side: string) =>
      side === 'w' ? Math.abs(l.x + l.hw - G.x0) < 0.01 : side === 'e' ? Math.abs(l.x - l.hw - G.x1) < 0.01 : side === 'n' ? Math.abs(l.z + l.hd - G.z0) < 0.01 : Math.abs(l.z - l.hd - G.z1) < 0.01;
    for (const side of ['w', 'e', 'n', 's']) expect(BONE_LANDINGS.some((l) => touches(l, side)), side).toBe(true);
    for (const l of BONE_LANDINGS) {
      expect(l.top - BONE_BAY.y).toBeLessThanOrEqual(0.9);
      expect(C.y - l.top).toBeLessThanOrEqual(0.5);
      expect(Math.min(l.hw, l.hd) * 2).toBeGreaterThanOrEqual(1.2);
    }
  });

  it('the reel\'s new subjects have their models: the gang moon, the lowrider, the boombox, the skeleton crew, the goblin boss', () => {
    for (const id of ['gang-moon', 'lowrider', 'boombox', 'skeleton-gangster', 'goblin-boss']) expect(MODELS[id]?.label, id).toMatch(/Dgsyfypzjri/);
    // (The crew dance: the boom dance is in both rigs' files.)
    expect(MODELS['skeleton-gangster'].clips?.idle).toBeTruthy();
  });

  it('a street by the water: cobbles on the quay, the bay to the west, houses on the east side facing it', () => {
    expect(BONE_STREET.x0).toBe(BONE_GROUND.x0);
    expect(BONE_STREET.x1 - BONE_STREET.x0).toBeGreaterThanOrEqual(30);
    expect(BONE_HOUSES.length).toBeGreaterThanOrEqual(6);
    for (const h of BONE_HOUSES) {
      expect(onGround(h.x - h.r, h.z) && onGround(h.x + h.r, h.z), `${h.id} on the ground`).toBe(true);
      expect(h.x - h.r, `${h.id} clear of the street`).toBeGreaterThanOrEqual(BONE_STREET.x1);
    }
    for (let i = 0; i < BONE_HOUSES.length; i++) for (let j = i + 1; j < BONE_HOUSES.length; j++) {
      const a = BONE_HOUSES[i], b = BONE_HOUSES[j];
      expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.id} ${i} vs ${b.id} ${j}`).toBeGreaterThan(a.r + b.r);
    }
  });

  it('everyone stands on the ground, out of the houses and not inside anyone else', () => {
    const all = spots();
    for (const s of all) {
      expect(onGround(s.x, s.z), `${s.what} on the ground`).toBe(true);
      expect(inHouse(s.x, s.z), `${s.what} out of the houses`).toBe(false);
    }
    // People and props a body apart; the cars (5 m long) get their own clearance below.
    const small = all.filter((s) => !/car|table/.test(s.what));
    for (let i = 0; i < small.length; i++) for (let j = i + 1; j < small.length; j++) {
      expect(Math.hypot(small[i].x - small[j].x, small[i].z - small[j].z), `${small[i].what} vs ${small[j].what}`).toBeGreaterThan(0.75);
    }
    for (const car of [BONE_CREW.car, BONE_PARTY.car, ...BONE_PARKED]) for (const s of small) {
      // (A car is a 5.2 x 2.1 m box along its heading: nobody inside it.)
      const dx = s.x - car.x, dz = s.z - car.z;
      const along = Math.abs(dx * Math.cos(car.heading) + dz * Math.sin(car.heading));
      const across = Math.abs(-dx * Math.sin(car.heading) + dz * Math.cos(car.heading));
      expect(along > 2.9 || across > 1.4, `${s.what} clear of the car at ${car.x},${car.z}`).toBe(true);
    }
  });

  it('more lowriders stand parked along the east kerb (4-5 s), square to the street, clear of each other', () => {
    expect(BONE_PARKED.length).toBeGreaterThanOrEqual(2);
    const cars = [BONE_CREW.car, BONE_PARTY.car, ...BONE_PARKED];
    for (const c of BONE_PARKED) {
      expect(c.x).toBeGreaterThan(C.x);
      expect(c.x + 1.1).toBeLessThan(BONE_STREET.x1);
      expect(Math.abs(Math.cos(c.heading))).toBeLessThan(1e-9);
    }
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) expect(Math.hypot(cars[i].x - cars[j].x, cars[i].z - cars[j].z)).toBeGreaterThan(6);
  });

  it('the crew on the quay stands between its lowrider and the water (0-1 s, 4-5 s)', () => {
    for (const s of BONE_CREW.skeletons) {
      expect(s.x).toBeLessThan(BONE_CREW.car.x);
      expect(s.x).toBeGreaterThan(BONE_STREET.x0 + 1);
    }
    expect(BONE_CREW.skeletons.length).toBeGreaterThanOrEqual(3);
  });

  it('the block party (9-10 s): a crowd in a half ring before the lowrider, every one of them facing it', () => {
    const crowd = boneCrowd();
    expect(crowd.length).toBeGreaterThanOrEqual(8);
    expect(crowd.some((c) => c.id === 'skeleton-gangster') && crowd.some((c) => c.id === 'goblin')).toBe(true);
    expect(crowd.some((c) => c.dance)).toBe(true);
    for (const c of crowd) {
      const toCar = Math.atan2(BONE_PARTY.car.z - c.z, BONE_PARTY.car.x - c.x);
      const off = Math.abs(Math.atan2(Math.sin(c.heading - toCar), Math.cos(c.heading - toCar)));
      expect(off, `${c.id} at ${c.x},${c.z} faces the car`).toBeLessThan(0.05);
    }
  });

  it('the lowrider hops on its hydraulics: up and back down to its wheels, never under the street', () => {
    let lo = Infinity, hi = -Infinity;
    for (let t = 0; t < 12; t += 0.02) { const h = hopAt(t); lo = Math.min(lo, h.lift); hi = Math.max(hi, h.lift); }
    expect(lo).toBeCloseTo(0, 5);
    expect(hi).toBeGreaterThan(0.3);
    expect(hi).toBeLessThan(1.2);
  });

  it('palms and torches line both sides of the street, none in a house, on the crew or in the way of the party', () => {
    const palms = bonePalms(), torches = boneTorches();
    expect(palms.length).toBeGreaterThanOrEqual(12);
    expect(torches.length).toBeGreaterThanOrEqual(10);
    expect(palms.some((p) => p.x < C.x) && palms.some((p) => p.x > C.x)).toBe(true);
    const busy = spots();
    for (const p of [...palms, ...torches]) {
      expect(onGround(p.x, p.z)).toBe(true);
      expect(inHouse(p.x, p.z)).toBe(false);
      for (const s of busy) expect(Math.hypot(p.x - s.x, p.z - s.z), `post at ${p.x},${p.z} vs ${s.what}`).toBeGreaterThan(s.what.includes('car') ? 3.2 : 1.5);
    }
  });

  it('two people there talk: the goblin boss at his cash table and a crewman by the boombox, lines short enough to read', () => {
    const here = FOLK.filter((f) => Math.hypot(f.at.x - C.x, f.at.z - C.z) < C.radius);
    expect(here.map((f) => f.model).sort()).toEqual(expect.arrayContaining(['goblin-boss', 'skeleton-gangster']));
    for (const f of here) for (const l of f.lines) expect(l.length, l).toBeLessThanOrEqual(100);
    const boss = here.find((f) => f.model === 'goblin-boss')!;
    expect(Math.hypot(boss.at.x - BONE_CASH.boss.x, boss.at.z - BONE_CASH.boss.z)).toBeLessThan(0.01);
  });

  it('the way home lands you in front of the island gate, walking out of its face, the camera behind you', () => {
    const r = boneReturn();
    expect(r.z).toBeCloseTo(BONE_GATE.z, 5);
    expect(r.x - BONE_GATE.x).toBeGreaterThan(3);
    expect(r.yaw).toBeCloseTo(0, 5);
    // (Camera yaw for controller yaw 0: forward (-sin, -cos) must be (1, 0), so -π/2.)
    expect(-Math.sin(r.cameraYaw)).toBeCloseTo(1, 5);
    expect(-Math.cos(r.cameraYaw)).toBeCloseTo(0, 5);
    expect(onGround(BONE_ARRIVAL.x, BONE_ARRIVAL.z)).toBe(true);
  });
});
