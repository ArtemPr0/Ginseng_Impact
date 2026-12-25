import { describe, expect, it, vi } from 'vitest';
import { CombatSystem, hasBody } from './CombatSystem';
import { ENEMY_DEFS, TYPO_KINDS } from '../data/enemies';
import { CLUTCH, lifts, lungePush, warnSpec, WARN_COLOR } from './Warnings';

/** Anything not given: a callable, endlessly nested no-op (the fx, the hud, the audio). */
const deep: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : deep), apply: () => deep });
/** A stand-in `this` for one CombatSystem method: the given fields, a no-op for everything else. */
function self<T extends object>(props: T): T & Record<string, any> {
  return new Proxy(props, { get: (t, k) => (k in t ? (t as any)[k] : deep), set: (t, k, v) => { (t as any)[k] = v; return true; } }) as T & Record<string, any>;
}
const proto = CombatSystem.prototype as any;

describe('a typo is spawned only once its body exists', () => {
  it('no file, no typo (an enemy without its model is never spawned); the body it wears is what counts', () => {
    const none = new Set<string>(['dokkaebi']);
    for (const k of TYPO_KINDS) expect(hasBody(ENEMY_DEFS[k], none, false), k).toBe(false);
    const stripe = new Set(['typo-stripe']);
    expect(hasBody(ENEMY_DEFS.typo, stripe, false)).toBe(true);
    expect(hasBody(ENEMY_DEFS['typo-teal'], stripe, false)).toBe(true);
    expect(hasBody(ENEMY_DEFS['typo-gold'], stripe, false)).toBe(true);
    expect(hasBody(ENEMY_DEFS['typo-red'], stripe, false)).toBe(false);
    expect(hasBody(ENEMY_DEFS['typo-red'], new Set(['pilgrim-red']), false)).toBe(true);
    // (A kind named for its own body, and a body that is not a model, as before.)
    expect(hasBody(ENEMY_DEFS.dokkaebi, none, false)).toBe(true);
    expect(hasBody(ENEMY_DEFS['grave-skeleton'], none, false)).toBe(false);
    expect(hasBody(ENEMY_DEFS['lean-bubble'], none, false)).toBe(true);
  });

  it('?typos stands them in as markers for a check before the bodies are made, and nothing else', () => {
    const none = new Set<string>();
    expect(hasBody(ENEMY_DEFS.typo, none, true)).toBe(true);
    expect(hasBody(ENEMY_DEFS['typo-blue'], none, true)).toBe(true);
    expect(hasBody(ENEMY_DEFS['grave-skeleton'], none, true)).toBe(false);
  });
});

describe('a typo\'s grab is a lunge and a clutch, never the giant\'s lift', () => {
  const typo = ENEMY_DEFS.typo, giant = ENEMY_DEFS.loggiant;

  it('a body the hero\'s size cannot lift them; the log giant can', () => {
    expect(lifts(typo)).toBe(false);
    expect(lifts(giant)).toBe(true);
  });

  it('it throws itself at whom it grabs (as far as fits before it runs into them); the giant stands', () => {
    expect(lungePush(typo, 'grab', 2.6)).toBeGreaterThan(2);
    expect(lungePush(typo, 'grab', 1.2)).toBe(0);
    expect(lungePush(giant, 'grab', 3)).toBe(0);
    // (Warned as the grab always is: a cone from the body, in the colour of a hold.)
    const w = warnSpec(typo, typo.attacks!.find((a) => a.kind === 'grab')!, 2.6)!;
    expect([w.shape, w.anchor, w.color]).toEqual(['cone', 'body', WARN_COLOR.hold]);
    expect(w.size).toBeGreaterThanOrEqual(2.6);
  });

  const fight = (def: typeof typo, heroAt: { x: number; z: number }) => {
    const e = { id: 1, def, pos: { x: 0, y: 0, z: 0 }, yaw: 0, currentAttack: def.attacks!.find((a) => a.kind === 'grab')!, lost: new Set<string>(), alive: true };
    const strike = vi.fn((_e: unknown, _mult: number, inside: (x: number, z: number, y: number, hero: boolean) => boolean) => (inside(heroAt.x, heroAt.z, 0, true) ? 1 : 0));
    const mire = vi.fn();
    const damagePlayer = vi.fn();
    const s = self({
      grab: null as unknown, downed: null, sheltered: 0, allies: [], strike, mire, damagePlayer, seen: () => true,
      aimOf: () => ({ x: heroAt.x, y: 0, z: heroAt.z, vx: 0, vz: 0 }),
      d: { controller: { pos: { x: heroAt.x, y: 0, z: heroAt.z } }, hud: deep, audio: deep, world: deep },
    });
    proto.bossAction.call(s, e, 'grab');
    return { s, strike, mire, damagePlayer };
  };

  it('in its reach: the blow on everyone in the cone, and the hero held back a moment; never lifted', () => {
    const r = fight(typo, { x: 2, z: 0.3 });
    expect(r.s.grab).toBeNull();
    expect(r.strike).toHaveBeenCalledTimes(1);
    expect(r.strike.mock.calls[0][1]).toBe(CLUTCH.mult);
    expect(r.mire).toHaveBeenCalledWith(CLUTCH.hold);
    expect(r.damagePlayer).not.toHaveBeenCalled();
  });

  it('out of its reach (or behind it): nothing holds the hero', () => {
    for (const at of [{ x: 5, z: 0 }, { x: -2, z: 0 }]) {
      const r = fight(typo, at);
      expect(r.s.grab).toBeNull();
      expect(r.mire).not.toHaveBeenCalled();
    }
  });

  it('the log giant still lifts and throws', () => {
    const r = fight(giant, { x: 3, z: 0 });
    expect(r.s.grab).not.toBeNull();
    expect(r.damagePlayer).toHaveBeenCalledTimes(1);
    expect(r.mire).not.toHaveBeenCalled();
  });
});
