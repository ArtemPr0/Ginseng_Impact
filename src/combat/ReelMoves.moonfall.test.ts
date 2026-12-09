import { describe, expect, it } from 'vitest';
import { Group, Vector3, type Object3D } from 'three';
import { SpellCast } from './SpellCast';
import { fakeHost } from './spellHost.fixture';
import { SPELLS, PAGE3 } from './Spells';
import { MOONFALL } from './ReelMoves';

function mob(x: number, z: number) {
  return {
    id: Math.random(), alive: true, pos: new Vector3(x, 0, z), def: { height: 1.8, speed: 3, bodyRadius: 0.4 }, held: false, thrown: null as unknown,
    object: new Group(), leaps: 0, shoves: [] as Array<[number, number]>, shove(x: number, z: number) { this.shoves.push([x, z]); }, afflict() {}, leap() { this.leaps++; }, dodge() {},
  };
}
type M = ReturnType<typeof mob>;
const moonOf = (scene: Object3D) => scene.getObjectByName('moonfall-moon');

/** Casts Moonfall at `aim` with `mobs` about; steps `seconds`, recording every hit (time, mob, mult). */
function cast(aim: Vector3, mobs: M[], seconds: number, each?: (t: number, scene: Object3D) => void) {
  const hits: Array<{ t: number; e: M; mult: number }> = [];
  let t = 0;
  const asked = { shake: 0, smash: 0 };
  const { host, scene } = fakeHost({
    enemies: mobs as never,
    reachable: (e, r, at) => Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= r + 0.4 && Math.abs(e.pos.y - at.y) < 3,
    hit: (e, mult) => { hits.push({ t, e: e as unknown as M, mult }); },
    shake: (n) => { asked.shake = Math.max(asked.shake, n); },
    smash: () => { asked.smash++; },
  });
  host.controller.yaw = Math.PI / 2;
  const sc = new SpellCast(host);
  const slot = SPELLS.knight.findIndex((s) => s.id === 'moonfall');
  sc.cast('knight', slot, aim);
  for (; t < seconds; t += 0.05) { sc.update(0.05); each?.(t, scene); }
  return { hits, asked, sc, scene };
}

describe('Sir Aldric: Moonfall (DfOUPIOuc6E — the knight against the falling moon)', () => {
  it('is his third page-3 move: aimed at the ground, a long cooldown', () => {
    expect(PAGE3.knight).toEqual(['standing-stones', 'rubble-wave', 'moonfall']);
    const s = SPELLS.knight.find((x) => x.id === 'moonfall')!;
    expect(s.aimed).toBe(true);
    expect(s.cooldown).toBeGreaterThanOrEqual(30);
  });
  it('a red moon comes down over the crosshair while meteors rain round it, then it is gone', () => {
    const ys: number[] = [];
    const r = cast(new Vector3(0, 0, 10), [], MOONFALL.fall + MOONFALL.after + 0.5, (t, scene) => {
      const m = moonOf(scene);
      if (m && t < MOONFALL.fall) { ys.push(m.getWorldPosition(new Vector3()).y); expect(Math.hypot(m.position.x, m.position.z - 10)).toBeLessThan(1); }
    });
    expect(ys.length).toBeGreaterThan(10);
    expect(ys.at(-1)!).toBeLessThan(ys[0]);
    expect(moonOf(r.scene)).toBeUndefined();
  });
  it('meteors strike near it while it falls; one thrust splits it: everything under it is struck hard once, the far spared', () => {
    const under = mob(0.5, 10), edge = mob(MOONFALL.radius - 1, 10), far = mob(0, 10 + MOONFALL.radius + 6);
    const r = cast(new Vector3(0, 0, 10), [under, edge, far], MOONFALL.fall + MOONFALL.after);
    const split = r.hits.filter((h) => h.t >= MOONFALL.fall - 0.06);
    const s = SPELLS.knight.find((x) => x.id === 'moonfall')!;
    for (const e of [under, edge]) {
      const big = split.filter((h) => h.e === e && h.mult >= s.mult);
      expect(big.length).toBe(1);
    }
    expect(r.hits.some((h) => h.e === far)).toBe(false);
    // (The rain before it: meteors land inside the ring, never the full blow.)
    const rain = r.hits.filter((h) => h.t < MOONFALL.fall - 0.06);
    expect(rain.length).toBeGreaterThan(0);
    for (const h of rain) expect(h.mult).toBeLessThan(s.mult);
    expect(r.asked.shake).toBeGreaterThanOrEqual(0.8);
    expect(r.asked.smash).toBeGreaterThan(0);
  });
  it('a released caster (its player left) takes the moon down with him at once', () => {
    const r = cast(new Vector3(0, 0, 10), [], 0.6);
    expect(moonOf(r.scene)).toBeDefined();
    r.sc.release();
    expect(moonOf(r.scene)).toBeUndefined();
    expect(r.sc.reel.running).toBe(0);
  });
});
