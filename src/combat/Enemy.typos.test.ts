import { Color } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ENEMY_DEFS, type EnemyDef } from '../data/enemies';
import { PALETTE } from '../render/palette';
import { Enemy, TOKEN_HOLD } from './Enemy';
import { AttackTokens } from './EnemyBrain';
import { BURN_LOOK, BURN_SLOW, runnerOf, STREET, viaStreet } from './Typos';

/** Anything not given: a callable, endlessly nested no-op (a body's rig). */
const deep: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : deep), apply: () => deep });
const world = { heightAt: () => 0 } as never;
/** (A proxy body loads no model: the rules alone.) */
const bare = (def: EnemyDef): EnemyDef => ({ ...def, body: 'proxy' });
const BLOOD = { element: 'blood' as const, gauge: 6 };

/** A typo with a stand-in rig: one material as ModelRig and useModel leave it (its own glow as the base). */
function rigged(def: EnemyDef = ENEMY_DEFS.typo) {
  const e = new Enemy(bare(def), { x: 0, z: 0 }, world);
  const mat = { color: new Color(0xd8d0c0), emissive: new Color(0xffffff), emissiveIntensity: 0.55, userData: { baseEmissive: 0xffffff, baseIntensity: 0.55 } as Record<string, unknown> };
  const update = vi.fn();
  const model = new Proxy({ materials: [mat], hasClips: true, update, height: 1.75 }, { get: (t, k) => (k in t ? (t as any)[k] : deep) });
  e.model = model as never;
  return { e, mat, update };
}

describe('a burning typo staggers on', () => {
  it('at a little over half its pace while the blood aura is on it', () => {
    const e = new Enemy(bare(ENEMY_DEFS.typo), { x: 0, z: 0 }, world);
    expect(e.pace).toBe(1);
    e.aura = { ...BLOOD };
    expect(e.pace).toBeCloseTo(BURN_SLOW, 6);
    e.aura = { element: 'lunar', gauge: 6 };
    expect(e.pace).toBe(1);
  });

  it('nothing that is not flammable is slowed by the aura', () => {
    const e = new Enemy(bare(ENEMY_DEFS.dokkaebi), { x: 0, z: 0 }, world);
    e.aura = { ...BLOOD };
    expect(e.pace).toBe(1);
  });
});

describe('how a burning typo looks (every screen: the aura comes with the host\'s snapshots)', () => {
  it('glows orange and flickers, its colours going to char; out, it is itself again', () => {
    const { e, mat } = rigged();
    const own = mat.color.getHex();
    e.animate(1 / 60);
    expect(mat.emissive.getHex()).toBe(0xffffff);
    expect(mat.emissiveIntensity).toBe(0.55);
    e.aura = { ...BLOOD };
    const seen = new Set<number>();
    for (let i = 0; i < 90; i++) {
      e.animate(1 / 60);
      expect(mat.emissive.getHex()).toBe(BURN_LOOK.color);
      expect(mat.emissiveIntensity).toBeGreaterThan(BURN_LOOK.intensity * 0.6);
      expect(mat.emissiveIntensity).toBeLessThan(BURN_LOOK.intensity * 1.25);
      seen.add(Math.round(mat.emissiveIntensity * 100));
    }
    expect(seen.size).toBeGreaterThan(10);
    // A second and a half alight: well on its way to char, never all the way.
    const lum = (c: Color) => c.r + c.g + c.b;
    expect(lum(mat.color)).toBeLessThan(lum(new Color(own)) * 0.75);
    expect(mat.color.getHex()).not.toBe(BURN_LOOK.char);
    e.aura = null;
    e.animate(1 / 60);
    expect(mat.emissive.getHex()).toBe(0xffffff);
    expect(mat.emissiveIntensity).toBe(0.55);
    expect(mat.color.getHex()).toBe(own);
  });

  it('a tinted shirt chars from its own colour and comes back to it', () => {
    const { e, mat } = rigged(ENEMY_DEFS['typo-teal']);
    mat.color.setHex(ENEMY_DEFS['typo-teal'].tint!);
    e.aura = { ...BLOOD };
    for (let i = 0; i < 60; i++) e.animate(1 / 60);
    expect(mat.color.getHex()).not.toBe(ENEMY_DEFS['typo-teal'].tint);
    e.aura = null;
    e.animate(1 / 60);
    expect(mat.color.getHex()).toBe(ENEMY_DEFS['typo-teal'].tint);
  });

  it('a hit still blinks white through the fire', () => {
    const { e, mat } = rigged();
    e.aura = { ...BLOOD };
    e.animate(1 / 60);
    e.takeDamage(1, { x: 1, z: 0 }, 0);
    e.animate(1 / 60);
    expect(mat.emissive.getHex()).toBe(new Color(PALETTE.moon).getHex());
    for (let i = 0; i < 12; i++) e.animate(1 / 60);
    expect(mat.emissive.getHex()).toBe(BURN_LOOK.color);
  });

  it('it falls burnt: the body stays charred and glowing though the aura has run out', () => {
    const { e, mat } = rigged();
    const own = mat.color.getHex();
    e.aura = { ...BLOOD };
    for (let i = 0; i < 60; i++) e.animate(1 / 60);
    e.takeDamage(1e6, { x: 1, z: 0 }, 0);
    e.aura = null;
    // (Past the killing blow's white blink.)
    for (let i = 0; i < 12; i++) e.animate(1 / 60);
    expect(e.alive).toBe(false);
    expect(mat.emissive.getHex()).toBe(BURN_LOOK.color);
    expect(mat.color.getHex()).not.toBe(own);
  });

  it('nothing that is not flammable changes under the blood aura', () => {
    const { e, mat } = rigged(ENEMY_DEFS.dokkaebi);
    const own = mat.color.getHex();
    e.aura = { ...BLOOD };
    for (let i = 0; i < 30; i++) e.animate(1 / 60);
    expect(mat.emissive.getHex()).toBe(0xffffff);
    expect(mat.color.getHex()).toBe(own);
  });
});

describe('a typo in the church street goes along it and out by the gate', () => {
  const W = STREET.x - STREET.half;
  /** A runner (to get there within the test) hunting someone at `to` from `from`: where it went. */
  const chase = (from: { x: number; z: number }, to: { x: number; z: number }, routed: boolean, seconds = 14) => {
    const e = new Enemy(bare(runnerOf(ENEMY_DEFS.typo)), { x: from.x, z: from.z }, world);
    e.brain.p.aggroRange = 120;
    if (routed) e.route = viaStreet;
    const path = [{ x: e.pos.x, z: e.pos.z }];
    const mark = [{ x: to.x, y: 0, z: to.z }];
    for (let t = 0; t < seconds; t += 1 / 30) { e.update(1 / 30, mark); path.push({ x: e.pos.x, z: e.pos.z }); }
    return { e, path };
  };
  const through = (path: Array<{ x: number; z: number }>): boolean => {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      if ((a.x - W) * (b.x - W) < 0 && a.z > STREET.z0 && a.z < STREET.z1) return true;
    }
    return false;
  };

  it('with no way given it walks straight at the railing', () => {
    expect(through(chase({ x: -1000, z: 3035 }, { x: -1020, z: 3035 }, false).path)).toBe(true);
  });

  it('with the street\'s way it rounds the last panel and reaches them', () => {
    const { e, path } = chase({ x: -1000, z: 3035 }, { x: -1020, z: 3035 }, true);
    expect(through(path)).toBe(false);
    expect(Math.max(...path.map((p) => p.z))).toBeGreaterThan(STREET.z1);
    expect(Math.hypot(e.pos.x + 1020, e.pos.z - 3035)).toBeLessThan(3);
  });

  it('it faces the way it walks, not the one it is after through the bars', () => {
    const e = new Enemy(bare(runnerOf(ENEMY_DEFS.typo)), { x: -1000, z: 3035 }, world);
    e.brain.p.aggroRange = 120;
    e.route = viaStreet;
    for (let i = 0; i < 30; i++) e.update(1 / 30, [{ x: -1020, y: 0, z: 3035 }]);
    // (South-west to the gate, sin > 0: not due west at the railing.)
    expect(Math.sin(e.yaw)).toBeGreaterThan(0.6);
  });

  it('a clear way is walked as ever', () => {
    const { e, path } = chase({ x: -1030, z: 3010 }, { x: -1040, z: 3030 }, true, 8);
    expect(through(path)).toBe(false);
    expect(Math.hypot(e.pos.x + 1040, e.pos.z - 3030)).toBeLessThan(3);
  });
});

describe('a typo a step from the hero through the railing still walks round it (review 2)', () => {
  const W = STREET.x - STREET.half;
  /** Mid-run of the west railing: the hero 0.6 m outside it, a runner 0.6 m inside (1.2 m apart, well inside its bite). */
  const hero = { x: W - 0.6, y: 0, z: 3040 };
  const HOLD = ENEMY_DEFS.typo.brain.attackRange + TOKEN_HOLD;
  /**
   * The hunt until it has `arrived` on the hero's side (or 10 s are up): whether it got there, whether it stepped
   * through the railing on the way, and the steps it spent winding up or striking with the railing between them.
   * (This world has no railing to stop a body: the way it takes is all that keeps it out of one.)
   */
  const hunt = (tokens: AttackTokens<Enemy> | null, arrived: (e: Enemy, d: number) => boolean) => {
    const e = new Enemy(bare(runnerOf(ENEMY_DEFS.typo)), { x: W + 0.6, z: 3040 }, world);
    e.brain.p.aggroRange = 120;
    e.route = viaStreet;
    e.tokens = tokens;
    let through = false, struckAcross = 0, there = false, d = 0;
    for (let t = 0; t < 10 && !there; t += 1 / 30) {
      const was = { x: e.pos.x, z: e.pos.z };
      e.update(1 / 30, [hero]);
      if ((was.x - W) * (e.pos.x - W) < 0 && was.z > STREET.z0 && was.z < STREET.z1) through = true;
      if (e.pos.x > W && (e.state === 'windup' || e.state === 'attack')) struckAcross++;
      d = Math.hypot(e.pos.x - hero.x, e.pos.z - hero.z);
      there = e.pos.x < W && arrived(e, d);
    }
    return { through, struckAcross, there, d };
  };

  it('it winds up nothing through the bars: out by the gate, round the last panel, and at them on their side', () => {
    const { through, struckAcross, there, d } = hunt(null, (e) => e.state === 'windup');
    expect(struckAcross).toBe(0);
    expect(through).toBe(false);
    expect(there).toBe(true);
    // (Its longest reach, the grab.)
    expect(d).toBeLessThanOrEqual(2.6);
  });

  it('one waiting its turn (no token) comes round too: to its place just out of reach on their side, never backing off from the gate', () => {
    // (No token ever free: the pack's two are striking.)
    const { through, there } = hunt(new AttackTokens<Enemy>(0), (_e, d) => d < HOLD + 0.6);
    expect(through).toBe(false);
    expect(there).toBe(true);
  });
});

describe('a horde body off its turn owes its clip the time', () => {
  it('held frames move no bones; the next turn pays them, so the clip keeps its time', () => {
    const { e, update } = rigged();
    e.animate(1 / 60);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0][0]).toBeCloseTo(1 / 60, 6);
    e.animate(1 / 60, false, true);
    e.animate(1 / 60, false, true);
    expect(update).toHaveBeenCalledTimes(1);
    e.animate(1 / 60);
    expect(update).toHaveBeenCalledTimes(2);
    expect(update.mock.calls[1][0]).toBeCloseTo(3 / 60, 6);
    e.animate(1 / 60);
    expect(update.mock.calls[2][0]).toBeCloseTo(1 / 60, 6);
  });

  it('what it owes is at its pace (a burning one is slow in its clip too)', () => {
    const { e, update } = rigged();
    e.aura = { ...BLOOD };
    e.animate(1 / 60, false, true);
    e.animate(1 / 60);
    expect(update.mock.calls[0][0]).toBeCloseTo((2 / 60) * BURN_SLOW, 6);
  });

  it('the dead are never held (the fall plays out whole)', () => {
    const { e, update } = rigged();
    e.takeDamage(1e6, { x: 1, z: 0 }, 0);
    e.animate(1 / 60, false, true);
    expect(update).toHaveBeenCalledTimes(1);
  });
});

describe('a shambler\'s gait (a typo walks at 0.7 m/s, and slower still alight or worn down)', () => {
  /** A body with a rig that records what it is asked to play, carried along at `v` m/s for a second. */
  const creeping = (def: EnemyDef, v: number) => {
    const e = new Enemy(bare(def), { x: 0, z: 0 }, world);
    const play = vi.fn((_key: string, _once?: boolean, _speed?: number) => true);
    const model = new Proxy({ materials: [], hasClips: true, update: () => {}, height: 1.75, play, has: () => false, finished: true, strideSpeed: (key: string) => (key === 'walk' ? 0.7 : key === 'run' ? 4.2 : 0) }, { get: (t, k) => (k in t ? (t as any)[k] : deep) });
    e.model = model as never;
    for (let i = 0; i < 60; i++) { e.pos.x += v / 60; e.animate(1 / 60); }
    return play.mock.calls.at(-1)!;
  };

  it('creeping at a quarter of a metre a second it still shambles, slowly: never its idle sliding along', () => {
    const last = creeping(ENEMY_DEFS.typo, 0.28);
    expect(last[0]).toBe('walk');
    expect(last[2]).toBeGreaterThan(0.4);
    expect(last[2]).toBeLessThan(0.6);
  });

  it('standing, it idles', () => {
    expect(creeping(ENEMY_DEFS.typo, 0)[0]).toBe('idle');
    expect(creeping(ENEMY_DEFS.typo, 0.1)[0]).toBe('idle');
  });

  it('a mob of an ordinary pace keeps its threshold: under 0.35 m/s it stands', () => {
    expect(creeping(ENEMY_DEFS.dokkaebi, 0.28)[0]).toBe('idle');
    expect(creeping(ENEMY_DEFS.dokkaebi, 0.5)[0]).toBe('walk');
    // (One that cannot walk at all never walks on the spot.)
    expect(creeping(ENEMY_DEFS['grave-witch'], 0)[0]).toBe('idle');
  });

  it('a mob that cannot walk keeps the old threshold too: knocked along at 0.2 m/s it stands, never a walk on the spot (review 7)', () => {
    for (const kind of ['grave-witch', 'sea-barrel', 'hollowking'] as const) {
      expect(ENEMY_DEFS[kind].speed, kind).toBe(0);
      expect(creeping(ENEMY_DEFS[kind], 0.2)[0], kind).toBe('idle');
      expect(creeping(ENEMY_DEFS[kind], 0.3)[0], kind).toBe('idle');
    }
  });
});

describe('Big Gerald turns with whom he swings (2026-12-26: his arms grow from his body now, and one cannot reach round behind him)', () => {
  it('the one he holds stays on the same side of him all the way round the swing', async () => {
    const { HOLD, holdAt } = await import('./Gerald');
    const e = new Enemy(bare(ENEMY_DEFS.octopus), { x: 0, z: 0 }, world);
    const hero = { x: 3, y: 0, z: 6 };
    for (let i = 0; i < 20; i++) e.update(1 / 30, [hero]);
    const side = (p: { x: number; z: number }) => { const d = Math.atan2(p.z - e.pos.z, p.x - e.pos.x) - e.yaw; return Math.atan2(Math.sin(d), Math.cos(d)); };
    const start = { ...hero };
    let first: number | null = null, turned = 0, last = e.yaw;
    for (let t = 0; t < HOLD.lift + HOLD.swing; t += 1 / 30) {
      const p = holdAt(e.pos, start, t);
      e.holding = { x: p.x, y: p.y + 1, z: p.z };
      e.update(1 / 30, [p]);
      if (first === null) first = side(p);
      expect(Math.abs(Math.atan2(Math.sin(side(p) - first), Math.cos(side(p) - first)))).toBeLessThan(0.05);
      turned += Math.atan2(Math.sin(e.yaw - last), Math.cos(e.yaw - last)); last = e.yaw;
    }
    // (He has gone round with them: the swing's turn and a quarter.)
    expect(Math.abs(turned)).toBeGreaterThan(HOLD.turns * Math.PI * 2 * 0.8);
    // Let go: he turns as any boss does again (no snap back).
    e.holding = null;
    const before = e.yaw;
    e.update(1 / 30, [hero]);
    expect(Math.abs(Math.atan2(Math.sin(e.yaw - before), Math.cos(e.yaw - before)))).toBeLessThan(0.2);
  });
});

describe('Big Gerald\'s arms are laid for the way he faces this frame (the review of 2026-12-26)', () => {
  it('his body is turned before his arms are driven: turning with whom he swings, they were solved a frame behind it and the coil ran ahead of whom it held', () => {
    const e = new Enemy(bare(ENEMY_DEFS.octopus), { x: 0, z: 0 }, world);
    let seen: number | null = null;
    (e as unknown as { octo: unknown }).octo = { slamAt: () => {}, spinFor: () => {}, squirt: () => {}, drive: () => { seen = e.object.rotation.y; } };
    e.animate(1 / 60);
    e.yaw += 0.8;
    e.animate(1 / 60);
    expect(seen).not.toBeNull();
    expect(seen).toBeCloseTo(e.object.rotation.y, 6);
  });
});
