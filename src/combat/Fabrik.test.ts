import { describe, expect, it } from 'vitest';
import { Chain, coil, fabrik, reachOut } from './Fabrik';

const len = (c: Chain, i: number) => Math.hypot(c.x[i + 1] - c.x[i], c.y[i + 1] - c.y[i], c.z[i + 1] - c.z[i]);

describe('FABRIK (Big Gerald\'s tentacles, the Warden\'s whip; round 2 of the co-op playtest, 2026-11-21)', () => {
  it('a 12-bone chain reaches a target within its length, root fixed, every bone its own length', () => {
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 12, 9);
    fabrik(c, { x: 3, y: 4, z: 2 });
    const n = c.x.length - 1;
    expect(Math.hypot(c.x[n] - 3, c.y[n] - 4, c.z[n] - 2)).toBeLessThan(0.01);
    expect(c.x[0]).toBe(0); expect(c.y[0]).toBe(0); expect(c.z[0]).toBe(0);
    for (let i = 0; i < n; i++) expect(len(c, i)).toBeCloseTo(0.75, 4);
  });
  it('out of reach, it stretches straight toward the target', () => {
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 12, 9);
    fabrik(c, { x: 0, y: 30, z: 0 });
    const n = c.x.length - 1;
    expect(c.y[n]).toBeCloseTo(9, 3);
    expect(Math.abs(c.x[n])).toBeLessThan(1e-6);
  });
});

// The playtest of 2026-11-28: "the tentacle should wrap around the character". The last joints of a chain lie on a
// helix round a body; the rest of it bends to reach where the coil begins.
describe('coil (a chain\'s end wound round a body)', () => {
  it('winds the last joints round the axis at the radius, over a turn, rising, with the root fixed', async () => {
    const { Chain, coil } = await import('./Fabrik');
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0.2, z: 0 }, 24, 9);
    const center = { x: 5, y: 3, z: 1 };
    coil(c, center, { from: 14, radius: 0.45, bottom: -0.7, top: 0.5 });
    expect([c.x[0], c.y[0], c.z[0]]).toEqual([0, 0, 0]);
    let angle = 0, prev: number | null = null;
    for (let i = 14; i <= 24; i++) {
      expect(Math.hypot(c.x[i] - center.x, c.z[i] - center.z)).toBeCloseTo(0.45, 2);
      expect(c.y[i]).toBeGreaterThanOrEqual(center.y - 0.71);
      expect(c.y[i]).toBeLessThanOrEqual(center.y + 0.51);
      const a = Math.atan2(c.z[i] - center.z, c.x[i] - center.x);
      if (prev !== null) angle += Math.abs(Math.atan2(Math.sin(a - prev), Math.cos(a - prev)));
      prev = a;
    }
    expect(angle).toBeGreaterThan(Math.PI * 2);
    expect(c.y[24]).toBeGreaterThan(c.y[14]);
    // No joint farther than a bone and a half from the next: the arm stays whole up to the coil.
    for (let i = 0; i < 24; i++) expect(Math.hypot(c.x[i + 1] - c.x[i], c.y[i + 1] - c.y[i], c.z[i + 1] - c.z[i])).toBeLessThan(c.bones[i] * 1.5);
  });

  it('curl: the last joints roll up into a flat spiral that tightens toward the tip', async () => {
    const { Chain, curl } = await import('./Fabrik');
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 24, 9);
    curl(c, 16, 1.2, { x: 0, y: 1, z: 0 });
    // The tip comes back over the arm: rolled up, not straight out.
    expect(c.x[24]).toBeLessThan(c.x[16] + 1.2);
    expect(c.y[24]).toBeGreaterThan(c.y[16]);
    for (let i = 16; i < 24; i++) expect(Math.hypot(c.x[i + 1] - c.x[i], c.y[i + 1] - c.y[i], c.z[i + 1] - c.z[i])).toBeCloseTo(c.bones[i], 1);
  });
});

// Review 2026-11-29: out of the arm's reach the joint before the coil was snapped onto it, one bone stretched metres.
describe('coil out of reach', () => {
  it('never stretches a bone: the arm reaches out straight toward whom it cannot wind round', () => {
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 32, 13);
    coil(c, { x: 20, y: 0, z: 0 }, { radius: 0.42, bottom: -0.5, top: 0.5, from: 18 });
    for (let i = 0; i < 32; i++) {
      const l = Math.hypot(c.x[i + 1] - c.x[i], c.y[i + 1] - c.y[i], c.z[i + 1] - c.z[i]);
      expect(l).toBeLessThan(c.bones[i] * 1.05);
    }
    expect(c.x[32]).toBeGreaterThan(12);
  });
});

describe('a chain that grows out of a body (Big Gerald\'s stumps, 2026-12-26)', () => {
  const angle = (c: Chain, j: number) => {
    const ux = c.x[j] - c.x[j - 1], uy = c.y[j] - c.y[j - 1], uz = c.z[j] - c.z[j - 1];
    const vx = c.x[j + 1] - c.x[j], vy = c.y[j + 1] - c.y[j], vz = c.z[j + 1] - c.z[j];
    return Math.acos(Math.min(1, (ux * vx + uy * vy + uz * vz) / (Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz))));
  };

  it('`lead` holds its first joints where they are: the chain bends from there on', () => {
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 12, 9);
    c.lead = 3;
    fabrik(c, { x: 1, y: 5, z: 1 });
    for (let j = 0; j <= 3; j++) { expect(c.x[j]).toBeCloseTo(j * 0.75, 9); expect(c.y[j]).toBe(0); expect(c.z[j]).toBe(0); }
    for (let i = 0; i < 12; i++) expect(len(c, i)).toBeCloseTo(0.75, 6);
    expect(Math.hypot(c.x[12] - 1, c.y[12] - 5, c.z[12] - 1)).toBeLessThan(0.05);
  });

  it('`bend` keeps every turn within it, even for a target back behind the root (it curves round, it does not fold)', () => {
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 16, 8);
    c.lead = 1; c.bend = 0.4;
    for (const t of [{ x: -5, y: 2, z: 0 }, { x: -30, y: 0, z: 0 }, { x: 2, y: 3, z: -2 }]) {
      fabrik(c, t);
      for (let j = 1; j < 16; j++) expect(angle(c, j)).toBeLessThan(0.4 + 1e-6);
      for (let i = 0; i < 16; i++) expect(len(c, i)).toBeCloseTo(0.5, 6);
    }
    // (Without it the same reach folds the chain at its root.)
    const free = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 16, 8);
    free.lead = 1;
    fabrik(free, { x: -5, y: 2, z: 0 });
    expect(Math.max(...Array.from({ length: 15 }, (_v, k) => angle(free, k + 1)))).toBeGreaterThan(1);
  });

  it('`clear` keeps every free joint out of what it names', () => {
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 16, 8);
    // A ball 1.5 m across in the straight way to the target.
    c.clear = (k, i) => { const d = Math.hypot(k.x[i] - 3, k.y[i], k.z[i]); if (d < 1.5 && d > 1e-9) { k.x[i] = 3 + ((k.x[i] - 3) / d) * 1.5; k.y[i] = (k.y[i] / d) * 1.5; k.z[i] = (k.z[i] / d) * 1.5; } else if (d <= 1e-9) k.y[i] = 1.5; };
    fabrik(c, { x: 6, y: 0.2, z: 0 });
    for (let j = 1; j <= 16; j++) expect(Math.hypot(c.x[j] - 3, c.y[j], c.z[j])).toBeGreaterThan(1.5 - 0.06);
    expect(Math.hypot(c.x[16] - 6, c.y[16] - 0.2, c.z[16])).toBeLessThan(0.3);
  });

  it('a coil its arm cannot get to (it may not bend that sharply) stretches no bone: it reaches as far as it bends', () => {
    // Growing out along +x, and whom it would wind round is back behind its root, a long way round.
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 32, 13);
    c.lead = 2; c.bend = 0.2;
    coil(c, { x: -7, y: 3, z: 0 }, { from: 18, radius: 0.42, bottom: -0.55, top: 0.5 });
    for (let i = 0; i < 32; i++) expect(len(c, i)).toBeLessThan((13 / 32) * 1.02);
  });

  it('reachOut: round from its stiff start and straight at what it goes for, every bone its length, no turn past its bend', () => {
    // A stump pointing down and out, and what it reaches for: up over it, out to the side, back behind it (Big Gerald, holding).
    for (const target of [{ x: 4, y: 8, z: 2 }, { x: 6, y: 1, z: -3 }, { x: 1, y: 9, z: 4 }, { x: -3, y: 7, z: 3 }, { x: -6, y: 2, z: -1 }]) {
      const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 0.86, y: -0.45, z: 0.25 }, 32, 13);
      c.lead = 2; c.bend = 0.42;
      const lead = [0, 1, 2].map((j) => [c.x[j], c.y[j], c.z[j]]);
      const at = reachOut(c, target);
      [0, 1, 2].forEach((j) => expect([c.x[j], c.y[j], c.z[j]]).toEqual(lead[j]));
      // The joint it names is the last one short of the target, within a bone of it, and the next lies on past it.
      expect(at).toBeGreaterThan(2);
      const d = (j: number) => Math.hypot(c.x[j] - target.x, c.y[j] - target.y, c.z[j] - target.z);
      expect(d(at)).toBeLessThanOrEqual(13 / 32 + 1e-9);
      expect(d(at - 1)).toBeGreaterThan(13 / 32);
      for (let i = 0; i < 32; i++) expect(len(c, i)).toBeCloseTo(13 / 32, 6);
      for (let j = 1; j < 32; j++) expect(angle(c, j)).toBeLessThan(0.42 + 1e-6);
    }
  });

  it('reachOut: -1 for what the chain does not get to in the joints it has, laid toward it all the same', () => {
    const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 32, 13);
    c.lead = 2; c.bend = 0.42;
    expect(reachOut(c, { x: 0, y: 12, z: 0 }, 20)).toBe(-1);
    for (let i = 0; i < 32; i++) expect(len(c, i)).toBeCloseTo(13 / 32, 6);
    // (Its far end has come round to point up at it.)
    expect(c.y[32] - c.y[31]).toBeGreaterThan(0.39);
  });

  it('a chain that may bend only so far still winds round whom it reaches, wherever they are swung (no bone stretched, no fold on the way)', () => {
    for (const center of [{ x: 3, y: 8.5, z: 4 }, { x: 5, y: -1.5, z: 3 }, { x: 1, y: 8.5, z: 3.5 }, { x: 6, y: 6, z: -1 }]) {
      const c = Chain.straight({ x: 0, y: 0, z: 0 }, { x: 0.86, y: -0.45, z: 0.25 }, 32, 13);
      c.lead = 2; c.bend = 0.42;
      expect(coil(c, center, { from: 18, radius: 0.42, bottom: -0.55, top: 0.5 })).toBe(true);
      for (let i = 0; i < 32; i++) expect(len(c, i)).toBeCloseTo(13 / 32, 3);
      // Round them: its last joints on the coil's radius, from their waist to their chest.
      const on = (j: number) => Math.abs(Math.hypot(c.x[j] - center.x, c.z[j] - center.z) - 0.42) < 0.02 && c.y[j] - center.y > -0.56 && c.y[j] - center.y < 0.51;
      const first = c.x.findIndex((_x, j) => on(j));
      expect(first).toBeGreaterThan(2);
      for (let j = first; j <= 32; j++) expect(on(j)).toBe(true);
      expect(32 - first).toBeGreaterThanOrEqual(4);
      // Up to the coil it bends as an arm bends.
      for (let j = 1; j < first - 1; j++) expect(angle(c, j)).toBeLessThan(0.42 + 1e-6);
    }
  });
});
