import { describe, expect, it } from 'vitest';
import { DROWNED_RESERVED, drownedLayout, FISH_MOUTH, hangLantern, STREET, SUNKEN_FLOOR, SUNKEN_LIGHT, SUNKEN_SURFACE, surfaceExit, TABLE_SPOTS } from './Sunken';
import { SEABED_FALL, SEABED_R } from '../data/sculpts';
import { SUNKEN } from '../data/world';
import { Vector3 } from 'three';
import type { PortalLink } from './Portal';
import { ISLAND_PORTALS } from '../data/world';

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('the drowned street, thrown about by the sea', () => {
  const houses = drownedLayout(seeded(7));

  it('scatters its houses, not two straight rows: no common line, no common facing', () => {
    expect(houses.length).toBeGreaterThanOrEqual(12);
    const off = houses.map((h) => Math.abs(h.dx));
    const mean = off.reduce((a, b) => a + b, 0) / off.length;
    const sd = Math.sqrt(off.reduce((a, b) => a + (b - mean) ** 2, 0) / off.length);
    expect(sd, 'spread of distances from the street').toBeGreaterThan(4);
    const yaws = new Set(houses.map((h) => Math.round(h.yaw * 4)));
    expect(yaws.size, 'distinct facings').toBeGreaterThan(houses.length / 2);
  });

  it('keeps every house clear of the next, of the way through and of the square', () => {
    for (let i = 0; i < houses.length; i++) {
      const a = houses[i];
      expect(Math.abs(a.dx), 'off the winding way through').toBeGreaterThanOrEqual(STREET.clear);
      expect(a.z).toBeLessThanOrEqual(STREET.z1);
      expect(a.z).toBeGreaterThanOrEqual(STREET.z0);
      for (let j = i + 1; j < houses.length; j++) expect(Math.hypot(a.dx - houses[j].dx, a.z - houses[j].z)).toBeGreaterThanOrEqual(STREET.spacing);
      for (const r of DROWNED_RESERVED) expect(Math.hypot(a.dx - r.dx, a.z - r.z), r.what).toBeGreaterThanOrEqual(r.r);
    }
  });

  it('is the same city every time (seeded)', () => {
    expect(drownedLayout(seeded(7))).toEqual(houses);
  });
});

describe('the way home from the Sunken City', () => {
  const link = (at: Vector3, radius: number, height: number, x: number, z: number, yaw: number, name: string): PortalLink => ({ at, radius, height, to: { x, z, yaw, cameraYaw: 0 }, name });
  it('is up: rising through the sea\'s surface anywhere over the city brings you out in the lily pond', () => {
    const l = surfaceExit(link);
    expect(l.at.y).toBe(SUNKEN_SURFACE.y);
    const [x0, x1, z0, z1] = SUNKEN_FLOOR;
    for (const [x, z] of [[x0, z0], [x1, z1], [x0, z1], [x1, z0]]) expect(Math.hypot(x - l.at.x, z - l.at.z)).toBeLessThan(l.radius);
    expect(Math.hypot(l.to.x - ISLAND_PORTALS.pond.x, l.to.z - ISLAND_PORTALS.pond.z)).toBeLessThan(8);
    expect(l.name).toBe('The Lily Pond');
  });
  it('sets the goblets on the long tables\' tops', () => {
    for (const d of TABLE_SPOTS) expect(Math.abs(d) + 0.12).toBeLessThan(1.0);
  });
});

describe('the jellyfish lanterns hang from the fish (playtest 2026-11-19: "on your video ... they are separated")', () => {
  it('each lantern is placed from where its fish IS now, under its mouth, whatever clock the lantern set runs on', () => {
    const fish = { x: -1002, y: 6, z: 20, yaw: Math.PI, scale: 1.2 };
    const cage = { x: 0, y: 0, z: 0, yaw: 0, scale: 0.38 };
    for (const t of [0, 3.7, 120]) {
      hangLantern(fish, 1.6, t, 4, cage);
      // Heading -z (yaw π): the mouth is ahead of it toward -z, the cage hangs under it.
      expect(Math.abs(cage.x - fish.x)).toBeLessThan(0.2);
      expect(cage.z).toBeCloseTo(fish.z - FISH_MOUTH * fish.scale, 5);
      expect(cage.y).toBeLessThan(fish.y);
      expect(cage.y).toBeGreaterThan(fish.y - 2);
    }
    hangLantern({ ...fish, yaw: 0 }, 1.6, 0, 4, cage);
    expect(cage.z).toBeCloseTo(fish.z + FISH_MOUTH * fish.scale, 5);
  });
});

// The playtest of 2026-11-28: "the jelly fishes as torches are not very well visible, they need to stand out". The fish
// swim lower, so their lanterns pass at eye level, 1.5-5 m over the street, not up among the roofs.
describe('the lantern fish swim low enough to be seen', () => {
  it('hangs every lantern between 1.5 and 5 m over the street, whatever the seed', async () => {
    const { swimHeight, JELLY } = await import('./Sunken');
    const cageH = 4.2 * 0.38;
    for (const r of [0, 0.25, 0.5, 0.75, 0.999]) for (const scale of [0.9, 1.4]) for (const bob of [-0.6, 0.6]) {
      const fishY = swimHeight(r) + bob;
      const lantern = fishY + 0.55 * scale - cageH;
      expect(lantern).toBeGreaterThan(1.5);
      expect(lantern).toBeLessThan(5);
    }
    expect(JELLY.halo).toBeGreaterThanOrEqual(4);
    expect(JELLY.emissive).toBeGreaterThan(1.2);
  });
});

describe("the drowned city's floor has no edge to see (the playtest of 2026-12-27)", () => {
  it('is lit past the walkable slab, over the whole sea bed and down its fall into the deep', () => {
    const [x0, x1, z0, z1] = SUNKEN_FLOOR;
    const corner = Math.max(...[x0, x1].flatMap((x) => [z0, z1].map((z) => Math.hypot(x - SUNKEN.x, z - SUNKEN.z))));
    expect(SUNKEN_LIGHT.r, 'past the slab').toBeGreaterThan(corner + 40);
    expect(SUNKEN_LIGHT.r, 'past the land').toBeGreaterThan(SEABED_R + 30);
    expect(SUNKEN_LIGHT.r, 'not past the fall: nothing to light out there').toBeLessThanOrEqual(SEABED_R + SEABED_FALL);
  });
  it('and from the slab\'s edge the light goes on farther than the murk lets one see', () => {
    // (Fog 0.024, squared: a hundredth of a thing's light is left at 90 m.)
    const seen = Math.sqrt(-Math.log(0.01)) / SUNKEN.fog!.density;
    const [x0, x1] = SUNKEN_FLOOR;
    expect(SUNKEN_LIGHT.r * 0.7 - Math.max(Math.abs(x0 - SUNKEN.x), Math.abs(x1 - SUNKEN.x))).toBeGreaterThan(seen);
  });
});
