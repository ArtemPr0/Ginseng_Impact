import { describe, expect, it, vi } from 'vitest';

// Counts every Color, Vector3, Quaternion, Euler and Matrix4 built while the spill updates (fxAlloc.test.ts's way).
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

import { Matrix4, Vector3, type InstancedMesh } from 'three';
import {
  DROP_SIZE, LetterSpill, POOL, SIGHT, SPILL_CAP, SPILL_G, SPILL_LIFT, SPILL_RED, SPLAT, SPURT, dropFlight, dropStep, seep, spillFade, type Drop,
} from './LetterSpill';

const allocs = (fn: () => void): number => { const before = made.n; fn(); return made.n - before; };

/** A repeatable 0..1 stream. */
function seeded(seed = 7): () => number {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

const drop = (over: Partial<Drop> = {}): Drop => ({ x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, wait: 0, ...over });

/**
 * Every instance of a mesh that is drawn at all (a size over nothing): where it is and how big along its own axes.
 * (Read from the matrix's columns: three's decompose calls a matrix of no size one of size 1.)
 */
function shown(mesh: InstancedMesh): Array<{ i: number; p: Vector3; s: Vector3 }> {
  const out: Array<{ i: number; p: Vector3; s: Vector3 }> = [];
  const m = new Matrix4();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    const e = m.elements;
    const s = new Vector3(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
    if (Math.max(s.x, s.y, s.z) > 1e-6) out.push({ i, p: new Vector3(e[12], e[13], e[14]), s });
  }
  return out;
}

const FLAT = () => 2;
const AT = new Vector3(10, 2.3, -4);
/** `seconds` of frames at 60 a second. */
const run = (spill: LetterSpill, seconds: number, rnd: () => number): void => { for (let t = 0; t < seconds; t += 1 / 60) spill.update(1 / 60, rnd); };

describe('dropStep: a bead of the spill thrown from the bite (the playtest of 2026-12-28)', () => {
  it('waits its turn in the wound, then flies as a thrown thing does: its pace sideways, real gravity on its fall', () => {
    const d = drop({ vx: 2, vy: 3, vz: -1, wait: 0.1 });
    expect(dropStep(d, 0.06, 0)).toBe(false);
    expect([d.x, d.y, d.z]).toEqual([0, 1, 0]);
    // (The rest of its wait is over 0.04 s into this step: it flies the other 0.02.)
    expect(dropStep(d, 0.06, 0)).toBe(false);
    expect(d.x).toBeCloseTo(2 * 0.02, 9);
    expect(d.z).toBeCloseTo(-1 * 0.02, 9);
    expect(d.y).toBeCloseTo(1 + 3 * 0.02 - 0.5 * SPILL_G * 0.02 * 0.02, 9);
    expect(d.vy).toBeCloseTo(3 - SPILL_G * 0.02, 9);
    expect(SPILL_G).toBeCloseTo(9.8, 5);
  });

  it('lands once, on the ground, and says so; one long frame does not put it through', () => {
    const d = drop({ y: 0.5, vy: 1 });
    let landed = 0, steps = 0;
    while (steps++ < 600 && !landed) if (dropStep(d, 1 / 60, 0.2)) landed = steps;
    expect(landed).toBeGreaterThan(0);
    expect(d.y).toBe(0.2);
    const long = drop({ y: 0.5, vy: -1 });
    expect(dropStep(long, 0.5, 0.2)).toBe(true);
    expect(long.y).toBe(0.2);
  });

  it('dropFlight: how long it is in the air, from a wound on the ground or at a standing neck', () => {
    for (const [y, vy] of [[0.3, 3.2], [1.5, 0.6], [1.5, -0.5]] as const) {
      const d = drop({ y, vy, vx: 1 });
      const t = dropFlight(d, 0);
      let at = 0;
      for (let k = 0; k < 6000; k++) { at += 1e-3; if (dropStep(d, 1e-3, 0)) break; }
      expect(at).toBeCloseTo(t, 2);
    }
  });
});

describe('seep: a stain spreading on the ground', () => {
  it('nothing at first, fast then slow, never past its size, never shrinking', () => {
    expect(seep(0, 0.3, 1.5)).toBe(0);
    let last = 0;
    for (let t = 0; t <= 12; t += 0.05) {
      const r = seep(t, 0.3, 1.5);
      expect(r).toBeGreaterThanOrEqual(last);
      expect(r).toBeLessThanOrEqual(0.3);
      last = r;
    }
    expect(seep(1.5, 0.3, 1.5)).toBeGreaterThan(0.3 * 0.6);
    expect(seep(12, 0.3, 1.5)).toBeGreaterThan(0.3 * 0.99);
  });
});

describe('spillFade: drying out', () => {
  it('whole at first, gone at the end, never growing back', () => {
    expect(spillFade(0, 4)).toBe(1);
    expect(spillFade(4, 4)).toBe(0);
    expect(spillFade(9, 4)).toBe(0);
    let last = 1;
    for (let t = 0; t <= 4; t += 0.1) { const k = spillFade(t, 4); expect(k).toBeLessThanOrEqual(last + 1e-12); last = k; }
  });
});

describe('LetterSpill: letters bursting out of the bite and pooling (no red rectangles)', () => {
  it('the user\'s red; round beads and round stains, never a quad; nothing drawn until a burst', () => {
    const spill = new LetterSpill();
    expect(SPILL_RED).toBe(0xe2262b);
    for (const mesh of [spill.spray, spill.pool]) {
      expect(mesh.geometry.type).not.toBe('PlaneGeometry');
      expect(mesh.geometry.getAttribute('position').count).toBeGreaterThan(12);
      expect(mesh.visible).toBe(false);
      expect(mesh.count).toBe(0);
      expect(mesh.parent).toBe(spill.root);
    }
    expect(spill.live).toBe(0);
    expect(spill.settled).toBe(true);
    // A bead is about a letter's cell at a few metres; no bigger than a fist.
    expect(DROP_SIZE[0]).toBeGreaterThanOrEqual(0.04);
    expect(DROP_SIZE[1]).toBeLessThanOrEqual(0.12);
  });

  it('a burst is a spurt: its beads leave the wound one after another, up and out in one stream, the first the fastest', () => {
    const spill = new LetterSpill();
    const rnd = seeded(3);
    spill.burst(new Vector3(10, 2.3, -4), 10, FLAT, rnd);
    expect(spill.flying).toBeGreaterThanOrEqual(10);
    expect(spill.spray.visible).toBe(true);
    // A moment later: none has gone down through the wound, most are on their way, and they are strung out along one
    // heading (a stream), not thrown all round (a ring).
    run(spill, 0.25, rnd);
    const beads = shown(spill.spray).filter((b) => b.p.y > 2 + SPILL_LIFT + 0.05);
    expect(beads.length).toBeGreaterThanOrEqual(8);
    const far = beads.filter((b) => Math.hypot(b.p.x - 10, b.p.z + 4) > 0.25);
    expect(far.length).toBeGreaterThanOrEqual(5);
    const heads = far.map((b) => Math.atan2(b.p.z + 4, b.p.x - 10));
    const mx = heads.reduce((a, h) => a + Math.cos(h), 0) / heads.length, mz = heads.reduce((a, h) => a + Math.sin(h), 0) / heads.length;
    // (How tightly the headings agree: 1 a single line, 0 a ring.)
    expect(Math.hypot(mx, mz)).toBeGreaterThan(0.9);
    const dists = far.map((b) => Math.hypot(b.p.x - 10, b.p.z + 4));
    expect(Math.max(...dists) - Math.min(...dists)).toBeGreaterThan(0.15);
    // No bead is thrown faster than the strongest spurt.
    for (const d of dists) expect(d).toBeLessThan(SPURT.speed[1] * 0.3);
  });

  it('a bead is drawn longer along its flight: a streak of letters, not a dot', () => {
    const spill = new LetterSpill();
    const rnd = seeded(5);
    spill.burst(AT, 10, FLAT, rnd);
    run(spill, 0.2, rnd);
    const beads = shown(spill.spray).filter((b) => b.p.y > 2 + SPILL_LIFT + 0.05);
    expect(beads.length).toBeGreaterThan(3);
    for (const b of beads) {
      expect(b.s.z).toBeGreaterThan(b.s.x * 1.2);
      expect(b.s.x).toBeGreaterThanOrEqual(DROP_SIZE[0] - 1e-6);
      expect(b.s.x).toBeLessThanOrEqual(DROP_SIZE[1] + 1e-6);
    }
  });

  it('the beads fall back within two seconds, and those that land clear of the pool leave their marks on the ground', () => {
    const spill = new LetterSpill();
    const rnd = seeded(11);
    spill.burst(AT, 10, FLAT, rnd);
    run(spill, 2.2, rnd);
    expect(spill.flying).toBe(0);
    const marks = shown(spill.spray);
    expect(marks.length).toBeGreaterThanOrEqual(3);
    for (const m of marks) {
      // Flat on the ground (a hair over it), round, within reach of a spurt.
      expect(m.p.y).toBeGreaterThan(2);
      expect(m.p.y).toBeLessThan(2 + SPILL_LIFT + 0.03);
      expect(m.s.y).toBeLessThan(0.02);
      expect(Math.hypot(m.p.x - AT.x, m.p.z - AT.z)).toBeLessThan(3.2);
      expect(m.s.x).toBeGreaterThan(0.03);
      expect(m.s.x).toBeLessThan(0.45);
    }
  });

  it('the pool: one piece under the bite, on the ground, from nothing; it seeps outward and is wider after eight spurts than after two', () => {
    const half = (l: { s: Vector3 }): number => Math.min(l.s.x, l.s.z) / 2;
    const extent = (spill: LetterSpill): number => Math.max(0, ...shown(spill.pool).map((l) => Math.hypot(l.p.x - AT.x, l.p.z - AT.z) + Math.max(l.s.x, l.s.z) / 2));
    const play = (bursts: number): LetterSpill => {
      const spill = new LetterSpill();
      const rnd = seeded(21);
      for (let k = 0; k < bursts; k++) { spill.burst(AT, 10, FLAT, rnd); run(spill, 0.4, rnd); }
      return spill;
    };
    const start = new LetterSpill();
    const rnd0 = seeded(21);
    start.burst(AT, 10, FLAT, rnd0);
    start.update(1 / 60, rnd0);
    // (It starts as nothing: a pool does not appear whole.)
    expect(extent(start)).toBeLessThan(0.12);
    const two = play(2), eight = play(8);
    run(two, 8, seeded(1));
    run(eight, 8, seeded(1));
    expect(extent(two)).toBeGreaterThan(0.18);
    expect(extent(eight)).toBeGreaterThan(extent(two) + 0.25);
    expect(extent(eight)).toBeLessThan(POOL.reach * (POOL.off[1] + POOL.size[1]) + POOL.run * POOL.runStep + 0.2);
    const lobes = shown(eight.pool);
    expect(lobes.length).toBeGreaterThanOrEqual(8);
    expect(eight.lobes).toBe(lobes.length);
    for (const l of lobes) {
      expect(l.p.y).toBeGreaterThan(2);
      expect(l.p.y).toBeLessThan(2 + SPILL_LIFT + 0.03);
      expect(l.s.y).toBeLessThan(0.02);
    }
    // One piece (a puddle, not a scatter of spots): from its biggest lobe every other is reached through lobes
    // that overlap.
    const big = lobes.reduce((a, l) => (half(l) > half(a) ? l : a));
    const reached = new Set([big]);
    for (let grew = true; grew;) {
      grew = false;
      for (const l of lobes) {
        if (reached.has(l)) continue;
        for (const r of reached) if (Math.hypot(l.p.x - r.p.x, l.p.z - r.p.z) < (half(l) + half(r)) * 0.95) { reached.add(l); grew = true; break; }
      }
    }
    expect(reached.size).toBe(lobes.length);
    // The biggest is under the wound, and most of the pool.
    expect(Math.hypot(big.p.x - AT.x, big.p.z - AT.z)).toBeLessThan(0.05);
    expect(half(big)).toBeGreaterThan(extent(eight) * 0.4);
    // Uneven: it reaches further one way than another. No single disc.
    const reach = (a: number): number => Math.max(...lobes.map((l) => (l.p.x - AT.x) * Math.cos(a) + (l.p.z - AT.z) * Math.sin(a) + half(l)));
    const reaches = Array.from({ length: 16 }, (_, k) => reach((k / 16) * Math.PI * 2));
    expect(Math.max(...reaches) / Math.min(...reaches)).toBeGreaterThan(1.2);
    expect(lobes.some((l) => l.s.x < l.s.z * 0.9)).toBe(true);
    // (Both still growing two seconds after their last spurt would be a pool that never rests.)
    expect(eight.settled).toBe(true);
  });

  it('a bite at a standing neck: the pool is on the ground under it, and the spurt goes out more than up', () => {
    const spill = new LetterSpill();
    const rnd = seeded(31);
    const neck = new Vector3(0, 2 + 1.3, 0);
    spill.burst(neck, 10, FLAT, rnd);
    run(spill, 0.2, rnd);
    for (const b of shown(spill.spray)) expect(b.p.y).toBeLessThan(2 + 1.3 + 0.35);
    run(spill, 3, rnd);
    for (const l of shown(spill.pool)) expect(l.p.y).toBeLessThan(2 + SPILL_LIFT + 0.03);
    expect(shown(spill.pool).length).toBeGreaterThan(0);
  });

  it('a wound under the ground still throws its beads from over it', () => {
    const spill = new LetterSpill();
    const rnd = seeded(2);
    spill.burst(new Vector3(0, 1.2, 0), 10, FLAT, rnd);
    run(spill, 0.1, rnd);
    for (const b of shown(spill.spray)) expect(b.p.y).toBeGreaterThanOrEqual(2);
  });

  it('never more than its caps; past them the oldest marks are thrown again and the pool keeps every lobe', () => {
    const spill = new LetterSpill();
    const rnd = seeded(41);
    let lobes = 0;
    for (let k = 0; k < 60; k++) {
      spill.burst(k % 2 ? AT : new Vector3(AT.x + 4, AT.y, AT.z), 10, FLAT, rnd);
      run(spill, 0.4, rnd);
      expect(spill.flying).toBeLessThanOrEqual(SPILL_CAP.high.drops);
      expect(spill.splats).toBeLessThanOrEqual(SPILL_CAP.high.splats);
      expect(spill.lobes).toBeLessThanOrEqual(SPILL_CAP.high.lobes);
      expect(spill.lobes).toBeGreaterThanOrEqual(lobes);
      lobes = spill.lobes;
    }
    expect(spill.splats).toBe(SPILL_CAP.high.splats);
    expect(spill.lobes).toBeLessThanOrEqual(2 * POOL.perSource);
    expect(spill.live).toBe(spill.flying + spill.splats + spill.lobes);
  });

  it('Low: fewer of everything, at once', () => {
    const spill = new LetterSpill('low');
    const rnd = seeded(43);
    for (let k = 0; k < 40; k++) { spill.burst(AT, 10, FLAT, rnd); run(spill, 0.4, rnd); }
    expect(spill.splats).toBeLessThanOrEqual(SPILL_CAP.low.splats);
    expect(spill.flying).toBeLessThanOrEqual(SPILL_CAP.low.drops);
    const high = new LetterSpill();
    const rnd2 = seeded(43);
    for (let k = 0; k < 40; k++) { high.burst(AT, 10, FLAT, rnd2); run(high, 0.4, rnd2); }
    expect(high.splats).toBeGreaterThan(SPILL_CAP.low.splats);
    high.setQuality('low');
    expect(high.splats).toBeLessThanOrEqual(SPILL_CAP.low.splats);
    expect(SPILL_CAP.low.drops).toBeLessThan(SPILL_CAP.high.drops);
  });

  it('fade: all of it dries out together and both meshes empty; a later burst starts clean', () => {
    const spill = new LetterSpill();
    const rnd = seeded(51);
    for (let k = 0; k < 6; k++) { spill.burst(AT, 10, FLAT, rnd); run(spill, 0.4, rnd); }
    const before = Math.max(...shown(spill.pool).map((l) => l.s.z));
    spill.fade(4);
    expect(spill.settled).toBe(false);
    run(spill, 2, rnd);
    expect(Math.max(...shown(spill.pool).map((l) => l.s.z))).toBeLessThan(before * 0.75);
    run(spill, 2.1, rnd);
    expect(spill.live).toBe(0);
    expect(spill.settled).toBe(true);
    for (const mesh of [spill.spray, spill.pool]) { expect(mesh.visible).toBe(false); expect(mesh.count).toBe(0); }
    spill.burst(AT, 10, FLAT, rnd);
    run(spill, 3, rnd);
    expect(spill.lobes).toBeGreaterThan(0);
    expect(spill.lobes).toBeLessThanOrEqual(POOL.perSource);
    // (What is thrown after a fade was asked for does not fade with it.)
    const again = new LetterSpill();
    again.burst(AT, 10, FLAT, rnd);
    run(again, 1, rnd);
    again.fade(1);
    again.burst(new Vector3(AT.x + 5, AT.y, AT.z), 10, FLAT, rnd);
    run(again, 4, rnd);
    expect(again.lobes).toBeGreaterThan(0);
    for (const l of shown(again.pool)) expect(Math.abs(l.p.x - (AT.x + 5))).toBeLessThan(2);
    // (And a wound that spills again while its old pool dries has a new pool, which stays.)
    const same = new LetterSpill();
    same.burst(AT, 10, FLAT, rnd);
    run(same, 1, rnd);
    same.fade(1);
    same.burst(AT, 10, FLAT, rnd);
    run(same, 4, rnd);
    expect(same.lobes).toBeGreaterThan(0);
    expect(same.lobes).toBeLessThanOrEqual(POOL.perSource);
  });

  it('builds nothing per frame, and does nothing at all once every bead is down and every stain has spread', () => {
    const spill = new LetterSpill();
    const rnd = seeded(61);
    spill.burst(AT, 10, FLAT, rnd);
    spill.update(1 / 60, rnd);
    expect(allocs(() => { for (let k = 0; k < 120; k++) spill.update(1 / 60, rnd); })).toBe(0);
    expect(allocs(() => spill.burst(AT, 10, FLAT, rnd))).toBe(0);
    run(spill, 20, rnd);
    expect(spill.settled).toBe(true);
    expect(spill.live).toBeGreaterThan(0);
    const sv = spill.spray.instanceMatrix.version, pv = spill.pool.instanceMatrix.version;
    spill.update(1 / 60, rnd);
    expect(spill.spray.instanceMatrix.version).toBe(sv);
    expect(spill.pool.instanceMatrix.version).toBe(pv);
  });

  it('from far off a bead is drawn bigger, so it still fills a letter\'s cell; never more than SIGHT.most times', () => {
    const near = new LetterSpill(), far = new LetterSpill(), veryFar = new LetterSpill();
    const perMetre = 0.0074;
    near.sight(new Vector3(AT.x, AT.y, AT.z + 3), perMetre);
    far.sight(new Vector3(AT.x, AT.y, AT.z + 16), perMetre);
    veryFar.sight(new Vector3(AT.x, AT.y, AT.z + 400), perMetre);
    for (const s of [near, far, veryFar]) { const rnd = seeded(71); s.burst(AT, 10, FLAT, rnd); run(s, 0.2, rnd); }
    const width = (s: LetterSpill): number => Math.min(...shown(s.spray).filter((b) => b.p.y > 2.1).map((b) => b.s.x));
    expect(width(near)).toBeLessThanOrEqual(DROP_SIZE[1] + 1e-6);
    expect(width(far)).toBeGreaterThanOrEqual(15 * perMetre * SIGHT.cells - 1e-6);
    expect(width(veryFar)).toBeLessThanOrEqual(DROP_SIZE[1] * SIGHT.most + 1e-6);
    // (Told nothing of the eye: as made.)
    const plain = new LetterSpill();
    const rnd = seeded(71);
    plain.burst(AT, 10, FLAT, rnd);
    run(plain, 0.2, rnd);
    expect(width(plain)).toBeLessThanOrEqual(DROP_SIZE[1] + 1e-6);
  });

  // The review of 2026-12-28. A mark the pool has grown over lies a centimetre under it; drawn into the mask after
  // the pool it wrote its own level there, and the middle of the puddle was black cells with loose letters.
  it('register: the beads and their marks go into the mask before the pool, so the pool is the pool wherever it lies', () => {
    const spill = new LetterSpill();
    const added: Array<{ root: unknown; mark?: string; reach?: number; amount: () => number }> = [];
    spill.register({ add: (root, opts) => { added.push({ root, ...opts }); } });
    expect(added.map((a) => a.root)).toEqual([spill.spray, spill.pool]);
    expect(added.map((a) => a.mark)).toEqual(['spray', 'blood']);
    // Nothing to draw until there is something; far-flung beads are never culled by where the mesh's origin is.
    expect(added.map((a) => a.amount())).toEqual([0, 0]);
    for (const a of added) expect(a.reach).toBeGreaterThan(1e4);
    const rnd = seeded(81);
    spill.burst(AT, 10, FLAT, rnd);
    run(spill, 0.2, rnd);
    expect(added.map((a) => a.amount())).toEqual([1, 1]);
    spill.fade(0.5);
    run(spill, 0.7, rnd);
    expect(added.map((a) => a.amount())).toEqual([0, 0]);
  });

  it('a mark is not left under the pool: one the pool grows over goes, its slot free for the next', () => {
    const spill = new LetterSpill();
    const rnd = seeded(83);
    // The first pulses: the pool is nothing yet, so the drips and slow beads leave their marks right by the wound.
    const near = (): number => shown(spill.spray).filter((m) => m.s.y < 0.02 && Math.hypot(m.p.x - AT.x, m.p.z - AT.z) < 0.25).length;
    spill.burst(AT, 10, FLAT, rnd);
    let seen = 0;
    for (let i = 0; i < 30; i++) { run(spill, 0.04, rnd); seen = Math.max(seen, near()); }
    expect(seen).toBeGreaterThan(0);
    for (let k = 0; k < 9; k++) { spill.burst(AT, 10, FLAT, rnd); run(spill, 0.5, rnd); }
    run(spill, 6, rnd);
    expect(near()).toBe(0);
    expect(spill.splats).toBe(shown(spill.spray).filter((m) => m.s.y < 0.02).length);
  });

  it('from far off a mark on the ground is bigger too, or the letters would vanish as they land', () => {
    const perMetre = 0.0074;
    const width = (s: LetterSpill): number => Math.min(...shown(s.spray).filter((m) => m.s.y < 0.02).map((m) => Math.max(m.s.x, m.s.z)));
    const land = (eyeZ: number | null): LetterSpill => {
      const s = new LetterSpill();
      if (eyeZ !== null) s.sight(new Vector3(AT.x, AT.y + 3, AT.z + eyeZ), perMetre);
      const rnd = seeded(91);
      s.burst(AT, 10, FLAT, rnd);
      run(s, 2.2, rnd);
      return s;
    };
    const near = land(3), far = land(14), plain = land(null);
    expect(width(plain)).toBeLessThan(0.1);
    expect(width(near)).toBeLessThan(0.16);
    // (About two cells across from fourteen metres: the cell is taller than wide, and the mark lies flat.)
    expect(width(far)).toBeGreaterThan(13 * perMetre * SIGHT.cells * 1.5);
    expect(width(far)).toBeLessThanOrEqual(DROP_SIZE[1] * SPLAT.size[1] * 2 * SIGHT.most + 1e-6);
  });

  it('on a slope every mark lies on the ground where it landed, not at the height of somewhere else', () => {
    const slope = (x: number, z: number): number => 2 + 0.3 * (x - AT.x) - 0.2 * (z - AT.z);
    const spill = new LetterSpill();
    const rnd = seeded(95);
    for (let k = 0; k < 4; k++) { spill.burst(new Vector3(AT.x, 2 + 1.3, AT.z), 10, slope, rnd); run(spill, 0.5, rnd); }
    run(spill, 2.5, rnd);
    const marks = shown(spill.spray).filter((m) => m.s.y < 0.02);
    expect(marks.length).toBeGreaterThan(8);
    for (const m of marks) expect(Math.abs(m.p.y - SPILL_LIFT - slope(m.p.x, m.p.z))).toBeLessThan(0.05);
  });

  it('dispose frees its geometry and both materials, and leaves the scene', () => {
    const spill = new LetterSpill();
    const geo = vi.spyOn(spill.spray.geometry, 'dispose');
    const a = vi.spyOn(spill.spray.material as { dispose(): void }, 'dispose'), b = vi.spyOn(spill.pool.material as { dispose(): void }, 'dispose');
    spill.dispose();
    expect(geo).toHaveBeenCalled();
    expect(a).toHaveBeenCalled();
    expect(b).toHaveBeenCalled();
    expect(spill.root.parent).toBeNull();
  });
});
