import { describe, expect, it, vi } from 'vitest';

// Counts every Color, Vector3, Quaternion, Euler and Matrix4 built while the tiles update (fxAlloc.test.ts's way).
const made = vi.hoisted(() => ({ n: 0 }));
vi.mock('three', async (importOriginal) => {
  const t = await importOriginal<typeof import('three')>();
  class Color extends t.Color { constructor(...a: ConstructorParameters<typeof t.Color>) { super(...a); made.n++; } }
  class Vector3 extends t.Vector3 { constructor(...a: ConstructorParameters<typeof t.Vector3>) { super(...a); made.n++; } }
  class Quaternion extends t.Quaternion { constructor(...a: ConstructorParameters<typeof t.Quaternion>) { super(...a); made.n++; } }
  class Euler extends t.Euler { constructor(...a: ConstructorParameters<typeof t.Euler>) { super(...a); made.n++; } }
  class Matrix4 extends t.Matrix4 { constructor(...a: ConstructorParameters<typeof t.Matrix4>) { super(...a); made.n++; } }
  return { ...t, Color, Vector3, Quaternion, Euler, Matrix4 };
});

import { Color, Matrix4, Quaternion, Vector3, type InstancedBufferAttribute } from 'three';
import { ASCII_RAMP } from './AsciiPass';
import {
  LetterTiles, TILE_BOUNCE, TILE_CAP, TILE_DARK, TILE_FLY, TILE_BOUNCED, TILE_G, TILE_RED, TILE_REST, TILE_SIZE, TILE_SKID, TILE_SPREAD,
  tileFade, tileLaunch, tileStep, type Tile,
} from './LetterTiles';

const allocs = (fn: () => void): number => { const before = made.n; fn(); return made.n - before; };

/** A repeatable 0..1 stream. */
function seeded(seed = 7): () => number {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

const tile = (over: Partial<Tile> = {}): Tile => ({ x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, tilt: 0.3, spin: 9, phase: TILE_FLY, ...over });

describe('tileStep: a letter-block thrown from the bite (Dg-6zsGzvl-)', () => {
  it('flies ballistically: sideways at its pace, gravity on its fall, tumbling', () => {
    const t = tile({ vx: 2, vy: 3, vz: -1 });
    const dt = 1 / 120;
    for (let i = 0; i < 12; i++) tileStep(t, dt, -50);
    const s = 12 * dt;
    expect(t.x).toBeCloseTo(2 * s, 6);
    expect(t.z).toBeCloseTo(-1 * s, 6);
    expect(t.y).toBeCloseTo(1 + 3 * s - 0.5 * TILE_G * s * s, 2);
    expect(t.vy).toBeCloseTo(3 - TILE_G * s, 6);
    expect(t.tilt).toBeCloseTo(0.3 + 9 * s, 6);
    expect(t.phase).toBe(TILE_FLY);
  });

  it('bounces once: a share of its fall thrown back up, most of its skid lost', () => {
    const t = tile({ y: 0.02, vx: 2, vy: -4 });
    tileStep(t, 1 / 60, 0);
    expect(t.phase).toBe(TILE_BOUNCED);
    expect(t.y).toBe(0);
    expect(t.vy).toBeGreaterThan(0);
    expect(t.vy).toBeCloseTo((4 + TILE_G / 60) * TILE_BOUNCE, 6);
    expect(t.vx).toBeCloseTo(2 * TILE_SKID, 6);
  });

  it('comes to rest where it lands the second time: still, on the ground, lying flat, for good', () => {
    const t = tile({ y: 0.9, vx: 1.2, vy: 2, vz: 0.4 });
    const phases: number[] = [];
    for (let i = 0; i < 600 && t.phase !== TILE_REST; i++) { tileStep(t, 1 / 60, 0); if (phases[phases.length - 1] !== t.phase) phases.push(t.phase); }
    // (One bounce, never two.)
    expect(phases).toEqual([TILE_FLY, TILE_BOUNCED, TILE_REST]);
    expect(t.y).toBe(0);
    expect([t.vx, t.vy, t.vz]).toEqual([0, 0, 0]);
    // Flat: its face straight up or straight down.
    expect(Math.abs(Math.cos(t.tilt))).toBeLessThan(1e-9);
    const at = { ...t };
    for (let i = 0; i < 120; i++) tileStep(t, 1 / 60, 0);
    expect(t).toEqual(at);
    // (And the ground moving under a resting tile does not wake it.)
    tileStep(t, 1 / 60, -3);
    expect(t).toEqual(at);
  });

  it('turns flat as it bounces, not in a snap on landing', () => {
    const t = tile({ y: 0.01, vy: -5, tilt: 1.0 });
    tileStep(t, 1 / 60, 0);
    expect(t.phase).toBe(TILE_BOUNCED);
    const before = Math.abs(Math.cos(t.tilt));
    for (let i = 0; i < 6; i++) tileStep(t, 1 / 60, 0);
    expect(t.phase).toBe(TILE_BOUNCED);
    expect(Math.abs(Math.cos(t.tilt))).toBeLessThan(before * 0.5);
  });

  it('one long frame does not put it through the ground', () => {
    const t = tile({ y: 0.5, vy: -1 });
    tileStep(t, 0.5, 0);
    expect(t.y).toBe(0);
  });
});

describe('tileLaunch: thrown so that it comes to rest on its spot', () => {
  it('lands, bounces and stops at the spot asked for, from a bite on the ground or at a standing neck', () => {
    for (const [y, tx, tz, flight] of [[0.3, 1.1, -0.4, 0.5], [1.45, -0.6, 0.9, 0.7], [0.3, 0.2, 0.2, 0.45]] as const) {
      const t = tile();
      tileLaunch(t, 10, y, 20, 10 + tx, 20 + tz, 0, flight);
      expect([t.x, t.y, t.z]).toEqual([10, y, 20]);
      let steps = 0, top: number = y;
      while (t.phase !== TILE_REST && steps++ < 2000) { tileStep(t, 1 / 240, 0); top = Math.max(top, t.y); }
      expect(t.phase).toBe(TILE_REST);
      expect(t.x).toBeCloseTo(10 + tx, 1);
      expect(t.z).toBeCloseTo(20 + tz, 1);
      // It pops: up out of a bite on the ground, never a rocket.
      expect(top).toBeLessThan(y + 1.2);
      if (y < 0.5) expect(top).toBeGreaterThan(y + 0.15);
    }
  });
});

describe('tileFade: shrinking out', () => {
  it('full size at first, gone at the end, never growing back', () => {
    expect(tileFade(0, 2)).toBe(1);
    expect(tileFade(2, 2)).toBe(0);
    expect(tileFade(5, 2)).toBe(0);
    let last = 1;
    for (let t = 0; t <= 2; t += 0.05) { const s = tileFade(t, 2); expect(s).toBeLessThanOrEqual(last); last = s; }
    expect(tileFade(1, 2)).toBeCloseTo(0.5, 6);
  });
});

/** Where instance `i` is and how big, read back from the mesh. */
function placed(tiles: LetterTiles, i: number): { p: Vector3; s: Vector3; up: Vector3 } {
  const m = new Matrix4(), p = new Vector3(), q = new Quaternion(), s = new Vector3();
  tiles.mesh.getMatrixAt(i, m);
  m.decompose(p, q, s);
  return { p, s, up: new Vector3(0, 0, 1).applyQuaternion(q) };
}

describe('LetterTiles: the red letter-blocks pooling round the body', () => {
  it('the user\'s red, with a dark red to vary toward, and a hard cap by quality', () => {
    expect(TILE_RED).toBe(0xe2262b);
    const red = new Color(TILE_RED), dark = new Color(TILE_DARK);
    expect(dark.r).toBeLessThan(red.r);
    expect(dark.r).toBeGreaterThan(dark.g * 3);
    expect(TILE_CAP).toEqual({ high: 160, low: 80 });
  });

  it('one instanced mesh, nothing drawn until a burst', () => {
    const tiles = new LetterTiles();
    expect(tiles.mesh.isInstancedMesh).toBe(true);
    expect(tiles.mesh.count).toBe(0);
    expect(tiles.mesh.visible).toBe(false);
    expect(tiles.live).toBe(0);
    expect(tiles.mesh.instanceMatrix.count).toBe(TILE_CAP.high);
  });

  it('a burst pops from the bite, falls, and pools flat on the ground within about 1.2 m, where it stays', () => {
    const tiles = new LetterTiles();
    const at = new Vector3(-1016.5, 4.3, 3042.5);
    const ground = (x: number, z: number) => 4 + 0 * (x + z);
    tiles.burst(at, 30, ground, seeded());
    expect(tiles.live).toBe(30);
    expect(tiles.mesh.count).toBe(30);
    expect(tiles.mesh.visible).toBe(true);
    // Popping: every one starts at the bite.
    for (let i = 0; i < 30; i++) expect(placed(tiles, i).p.distanceTo(at)).toBeLessThan(0.12);
    tiles.update(0.12);
    let moved = 0;
    for (let i = 0; i < 30; i++) if (placed(tiles, i).p.distanceTo(at) > 0.1) moved++;
    expect(moved).toBe(30);
    for (let i = 0; i < 240; i++) tiles.update(1 / 60);
    expect(tiles.settled).toBe(true);
    let far = 0;
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const { p, s, up } = placed(tiles, i);
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      far = Math.max(far, d);
      expect(d).toBeLessThanOrEqual(TILE_SPREAD + 0.1);
      // On the ground (a hair over it, each at its own height so two never fight for a pixel), lying flat.
      expect(p.y - 4).toBeGreaterThan(0.005);
      expect(p.y - 4).toBeLessThan(0.08);
      expect(Math.abs(up.y)).toBeCloseTo(1, 5);
      // A glyph cell's shape: taller than wide, a hand or so across.
      expect(s.x).toBeGreaterThanOrEqual(TILE_SIZE[0] - 1e-6);
      expect(s.x).toBeLessThanOrEqual(TILE_SIZE[1] + 1e-6);
      seen.add(`${p.x.toFixed(2)},${p.z.toFixed(2)}`);
    }
    // Scattered: not one heap, and out toward the edge.
    expect(seen.size).toBeGreaterThan(25);
    expect(far).toBeGreaterThan(TILE_SPREAD * 0.7);
    const rest = placed(tiles, 3).p.clone();
    for (let i = 0; i < 600; i++) tiles.update(1 / 60);
    expect(placed(tiles, 3).p.distanceTo(rest)).toBe(0);
    expect(tiles.live).toBe(30);
  });

  it('each tile a letter of the ramp and a red of its own', () => {
    const tiles = new LetterTiles();
    tiles.burst(new Vector3(0, 1, 0), 60, () => 0, seeded(3));
    const a = tiles.mesh.geometry.getAttribute('aTile') as InstancedBufferAttribute;
    const glyphs = new Set<number>(), shades = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const g = a.getX(i), shade = a.getY(i);
      expect(Number.isInteger(g)).toBe(true);
      expect(/[a-z#%$@]/.test(ASCII_RAMP[g])).toBe(true);
      expect(shade).toBeGreaterThanOrEqual(0);
      expect(shade).toBeLessThanOrEqual(1);
      glyphs.add(g);
      shades.add(Math.round(shade * 20));
    }
    expect(glyphs.size).toBeGreaterThan(5);
    expect(shades.size).toBeGreaterThan(5);
  });

  it('a bite point under the ground still throws its tiles onto it', () => {
    const tiles = new LetterTiles();
    tiles.burst(new Vector3(0, -2, 0), 8, () => 1, seeded(5));
    for (let i = 0; i < 300; i++) tiles.update(1 / 60);
    for (let i = 0; i < 8; i++) expect(placed(tiles, i).p.y).toBeGreaterThan(1);
  });

  it('never more than the cap: the oldest are thrown again', () => {
    const tiles = new LetterTiles();
    const rnd = seeded(11);
    tiles.burst(new Vector3(0, 1, 0), 150, () => 0, rnd);
    for (let i = 0; i < 300; i++) tiles.update(1 / 60);
    expect(tiles.settled).toBe(true);
    // 30 more at another bite: 160 in all, the 20 oldest taken for it.
    tiles.burst(new Vector3(50, 1, 0), 30, () => 0, rnd);
    expect(tiles.live).toBe(TILE_CAP.high);
    expect(tiles.mesh.count).toBe(TILE_CAP.high);
    for (let i = 0; i < 300; i++) tiles.update(1 / 60);
    let near0 = 0, near50 = 0;
    for (let i = 0; i < TILE_CAP.high; i++) { const { p } = placed(tiles, i); if (Math.abs(p.x) < 2) near0++; else if (Math.abs(p.x - 50) < 2) near50++; }
    expect(near50).toBe(30);
    expect(near0).toBe(130);
    // (The oldest: slots 0..19 went.)
    expect(Math.abs(placed(tiles, 0).p.x - 50)).toBeLessThan(2);
    expect(Math.abs(placed(tiles, 20).p.x)).toBeLessThan(2);
  });

  it('Low: half as many', () => {
    const tiles = new LetterTiles('low');
    tiles.burst(new Vector3(0, 1, 0), 200, () => 0, seeded());
    expect(tiles.live).toBe(TILE_CAP.low);
    expect(tiles.mesh.count).toBe(TILE_CAP.low);
    // High to Low mid-scene: what is over the cap goes at once.
    const hi = new LetterTiles('high');
    hi.burst(new Vector3(0, 1, 0), 150, () => 0, seeded());
    hi.setQuality('low');
    expect(hi.live).toBe(TILE_CAP.low);
    expect(hi.mesh.count).toBe(TILE_CAP.low);
    hi.burst(new Vector3(0, 1, 0), 10, () => 0, seeded());
    expect(hi.live).toBe(TILE_CAP.low);
  });

  it('fade: they shrink out together and the mesh empties; a later burst starts clean', () => {
    const tiles = new LetterTiles();
    tiles.burst(new Vector3(0, 1, 0), 20, () => 0, seeded());
    for (let i = 0; i < 300; i++) tiles.update(1 / 60);
    const full = placed(tiles, 5).s.x;
    tiles.fade(2);
    tiles.update(1);
    const half = placed(tiles, 5).s.x;
    expect(half).toBeLessThan(full * 0.7);
    expect(half).toBeGreaterThan(full * 0.3);
    expect(tiles.live).toBe(20);
    tiles.update(1.01);
    expect(tiles.live).toBe(0);
    expect(tiles.mesh.count).toBe(0);
    expect(tiles.mesh.visible).toBe(false);
    tiles.burst(new Vector3(0, 1, 0), 4, () => 0, seeded());
    expect(tiles.live).toBe(4);
    expect(tiles.mesh.count).toBe(4);
    expect(placed(tiles, 0).s.x).toBeGreaterThanOrEqual(TILE_SIZE[0] - 1e-6);
    // (Tiles thrown after a fade began are not fading.)
    for (let i = 0; i < 600; i++) tiles.update(1 / 60);
    expect(tiles.live).toBe(4);
  });

  it('a tile still in the air when the fade is called fades too', () => {
    const tiles = new LetterTiles();
    tiles.burst(new Vector3(0, 1, 0), 6, () => 0, seeded());
    tiles.fade(0.2);
    for (let i = 0; i < 30; i++) tiles.update(1 / 60);
    expect(tiles.live).toBe(0);
  });

  it('builds nothing per frame, and uploads nothing once every tile is at rest', () => {
    const tiles = new LetterTiles();
    const at = new Vector3(0, 1, 0), rnd = seeded();
    tiles.burst(at, 40, () => 0, rnd);
    tiles.update(1 / 60);
    expect(allocs(() => { for (let i = 0; i < 20; i++) tiles.update(1 / 60); })).toBe(0);
    expect(allocs(() => tiles.burst(at, 12, () => 0, rnd))).toBe(0);
    for (let i = 0; i < 400; i++) tiles.update(1 / 60);
    expect(tiles.settled).toBe(true);
    const v = tiles.mesh.instanceMatrix.version;
    for (let i = 0; i < 10; i++) tiles.update(1 / 60);
    expect(tiles.mesh.instanceMatrix.version).toBe(v);
    tiles.fade(1);
    expect(allocs(() => { for (let i = 0; i < 20; i++) tiles.update(1 / 60); })).toBe(0);
    expect(tiles.mesh.instanceMatrix.version).toBeGreaterThan(v);
  });

  it('dispose frees its own geometry and material, never the shared glyph strip', () => {
    const tiles = new LetterTiles();
    let geo = 0, mat = 0;
    tiles.mesh.geometry.addEventListener('dispose', () => { geo++; });
    tiles.material.addEventListener('dispose', () => { mat++; });
    tiles.dispose();
    expect([geo, mat]).toEqual([1, 1]);
    expect(tiles.mesh.parent).toBeNull();
  });
});
