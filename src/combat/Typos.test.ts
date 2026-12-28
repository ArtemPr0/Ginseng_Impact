import { describe, expect, it } from 'vitest';
import { ENEMY_DEFS } from '../data/enemies';
import { ASCII } from '../data/world';
import { ASCII_CHURCH, FENCE } from '../world/AsciiRealm';
import {
  swooshes,
  animStride, BURN_DPS, BURN_LOOK, BURN_REACH, BURN_SLOW, BURN_SPREAD, BURN_TICK, burnChar, burnGlow, burning, burnTick, EMBERS, isTypo, RUNNER, runnerOf,
  spawnGate, spreadTargets, STREET, viaStreet, type SpawnGate,
} from './Typos';

type Aura = { element: string; gauge: number } | null;
const mob = (x: number, z: number, o: { flammable?: boolean; aura?: Aura; alive?: boolean } = {}) =>
  ({ pos: { x, z }, alive: o.alive ?? true, def: { flammable: o.flammable ?? true }, aura: o.aura ?? null });
const BLOOD: Aura = { element: 'blood', gauge: 6 };

describe('who is a typo', () => {
  it('the five kinds, and nothing else', () => {
    for (const k of ['typo', 'typo-teal', 'typo-gold', 'typo-red', 'typo-blue']) expect(isTypo(k), k).toBe(true);
    for (const k of ['dokkaebi', 'grave-skeleton', 'typography', 'beast']) expect(isTypo(k), k).toBe(false);
  });
});

// The playtest of 2026-12-27, the fifth look: "copy exactly how it is on the reels i sent you". The reel's horde
// (DhGcxAGzOlX) wears striped shirts: black and white, teal, gold, and the two pilgrims turned keep their own red and
// blue. (They were every one a sickly green from the third look of 12-26, when a typo was a dozen coarse cells and
// only a colour could say what it was; at the reels' cell a figure is a figure.)
describe('the infected wear the reels\' shirts', () => {
  const rgb = (t: number) => [(t >> 16) & 255, (t >> 8) & 255, t & 255];
  it('the striped body as it was made, black and white; the pilgrims turned in their own red and blue: no tint', () => {
    for (const k of ['typo', 'typo-red', 'typo-blue'] as const) expect(ENEMY_DEFS[k].tint, k).toBeUndefined();
    expect(ENEMY_DEFS['typo-red'].model).toBe('pilgrim-red');
    expect(ENEMY_DEFS['typo-blue'].model).toBe('pilgrim-blue');
  });
  it('a teal shirt and a gold one on the striped body', () => {
    const [tr, tg, tb] = rgb(ENEMY_DEFS['typo-teal'].tint!);
    expect(Math.min(tg, tb)).toBeGreaterThan(190);
    expect(tr).toBeLessThan(Math.min(tg, tb) * 0.5);
    const [gr, gg, gb] = rgb(ENEMY_DEFS['typo-gold'].tint!);
    expect(Math.min(gr, gg)).toBeGreaterThan(190);
    expect(gb).toBeLessThan(Math.min(gr, gg) * 0.5);
    expect(gr).toBeGreaterThan(gg);
  });
  it('each glows by its own cloth, bright enough to be letters in the night', () => {
    for (const k of ['typo', 'typo-teal', 'typo-gold', 'typo-red', 'typo-blue'] as const) expect(ENEMY_DEFS[k].glow, k).toBeGreaterThanOrEqual(0.8);
  });
});

describe('burning: a flammable mob under the blood aura', () => {
  it('needs both: the flag and the aura (so a guest reads it off the host\'s snapshot)', () => {
    expect(burning(mob(0, 0, { aura: BLOOD }))).toBe(true);
    expect(burning(mob(0, 0))).toBe(false);
    expect(burning(mob(0, 0, { aura: { element: 'rot', gauge: 6 } }))).toBe(false);
    expect(burning(mob(0, 0, { flammable: false, aura: BLOOD }))).toBe(false);
    // (Sir Aldric's blade lights a typo; it lights nothing that is not flammable.)
    expect(burning({ def: ENEMY_DEFS.typo, aura: BLOOD })).toBe(true);
    expect(burning({ def: ENEMY_DEFS.dokkaebi, aura: BLOOD })).toBe(false);
  });

  it('takes two fifths of its full health a second, in half-second ticks: dead in two and a half seconds', () => {
    expect([BURN_DPS, BURN_TICK]).toEqual([0.4, 0.5]);
    let acc = 0, hp = 240, t = 0, ticks = 0;
    while (hp > 0 && t < 10) {
      const r = burnTick(acc, 1 / 60, 240);
      acc = r.acc; hp -= r.damage; ticks += r.ticks; t += 1 / 60;
      if (r.ticks) expect(r.damage).toBeCloseTo(48, 6);
      else expect(r.damage).toBe(0);
    }
    expect(ticks).toBe(5);
    expect(t).toBeGreaterThan(2.45);
    expect(t).toBeLessThan(2.6);
  });

  it('a long step pays every tick it spans and keeps the remainder', () => {
    const r = burnTick(0.2, 1.4, 100);
    expect(r.ticks).toBe(3);
    expect(r.damage).toBeCloseTo(3 * 0.4 * 0.5 * 100, 6);
    expect(r.acc).toBeCloseTo(0.1, 6);
    expect(burnTick(0, 0.1, 100)).toEqual({ acc: 0.1, ticks: 0, damage: 0 });
  });

  it('slows it to a little over half its pace', () => {
    expect(BURN_SLOW).toBe(0.55);
  });

  it('lights up to two neighbours a tick, the nearest within 1.4 m that are not yet alight', () => {
    expect([BURN_REACH, BURN_SPREAD]).toEqual([1.4, 2]);
    const src = mob(0, 0, { aura: BLOOD });
    const a = mob(1.3, 0), b = mob(0, -0.6), c = mob(0.9, 0.2), far = mob(1.5, 0);
    const pack = [src, a, far, b, c];
    expect(spreadTargets(src, pack)).toEqual([b, c]);
    expect(spreadTargets(src, pack, 1.4, 1)).toEqual([b]);
    expect(spreadTargets(src, pack, 1.4, 5)).toEqual([b, c, a]);
    expect(spreadTargets(src, pack, 3, 9)).toEqual([b, c, a, far]);
  });

  it('never the dead, the burning, the fireproof, or itself', () => {
    const src = mob(0, 0, { aura: BLOOD });
    const dead = mob(0.3, 0, { alive: false }), lit = mob(0.4, 0, { aura: BLOOD }), stone = mob(0.5, 0, { flammable: false }), ok = mob(0.6, 0);
    expect(spreadTargets(src, [src, dead, lit, stone, ok])).toEqual([ok]);
    expect(spreadTargets(src, [src])).toEqual([]);
  });

  it('glows orange, flickering round 2.2, and chars as it burns', () => {
    expect(BURN_LOOK.color).toBe(0xff6a14);
    expect(BURN_LOOK.intensity).toBe(2.2);
    let lo = Infinity, hi = -Infinity;
    for (let t = 0; t < 4; t += 1 / 60) { const g = burnGlow(t, 7); lo = Math.min(lo, g); hi = Math.max(hi, g); }
    expect(lo).toBeGreaterThan(2.2 * 0.6);
    expect(hi).toBeLessThanOrEqual(2.2 * 1.25);
    expect(hi - lo).toBeGreaterThan(0.4);
    // (Two bodies never flicker in step.)
    expect(burnGlow(1, 1)).not.toBeCloseTo(burnGlow(1, 2), 3);
    expect(burnChar(0)).toBe(0);
    expect(burnChar(1)).toBeGreaterThan(0.2);
    expect(burnChar(60)).toBeLessThan(1);
    expect(burnChar(60)).toBe(burnChar(600));
  });

  it('leaves a small fire where it falls: a couple of tongues, out in a few seconds', () => {
    expect(EMBERS.count).toBeLessThanOrEqual(3);
    expect(EMBERS.r).toBeLessThan(1);
    expect(EMBERS.life[1]).toBeLessThanOrEqual(6);
  });
});

describe('the church street: round the railings, never into them', () => {
  const W = STREET.x - STREET.half, E = STREET.x + STREET.half;
  /** True when a step from a to b passes through either railing. */
  const crosses = (a: { x: number; z: number }, b: { x: number; z: number }): boolean => {
    for (const wx of [W, E]) {
      const da = a.x - wx, db = b.x - wx;
      if (da * db >= 0) continue;
      const z = a.z + (b.z - a.z) * (da / (da - db));
      if (z > STREET.z0 && z < STREET.z1) return true;
    }
    return false;
  };
  /** Walks from `from` to `to` by the router, 0.25 m a step: the path it took (it must arrive). */
  const walk = (from: { x: number; z: number }, to: { x: number; z: number }) => {
    const p = { ...from };
    const path = [{ ...p }];
    for (let i = 0; i < 2000; i++) {
      const d = Math.hypot(to.x - p.x, to.z - p.z);
      if (d < 0.3) return path;
      const via = viaStreet(p, to);
      const l = Math.hypot(via.x - p.x, via.z - p.z) || 1;
      const step = Math.min(0.25, l);
      p.x += ((via.x - p.x) / l) * step; p.z += ((via.z - p.z) / l) * step;
      path.push({ ...p });
    }
    throw new Error(`never arrived: stopped at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  };

  it('is the realm\'s own railing: the panels at x ± 4.2 from the first to the last', () => {
    expect(STREET.x).toBe(ASCII.x);
    expect(STREET.half).toBe(4.2);
    const first = ASCII.z + 22;
    let last = first;
    while (last + FENCE.step <= ASCII_CHURCH.z - 12) last += FENCE.step;
    expect(STREET.z0).toBeCloseTo(first - FENCE.step / 2, 6);
    expect(STREET.z1).toBeCloseTo(last + FENCE.step / 2, 6);
    // (The south gate: the gap between the last panel and the church's front.)
    expect(ASCII_CHURCH.z - 9.7 - STREET.z1).toBeGreaterThan(STREET.margin + 1);
  });

  it('a clear way is walked straight: the place itself comes back', () => {
    const to = { x: -1030, z: 3030 };
    expect(viaStreet({ x: -1020, z: 3010 }, to)).toBe(to);
    const inside = { x: -1001, z: 3040 };
    expect(viaStreet({ x: -999, z: 3025 }, inside)).toBe(inside);
    // North of the railings and south of them nothing is in the way.
    const far = { x: -980, z: 3010 };
    expect(viaStreet({ x: -1020, z: 3012 }, far)).toBe(far);
  });

  it('inside to outside: along the street and out by the nearer gate', () => {
    const to = { x: -1020, z: 3035 };
    const south = viaStreet({ x: -1000, z: 3035 }, to);
    expect(south).not.toBe(to);
    expect(south.x).toBeCloseTo(W, 6);
    expect(south.z).toBeCloseTo(STREET.z1 + STREET.margin, 6);
    const north = viaStreet({ x: -1000, z: 3024 }, { x: -1020, z: 3024 });
    expect(north.x).toBeCloseTo(W, 6);
    expect(north.z).toBeCloseTo(STREET.z0 - STREET.margin, 6);
    // ...and out by the east side for someone in the east field.
    expect(viaStreet({ x: -1000, z: 3040 }, { x: -975, z: 3040 }).x).toBeCloseTo(E, 6);
  });

  it('flank to gate: a typo that came out beside the church goes round the last panel and up the street', () => {
    const from = { x: -1010, z: 3048 }, to = { x: -1000, z: 3035 };
    const gate = viaStreet(from, to);
    expect(gate.x).toBeCloseTo(W, 6);
    expect(gate.z).toBeCloseTo(STREET.z1 + STREET.margin, 6);
    // From the gate the way is clear.
    expect(viaStreet(gate, to)).toBe(to);
    const east = viaStreet({ x: -990, z: 3048 }, to);
    expect(east.x).toBeCloseTo(E, 6);
    // (The one at the door walks straight up it.)
    expect(viaStreet({ x: -1000, z: 3047.5 }, to)).toBe(to);
  });

  it('field to field across the street: round one end, both railings', () => {
    const from = { x: -1015, z: 3040 }, to = { x: -985, z: 3040 };
    const first = viaStreet(from, to);
    expect(first.x).toBeCloseTo(W, 6);
    const second = viaStreet(first, to);
    expect(second.x).toBeCloseTo(E, 6);
    expect(second.z).toBeCloseTo(first.z, 6);
    expect(viaStreet(second, to)).toBe(to);
  });

  it('walked a step at a time it arrives, and no step goes through a railing', () => {
    const routes: Array<[{ x: number; z: number }, { x: number; z: number }]> = [
      [{ x: -1000, z: 3035 }, { x: -1020, z: 3035 }],
      [{ x: -1010, z: 3048 }, { x: -1000, z: 3030 }],
      [{ x: -990, z: 3048 }, { x: -1030, z: 3020 }],
      [{ x: -1015, z: 3040 }, { x: -985, z: 3040 }],
      [{ x: -1003.9, z: 3044.5 }, { x: -1012, z: 3044 }],
      [{ x: -1000, z: 3047.5 }, { x: -1000, z: 3014 }],
      [{ x: -1040, z: 3030 }, { x: -1000, z: 3032 }],
    ];
    for (const [from, to] of routes) {
      const path = walk(from, to);
      for (let i = 1; i < path.length; i++) expect(crosses(path[i - 1], path[i]), `${from.x},${from.z} to ${to.x},${to.z} at step ${i}`).toBe(false);
    }
  });
});

describe('a horde\'s bones move less often far off and out of view', () => {
  it('every frame within 25 m, every second to 45 m, every third beyond', () => {
    expect(animStride(0, true)).toBe(1);
    expect(animStride(24.9, true)).toBe(1);
    expect(animStride(25, true)).toBe(2);
    expect(animStride(44.9, true)).toBe(2);
    expect(animStride(45, true)).toBe(3);
    expect(animStride(200, true)).toBe(3);
  });
  it('every third out of view, from 10 m off', () => {
    expect(animStride(10, false)).toBe(3);
    expect(animStride(20, false)).toBe(3);
    expect(animStride(60, false)).toBe(3);
  });
  it('right by the camera every frame, in view or not: the one point over its head can be off the screen with its body on it (review 8)', () => {
    expect(animStride(0.5, false)).toBe(1);
    expect(animStride(3, false)).toBe(1);
    expect(animStride(9.9, false)).toBe(1);
    expect(animStride(9.9, true)).toBe(1);
  });
});

describe('a capped spawner\'s gate (the risen dead, the typo wave)', () => {
  /** Runs the gate for `seconds`, each spawn alive for `life` seconds: when each came, and the most alive at once. */
  const run = (cap: number, every: () => number, seconds: number, life: number, wait = 0) => {
    const g: SpawnGate = { wait };
    const born: number[] = [];
    let most = 0;
    for (let t = 0; t < seconds; t += 1 / 60) {
      const alive = born.filter((b) => t - b < life).length;
      most = Math.max(most, alive);
      if (spawnGate(g, 1 / 60, alive, cap, every)) born.push(t);
    }
    return { born, most };
  };

  it('never more alive than the cap', () => {
    const r = run(6, () => 0.5, 60, 1e9);
    expect(r.born.length).toBe(6);
    expect(r.most).toBe(6);
  });

  it('one at a time, the interval between them (asked afresh for each)', () => {
    let n = 0;
    const r = run(100, () => 6 + (n++ % 5), 60, 1e9, 3);
    expect(r.born[0]).toBeCloseTo(3, 1);
    for (let i = 1; i < r.born.length; i++) {
      const gap = r.born[i] - r.born[i - 1];
      expect(gap).toBeGreaterThan(5.9);
      expect(gap).toBeLessThan(10.1);
    }
    expect(r.born.length).toBeGreaterThan(5);
  });

  it('refills: at the cap it waits, and the next comes as soon as one falls', () => {
    // Each lives 10 s, one a second, cap 3: three by 2 s, the fourth the moment the first dies at 10 s.
    const r = run(3, () => 1, 14, 10);
    expect(r.born.slice(0, 3).map((b) => Math.round(b))).toEqual([0, 1, 2]);
    expect(r.born[3]).toBeGreaterThan(9.9);
    expect(r.born[3]).toBeLessThan(10.1);
    expect(r.most).toBe(3);
  });

  it('a cap of nothing lets nothing through', () => {
    expect(run(0, () => 0.1, 10, 1).born).toEqual([]);
  });
});

describe('a wave\'s runners', () => {
  it('the same kind, faster and frailer: the host\'s copy of its def', () => {
    expect(RUNNER).toEqual({ speed: 4.2, hp: 160 });
    const r = runnerOf(ENEMY_DEFS['typo-teal']);
    expect(r.kind).toBe('typo-teal');
    expect(r.speed).toBe(4.2);
    expect(r.maxHp).toBe(160);
    expect(r.runner).toBe(true);
    expect(r.tint).toBe(ENEMY_DEFS['typo-teal'].tint);
    expect(r.flammable && r.horde).toBe(true);
    // The kind's own def is untouched, and every runner of a kind shares one copy.
    expect(ENEMY_DEFS['typo-teal'].speed).toBe(0.7);
    expect(ENEMY_DEFS['typo-teal'].runner).toBeUndefined();
    expect(runnerOf(ENEMY_DEFS['typo-teal'])).toBe(r);
    expect(runnerOf(ENEMY_DEFS.typo)).not.toBe(r);
    expect(runnerOf(r)).toBe(r);
  });
});

// The fifth look (2026-12-27), the typo wave seen from above as the reel sees it: every bite and every clutch drew its
// sweep in the air (CombatFx.arc), and two dozen typos laid a field of green crescents over the road. "copy exactly
// how it is on the reels": the reels show bodies and fire, nothing else.
describe('a horde bites without a sweep drawn in the air', () => {
  it('none of the typos draws one; a mob that comes alone still does', () => {
    for (const k of ['typo', 'typo-teal', 'typo-gold', 'typo-red', 'typo-blue'] as const) expect(swooshes(ENEMY_DEFS[k]), k).toBe(false);
    for (const k of ['croc', 'beast', 'troll'] as const) expect(swooshes(ENEMY_DEFS[k]), k).toBe(true);
  });
});
