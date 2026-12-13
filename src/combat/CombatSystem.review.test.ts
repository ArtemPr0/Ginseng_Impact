import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CombatSystem } from './CombatSystem';

/** Anything not given: a callable, endlessly nested no-op (the fx, the hud, the audio). */
const deep: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : deep), apply: () => deep });
/** A stand-in `this` for one CombatSystem method: the given fields, a no-op for everything else. */
function self<T extends object>(props: T): T & Record<string, any> {
  return new Proxy(props, { get: (t, k) => (k in t ? (t as any)[k] : deep) }) as T & Record<string, any>;
}
const proto = CombatSystem.prototype as any;

describe('CombatSystem review fixes (round 10)', () => {
  it('a wipe brings every hero back at their full health, gear and level included (C2)', () => {
    const knight = { id: 'knight', maxHp: 1000 }, archer = { id: 'archer', maxHp: 800 };
    const hp = new Map([['knight', 0], ['archer', 0]]);
    const s = self({
      hp, active: knight, level: 10, delayed: [] as unknown[],
      maxOf: proto.maxOf,
      d: { party: { members: [knight, archer] }, inventory: { hpBonus: (id: string) => (id === 'knight' ? 250 : 0) }, controller: {}, spawn: { x: 0, y: 0, z: 0 }, hud: deep, game: {} },
    });
    proto.finishDown.call(s);
    expect(hp.get('knight')).toBeCloseTo(proto.maxOf.call(s, knight), 6);
    expect(hp.get('archer')).toBeCloseTo(proto.maxOf.call(s, archer), 6);
    expect(hp.get('knight')!).toBeGreaterThan(1000);
  });

  it("a guest's reaction splash on the host's mobs is reported and predicted, never resolved here (C1)", () => {
    const mob = (id: number, x: number, netId: number) => ({
      id, netId, rival: -1, alive: true, pos: { x, y: 0, z: 0 }, def: { bodyRadius: 0.6, height: 2, boss: false },
      takeDamage: vi.fn(() => true), predictHit: vi.fn(),
    });
    const target = mob(1, 0, 7), near = mob(2, 1.5, 8);
    const net = { role: 'guest', hit: vi.fn(), slot: 1 };
    const onEnemyDeath = vi.fn();
    const s = self({ enemies: [target, near], net, onEnemyDeath, feel: { pulse: 0 }, d: { game: { hitStop: 0 } } });
    proto.applyReaction.call(s, target, 'overload', 100, new Vector3(0, 1, 0), 0.05);
    expect(near.takeDamage).not.toHaveBeenCalled();
    expect(near.predictHit).toHaveBeenCalledTimes(1);
    expect(net.hit).toHaveBeenCalledTimes(1);
    expect(net.hit.mock.calls[0][0]).toBe(near);
    expect(onEnemyDeath).not.toHaveBeenCalled();
  });

  it('a host (or solo) splash still lands for real (C1)', () => {
    const mk = (id: number, x: number) => ({
      id, netId: id, rival: -1, alive: true, pos: { x, y: 0, z: 0 }, def: { bodyRadius: 0.6, height: 2, boss: false },
      takeDamage: vi.fn(() => true), predictHit: vi.fn(),
    });
    const target = mk(1, 0), near = mk(2, 1.5);
    const onEnemyDeath = vi.fn();
    const s = self({ enemies: [target, near], net: null, onEnemyDeath, feel: { pulse: 0 }, d: { game: { hitStop: 0 } } });
    proto.applyReaction.call(s, target, 'overload', 100, new Vector3(0, 1, 0), 0.05);
    expect(near.takeDamage).toHaveBeenCalledTimes(1);
    expect(onEnemyDeath).toHaveBeenCalledTimes(1);
  });
});
