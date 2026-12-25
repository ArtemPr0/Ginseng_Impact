import { describe, expect, it } from 'vitest';
import { spawnGate, type SpawnGate } from '../combat/Typos';
import { ENEMY_DEFS, TYPO_KINDS, type TypoKind } from '../data/enemies';
import { ITEMS } from '../items/Items';
import { ASCII } from '../data/world';
import {
  COOLDOWN, DOOR, HUNT, isRunner, liveCap, REST, REWARD, RING, runnersIn, SPAWN_EVERY, SPAWNS, spawnEvery, TYPO_CAP, TypoWave, WARNING, waveKind, WAVES,
  type WaveNews,
} from './TypoWave';

/**
 * A whole wave event played against the spawner's own gate: each typo lives `life` seconds after it comes. What came
 * (by wave, runners marked, when), the most alive at once, and the news in order.
 */
function play(cap: number, life = 30, o: { leaveAt?: number; wipeAt?: number; seconds?: number } = {}) {
  const w = new TypoWave();
  const gate: SpawnGate = { wait: 0 };
  const alive: number[] = [];
  const came: Array<{ wave: number; runner: boolean; t: number }> = [];
  const news: Array<{ n: Exclude<WaveNews, null>; t: number }> = [];
  let most = 0, seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  expect(w.start()).toBe(true);
  const dt = 1 / 30;
  let t = 0;
  for (; t < (o.seconds ?? 600) && w.active; t += dt) {
    for (let i = alive.length - 1; i >= 0; i--) if (t - alive[i] >= life) alive.splice(i, 1);
    const n = w.update(dt, { alive: alive.length, present: !(o.leaveAt !== undefined && t >= o.leaveAt), wiped: o.wipeAt !== undefined && t >= o.wipeAt });
    if (n) news.push({ n, t });
    if (w.toCome > 0 && spawnGate(gate, dt, alive.length, cap, () => spawnEvery(rnd))) {
      came.push({ wave: w.wave, runner: w.nextRuns, t });
      w.spawned();
      alive.push(t);
    }
    most = Math.max(most, alive.length);
  }
  return { w, came, news, most, t };
}

describe('the typo wave\'s schedule', () => {
  it('three waves of 5, 15 and 40, a quarter of the second and two fifths of the third running', () => {
    expect(WAVES.map((w) => w.count)).toEqual([5, 15, 40]);
    expect(WAVES.map((w) => w.runners)).toEqual([0, 0.25, 0.4]);
    expect([runnersIn(0), runnersIn(1), runnersIn(2)]).toEqual([0, 4, 16]);
    for (let w = 0; w < 3; w++) {
      let n = 0;
      for (let i = 0; i < WAVES[w].count; i++) if (isRunner(w, i)) n++;
      expect(n).toBe(runnersIn(w));
      expect(Math.abs(n / WAVES[w].count - WAVES[w].runners)).toBeLessThan(0.03);
    }
    // (Spread through a wave, never all at its end: one of the third's first three runs.)
    expect([0, 1, 2].some((i) => isRunner(2, i))).toBe(true);
    expect(isRunner(7, 0)).toBe(false);
  });

  it('a live cap by the machine: 36 on High, 18 on Low, 20 in co-op (never more than the host\'s own)', () => {
    // (Measured in the Gorge, scripts/perf/play/typo-horde.js, 2026-12-25: 48 in view cost +1.7 ms a frame on High.)
    expect(TYPO_CAP).toEqual({ high: 36, low: 18, coop: 20 });
    expect(liveCap('high', false)).toBe(36);
    expect(liveCap('low', false)).toBe(18);
    expect(liveCap('high', true)).toBe(20);
    expect(liveCap('low', true)).toBe(18);
  });

  it('one comes every 0.35 to 0.6 s', () => {
    expect(SPAWN_EVERY).toEqual([0.35, 0.6]);
    for (const r of [0, 0.3, 0.999]) {
      expect(spawnEvery(() => r)).toBeGreaterThanOrEqual(0.35);
      expect(spawnEvery(() => r)).toBeLessThanOrEqual(0.6);
    }
    expect(spawnEvery(() => 0)).not.toBe(spawnEvery(() => 0.9));
  });

  it('played through on High: a 5 s warning, 60 typos in three waves, refilled to the cap and never past it, then won', () => {
    const r = play(TYPO_CAP.high);
    expect(r.news.map((x) => x.n)).toEqual(['wave', 'wave', 'wave', 'won']);
    expect(r.news[0].t).toBeGreaterThan(WARNING - 0.1);
    expect(r.news[0].t).toBeLessThan(WARNING + 0.1);
    expect(r.came[0].t).toBeGreaterThanOrEqual(WARNING - 0.1);
    for (let w = 0; w < 3; w++) {
      const of = r.came.filter((c) => c.wave === w);
      expect(of.length).toBe(WAVES[w].count);
      expect(of.filter((c) => c.runner).length).toBe(runnersIn(w));
    }
    expect(r.came.length).toBe(60);
    expect(r.most).toBe(TYPO_CAP.high);
    for (let i = 1; i < r.came.length; i++) expect(r.came[i].t - r.came[i - 1].t).toBeGreaterThan(0.33);
    // A wave is over only when its last is dead; the next starts after a breath.
    expect(r.news[1].t - r.came.filter((c) => c.wave === 0).at(-1)!.t).toBeGreaterThan(30 + REST - 0.2);
    expect(r.w.phase).toBe('cooldown');
    expect(r.w.left).toBeCloseTo(COOLDOWN.won, 0);
  });

  it('on Low and in co-op the same sixty come, fewer at a time', () => {
    for (const cap of [TYPO_CAP.low, TYPO_CAP.coop]) {
      const r = play(cap);
      expect(r.came.length).toBe(60);
      expect(r.most).toBe(cap);
      expect(r.news.at(-1)!.n).toBe('won');
    }
  });

  it('won: the door is quiet for five minutes, then it can be knocked on again', () => {
    const { w } = play(TYPO_CAP.high);
    expect(COOLDOWN).toEqual({ won: 300, failed: 45 });
    expect(w.ready).toBe(false);
    expect(w.start()).toBe(false);
    for (let t = 0; t < 299; t += 0.5) w.update(0.5, { alive: 0, present: true, wiped: false });
    expect(w.ready).toBe(false);
    for (let t = 0; t < 2; t += 0.5) w.update(0.5, { alive: 0, present: true, wiped: false });
    expect(w.ready).toBe(true);
    expect(w.start()).toBe(true);
    expect(w.phase).toBe('warning');
    expect(w.wave).toBe(0);
  });

  it('nobody left in the realm fails it: 45 s before another try', () => {
    const r = play(TYPO_CAP.high, 30, { leaveAt: 12 });
    expect(r.news.at(-1)).toMatchObject({ n: 'failed' });
    expect(r.news.at(-1)!.t).toBeLessThan(12.2);
    expect(r.w.phase).toBe('cooldown');
    expect(r.w.left).toBeCloseTo(COOLDOWN.failed, 0);
    expect(r.came.length).toBeLessThan(60);
  });

  it('a party wipe fails it too, even during the warning', () => {
    const r = play(TYPO_CAP.high, 30, { wipeAt: 2 });
    expect(r.news.map((x) => x.n)).toEqual(['failed']);
    expect(r.came.length).toBe(0);
  });

  it('cannot be started twice, and failing an idle wave is nothing', () => {
    const w = new TypoWave();
    expect(w.fail()).toBe(false);
    expect(w.start()).toBe(true);
    expect(w.start()).toBe(false);
    expect(w.active).toBe(true);
    expect(w.fail()).toBe(true);
    expect(w.fail()).toBe(false);
    expect(w.active).toBe(false);
  });

  it('counts what is left of a wave: those still to come and those standing', () => {
    const w = new TypoWave();
    w.start();
    expect(w.remaining(0)).toBe(0);
    w.update(WARNING + 0.01, { alive: 0, present: true, wiped: false });
    expect(w.phase).toBe('wave');
    expect(w.remaining(0)).toBe(5);
    w.spawned(); w.spawned();
    expect(w.toCome).toBe(3);
    expect(w.remaining(2)).toBe(5);
    expect(w.remaining(1)).toBe(4);
  });
});

describe('where and who', () => {
  it('they come out at the church\'s door and round both its corners; you knock at the door', () => {
    expect(SPAWNS).toEqual([{ x: -1010, z: 3048 }, { x: -990, z: 3048 }, { x: -1000, z: 3047.5 }]);
    expect(DOOR.x).toBe(ASCII.x);
    expect(DOOR.z).toBeCloseTo(3047.2, 6);
    expect(DOOR.range).toBeGreaterThanOrEqual(2.5);
    // (They hunt the whole realm from there, inside their leash.)
    expect(HUNT).toBeGreaterThan(ENEMY_DEFS.typo.leash!);
  });

  it('the horde wears every shirt it has a body for: stripes most of all', () => {
    const all = () => true;
    const seen = new Map<TypoKind, number>();
    for (let i = 0; i < 60; i++) { const k = waveKind(i, all)!; seen.set(k, (seen.get(k) ?? 0) + 1); }
    expect([...seen.keys()].sort()).toEqual([...TYPO_KINDS].sort());
    expect(seen.get('typo')!).toBeGreaterThan(seen.get('typo-red')!);
    // Only the striped body made yet: its three shirts, no gaps in the count.
    const striped = (k: TypoKind) => ENEMY_DEFS[k].model === 'typo-stripe';
    for (let i = 0; i < 60; i++) expect(striped(waveKind(i, striped)!)).toBe(true);
    expect(waveKind(3, () => false)).toBeNull();
  });

  it('pays 120 coins and a Moon Dew, under a ring of fire', () => {
    expect(REWARD).toEqual({ coins: 120, item: 'moon-dew' });
    expect(ITEMS[REWARD.item]).toBeDefined();
    expect(RING.count).toBeLessThanOrEqual(40);
    expect(RING.r).toBeGreaterThan(3);
  });
});
