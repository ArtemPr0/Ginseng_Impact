import { describe, expect, it, vi } from 'vitest';
import { CombatSystem, hasBody } from './CombatSystem';
import { ENEMY_DEFS, TYPO_KINDS, type EnemyDef } from '../data/enemies';
import { GRAVEYARD } from '../data/world';
import { GroundFires } from '../render/GroundFire';
import { EMBERS, runnerOf, viaStreet } from './Typos';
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

// ---- fire ----

const BLOOD = () => ({ element: 'blood' as const, gauge: 6 });
let ids = 100;
/** A stand-in mob for the fight's rules: health, an aura, a place; a blow takes health and may kill. */
function fake(x: number, z: number, o: Partial<{ flammable: boolean; horde: boolean; aura: unknown; maxHp: number; hpScale: number; hp: number; netId: number; aggro: boolean; boss: boolean }> = {}) {
  const maxHp = o.maxHp ?? 240, hpScale = o.hpScale ?? 1;
  const e = {
    id: ids++, netId: o.netId ?? -1, rival: -1, alive: true, aggro: o.aggro ?? false, summoned: false, noRespawn: true,
    def: { kind: 'typo', flammable: o.flammable ?? true, horde: o.horde ?? true, maxHp, height: 1.75, bodyRadius: 0.4, element: 'rot', shards: [0, 0] as [number, number], boss: o.boss ?? false, name: 'Typo' },
    hpScale, hp: o.hp ?? maxHp * hpScale, aura: (o.aura ?? null) as { element: string; gauge: number } | null,
    pos: { x, y: 0, z }, object: { visible: true }, brain: { state: 'chase', p: { aggroRange: 16 } },
    takeDamage: vi.fn((n: number, _kb?: unknown, _strength?: number) => { e.hp -= n; if (e.hp <= 0) { e.hp = 0; e.alive = false; return true; } return false; }),
    animate: vi.fn((_dt: number, _far?: boolean, _hold?: boolean) => {}), disengage: vi.fn(), holdsFor: () => false, dropGems: vi.fn(),
  };
  return e;
}

describe('burning, on the host: it loses health, staggers on, and lights its neighbours', () => {
  const run = (s: any, seconds: number, dt = 1 / 60) => { for (let t = 0; t < seconds - 1e-9; t += dt) proto.updateBurning.call(s, dt); };
  const host = (enemies: unknown[], extra: object = {}) => {
    const onEnemyDeath = vi.fn();
    return { s: self({ enemies, net: null, burns: new Map<number, number>(), onEnemyDeath, ...extra }), onEnemyDeath };
  };

  it('a fifth of its full health every half second; dead in two and a half, its death the fire\'s (no freeze of the fight)', () => {
    const e = fake(0, 0, { aura: BLOOD() });
    const { s, onEnemyDeath } = host([e]);
    run(s, 0.4);
    expect(e.takeDamage).not.toHaveBeenCalled();
    run(s, 0.15);
    expect(e.takeDamage).toHaveBeenCalledTimes(1);
    expect(e.hp).toBeCloseTo(240 - 48, 6);
    run(s, 2.05);
    expect(e.alive).toBe(false);
    expect(e.takeDamage).toHaveBeenCalledTimes(5);
    expect(onEnemyDeath).toHaveBeenCalledTimes(1);
    expect(onEnemyDeath.mock.calls[0][0]).toBe(e);
    expect(onEnemyDeath.mock.calls[0][2]).toEqual({ remote: true });
    // (No knock from a burn: it keeps walking.)
    expect(e.takeDamage.mock.calls[0].slice(1)).toEqual([{ x: 0, z: 0 }, 0]);
  });

  it('in co-op its ticks are of its scaled health: the same two and a half seconds', () => {
    const e = fake(0, 0, { aura: BLOOD(), hpScale: 1.6 });
    const { s } = host([e]);
    run(s, 0.52);
    expect(e.hp).toBeCloseTo(240 * 1.6 * 0.8, 6);
  });

  it('each tick lights up to two neighbours within 1.4 m; they burn in their turn', () => {
    const src = fake(0, 0, { aura: BLOOD() });
    const a = fake(1, 0), b = fake(0, 1.2), c = fake(-0.5, 0), far = fake(3, 0), stone = fake(0.3, 0, { flammable: false });
    const { s } = host([src, a, b, c, far, stone]);
    run(s, 0.52);
    // The two nearest that can burn: c (0.5 m) and a (1 m); b (1.2 m) waits for the next tick.
    expect(c.aura?.element).toBe('blood');
    expect(a.aura?.element).toBe('blood');
    expect(b.aura).toBeNull();
    expect(far.aura).toBeNull();
    expect(stone.aura).toBeNull();
    // The second tick: the source lights the third, and those it lit have started to burn.
    run(s, 0.5);
    expect(b.aura?.element).toBe('blood');
    expect(a.hp).toBeLessThan(240);
    expect(c.hp).toBeLessThan(240);
    expect(far.aura).toBeNull();
  });

  it('a fire put out (the aura gone, a frost blow\'s eclipse) stops costing it; lit again, its tick starts afresh', () => {
    const e = fake(0, 0, { aura: BLOOD() });
    const { s } = host([e]);
    run(s, 0.4);
    e.aura = null;
    run(s, 1);
    expect(e.takeDamage).not.toHaveBeenCalled();
    e.aura = BLOOD();
    run(s, 0.4);
    expect(e.takeDamage).not.toHaveBeenCalled();
    run(s, 0.12);
    expect(e.takeDamage).toHaveBeenCalledTimes(1);
  });

  it('nothing that is not flammable burns, whatever its aura', () => {
    const e = fake(0, 0, { aura: BLOOD(), flammable: false });
    const { s } = host([e]);
    run(s, 2);
    expect(e.takeDamage).not.toHaveBeenCalled();
  });

  it('a guest leaves it to the host (the health comes back in the snapshots)', () => {
    const e = fake(0, 0, { aura: BLOOD() });
    const { s } = host([e], { net: { role: 'guest' } });
    run(s, 2);
    expect(e.takeDamage).not.toHaveBeenCalled();
  });
});

describe('what lights a typo', () => {
  it('any spell\'s burn, and so any burning ground: the tick carries the blood aura to what can burn, and to nothing else', () => {
    const hitEnemy = vi.fn();
    const s = self({ hitEnemy, spellAtk: () => 300 });
    const typo = fake(0, 0), stone = fake(0, 0, { flammable: false });
    proto.burnBy.call(s, typo, 0.12);
    proto.burnBy.call(s, stone, 0.12);
    expect(hitEnemy.mock.calls[0].slice(0, 6)).toEqual([typo, 300, 0.12, 'blood', 0, 0]);
    expect(hitEnemy.mock.calls[0][6]).toEqual({ energy: false, dot: true });
    expect(hitEnemy.mock.calls[1].slice(0, 6)).toEqual([stone, 300, 0.12, null, 0, 0]);
  });

  it('where a burning one falls a small fire is left (on every screen: a guest hears of the death); never for a body that was not alight', () => {
    const ignite = vi.fn();
    const mk = () => self({ net: null, blowBy: 0, caster: { fires: { ignite } }, summoned: new Map(), d: { world: { heightAt: () => 0 }, controller: { pos: { x: 0, y: 0, z: 0 } }, game: { hitStop: 0 }, hud: deep, audio: deep }, feel: { pulse: 0 } });
    const lit = fake(4, 7, { aura: BLOOD() });
    lit.summoned = true;
    proto.onEnemyDeath.call(mk(), lit, { x: 4, y: 1, z: 7 }, { remote: true });
    expect(ignite).toHaveBeenCalledTimes(1);
    const [at, r, count, , life] = ignite.mock.calls[0];
    expect([at.x, at.z]).toEqual([4, 7]);
    expect(r).toBeLessThan(1);
    expect(count).toBeLessThanOrEqual(3);
    expect(life[1]).toBeLessThanOrEqual(6);
    const cold = fake(0, 0);
    cold.summoned = true;
    proto.onEnemyDeath.call(mk(), cold, { x: 0, y: 1, z: 0 });
    const stone = fake(0, 0, { aura: BLOOD(), flammable: false });
    stone.summoned = true;
    proto.onEnemyDeath.call(mk(), stone, { x: 0, y: 1, z: 0 });
    expect(ignite).toHaveBeenCalledTimes(1);
  });
});

describe('the embers a burning typo leaves, in co-op (review 3)', () => {
  /** A burning typo falls on a screen in session `net` (null: alone): that screen's fires, flared up. */
  const lie = (net: unknown) => {
    const fires = new GroundFires(40);
    const s = self({ net, blowBy: 0, caster: { fires }, summoned: new Map(), d: { world: { heightAt: () => 0 }, controller: { pos: { x: 0, y: 0, z: 0 } }, game: { hitStop: 0 }, hud: deep, audio: deep }, feel: { pulse: 0 } });
    const lit = fake(4, 7, { aura: BLOOD(), netId: 9 });
    lit.summoned = true;
    proto.onEnemyDeath.call(s, lit, { x: 4, y: 1, z: 7 }, { remote: true });
    for (let i = 0; i < 6; i++) fires.update(0.1);
    return fires;
  };

  it('they burn once, not once a player: the host\'s (and a lone player\'s) light what walks in, a guest\'s are only drawn', () => {
    // (The death runs on the host and, by netKilled, on every guest; each screen's fires burn through its own burnBy,
    // and a guest's tick is a blow sent to the host: SpellCast asks the fires what stands in them, GroundFires.burning.)
    const alone = lie(null), host = lie(self({ role: 'host' })), guest = lie(self({ role: 'guest' }));
    for (const f of [alone, host, guest]) expect(f.live).toBe(EMBERS.count);
    expect(alone.burning(4, 7, 0.9)).toBe(true);
    expect(host.burning(4, 7, 0.9)).toBe(true);
    expect(guest.burning(4, 7, 0.9)).toBe(false);
  });
});

// ---- drawing a horde ----

describe('a horde on screen: bars only for the wounded, bones on their turn', () => {
  const frame = (s: any) => proto.render.call(s, 1 / 60);
  /** A screen seen from the origin; `inView` false puts everything behind the camera. */
  const screen = (inView: boolean) => {
    vi.stubGlobal('window', { innerWidth: 1000, innerHeight: 500 });
    const enemyBar = vi.fn(), removeEnemyBar = vi.fn();
    const v = { x: 0, y: 0, z: inView ? 0.5 : 1.5, set() { return v; }, copy() { return v; }, project() { return v; } };
    const make = (enemies: unknown[]) => self({
      enemies, screen: v, frames: 0, hordeBars: new Set<number>(), bossBars: [], lockTarget: null, bladeFed: false, bladeColor: () => null,
      d: { camera: { position: { x: 0, y: 0, z: 0 } }, hud: { enemyBar, removeEnemyBar, lockMarker: () => {} } },
    });
    return { make, enemyBar, removeEnemyBar };
  };

  it('one at full health, even hunting you, has no bar and none is made for it', () => {
    const { make, enemyBar } = screen(true);
    const s = make([fake(5, 0, { aggro: true })]);
    for (let i = 0; i < 5; i++) frame(s);
    expect(enemyBar).not.toHaveBeenCalled();
  });

  it('wounded, it shows; whole again (or out of view), its bar is taken away and not written to', () => {
    const { make, enemyBar, removeEnemyBar } = screen(true);
    const e = fake(5, 0, { aggro: true, hp: 100 });
    const s = make([e]);
    frame(s);
    expect(enemyBar).toHaveBeenCalledTimes(1);
    expect(enemyBar.mock.calls[0][0]).toBe(e.id);
    expect(enemyBar.mock.calls[0][6]).toBe(true);
    e.hp = 240;
    frame(s); frame(s);
    expect(enemyBar).toHaveBeenCalledTimes(1);
    expect(removeEnemyBar).toHaveBeenCalledTimes(1);
    expect(removeEnemyBar).toHaveBeenCalledWith(e.id);
  });

  it('any other mob that hunts you keeps its bar, as before', () => {
    const { make, enemyBar } = screen(true);
    const s = make([fake(5, 0, { aggro: true, horde: false })]);
    frame(s);
    expect(enemyBar).toHaveBeenCalledTimes(1);
    expect(enemyBar.mock.calls[0][6]).toBe(true);
  });

  const held = (e: ReturnType<typeof fake>) => e.animate.mock.calls.map((c) => !!c[2]);

  it('near and in view every frame; past 25 m every second; past 45 m every third', () => {
    const { make } = screen(true);
    const near = fake(10, 0), mid = fake(30, 0), far = fake(0, 60);
    const s = make([near, mid, far]);
    for (let i = 0; i < 12; i++) frame(s);
    expect(held(near).filter((h) => !h).length).toBe(12);
    expect(held(mid).filter((h) => !h).length).toBe(6);
    expect(held(far).filter((h) => !h).length).toBe(4);
  });

  it('one right by the camera moves its bones every frame though the point over its head is off the screen (review 8)', () => {
    const { make } = screen(false);
    const close = fake(3, 0), behind = fake(0, -8);
    const s = make([close, behind]);
    for (let i = 0; i < 9; i++) frame(s);
    for (const e of [close, behind]) expect(held(e).some(Boolean)).toBe(false);
  });

  it('out of view every third, from 10 m off; and each on a turn of its own, not all on one frame', () => {
    const { make } = screen(false);
    const a = fake(15, 0), b = fake(16, 0), c = fake(17, 0);
    const s = make([a, b, c]);
    for (let i = 0; i < 9; i++) frame(s);
    for (const e of [a, b, c]) expect(held(e).filter((h) => !h).length).toBe(3);
    // Consecutive ids: one of the three moves each frame.
    for (let i = 0; i < 9; i++) expect([a, b, c].filter((e) => !held(e)[i]).length).toBe(1);
  });

  it('no other mob is ever held, nor a dead one', () => {
    const { make } = screen(false);
    const plain = fake(60, 0, { horde: false }), dead = fake(60, 0);
    dead.alive = false;
    const s = make([plain, dead]);
    for (let i = 0; i < 6; i++) frame(s);
    expect(held(plain).some(Boolean)).toBe(false);
    expect(held(dead).some(Boolean)).toBe(false);
  });
});

// ---- spawning ----

describe('a mob that comes while the game runs', () => {
  const bare = (def: EnemyDef): EnemyDef => ({ ...def, body: 'proxy' });
  const spawner = (o: object = {}) => {
    let told: boolean | null = null;
    const spawned = vi.fn((e: { summoned: boolean }) => { told = e.summoned; });
    const s = self({
      d: { world: { heightAt: () => 0 }, scene: { add: vi.fn(), remove: vi.fn() }, audio: deep, hud: deep, controller: { pos: { x: 0, y: 0, z: 0 } } },
      plus: 1, built: true, net: { role: 'host', spawned }, enemies: [] as unknown[], stash: null, nextNetId: 500, coopScale: () => 1, ...o,
    });
    return { s, spawned, told: () => told };
  };

  it('has the co-op health scale the mobs already there were given (a risen skeleton, a wave\'s typo)', () => {
    const { s } = spawner();
    proto.setCoopScale.call(s, (boss: boolean) => (boss ? 2.6 : 2.2));
    const e = proto.spawnEnemy.call(s, bare(ENEMY_DEFS.typo), 1, 2, true);
    expect(e.hpScale).toBeCloseTo(2.2, 6);
    expect(e.hp).toBeCloseTo(240 * 2.2, 6);
    // New Game+ on top of it; a boss by its own scale; alone, 1.
    const plus = spawner({ plus: 1.5 });
    proto.setCoopScale.call(plus.s, (boss: boolean) => (boss ? 2.6 : 2.2));
    expect(proto.spawnEnemy.call(plus.s, bare(ENEMY_DEFS.typo), 0, 0, true).hpScale).toBeCloseTo(3.3, 6);
    expect(proto.spawnEnemy.call(plus.s, bare(ENEMY_DEFS['cyclops-lord']), 0, 0, true).hpScale).toBeCloseTo(3.9, 6);
    expect(proto.spawnEnemy.call(spawner().s, bare(ENEMY_DEFS.typo), 0, 0, true).hpScale).toBe(1);
  });

  it('a typo is given the church street\'s way; nothing else is', () => {
    const { s } = spawner();
    expect(proto.spawnEnemy.call(s, bare(ENEMY_DEFS['typo-gold']), 0, 0, true).route).toBe(viaStreet);
    expect(proto.spawnEnemy.call(s, bare(ENEMY_DEFS['grave-skeleton']), 0, 0, true).route).toBeNull();
  });

  it('the guests are told it was called up, and that it is a runner, as it is spawned', () => {
    const a = spawner();
    const e = proto.spawnEnemy.call(a.s, bare(runnerOf(ENEMY_DEFS.typo)), 0, 0, true, {}, true);
    expect(a.spawned).toHaveBeenCalledTimes(1);
    expect(a.told()).toBe(true);
    expect(e.summoned).toBe(true);
    expect(e.netId).toBe(500);
    const b = spawner();
    proto.spawnEnemy.call(b.s, bare(ENEMY_DEFS.typo), 0, 0, true);
    expect(b.told()).toBe(false);
  });

  it('a boss\'s summons and the Frog God\'s reflections are told to the guests as called up too (review 4)', () => {
    // (spawnEnemy tells the guests of the mob as it makes it: what the flag is then is what they hear.)
    const told: boolean[] = [];
    const made: Array<{ summoned: boolean }> = [];
    const spawnEnemy = vi.fn((_def: unknown, x: number, z: number, _noRespawn?: boolean, _home?: unknown, summoned = false) => {
      const e = { ...fake(x, z), summoned };
      told.push(e.summoned);
      made.push(e);
      return e;
    });
    const s = self({
      spawnEnemy, summoned: new Map(), enemies: [] as unknown[], delayed: [] as unknown[], freeSpot: (x: number, z: number) => ({ x, z }),
      aimOf: () => ({ x: 5, y: 0, z: 0, vx: 0, vz: 0 }), d: { controller: { pos: { x: 5, y: 0, z: 0 } }, audio: deep, world: { heightAt: () => 0 } },
    });
    proto.bossAction.call(s, { ...fake(0, 0, { boss: true }), def: ENEMY_DEFS.necromancer }, 'summon');
    expect(spawnEnemy).toHaveBeenCalledTimes(2);
    proto.bossAction.call(s, { ...fake(0, 0, { boss: true }), def: ENEMY_DEFS['dmt-entity'] }, 'mirror');
    expect(spawnEnemy.mock.calls.length).toBeGreaterThan(2);
    expect(told.every(Boolean)).toBe(true);
    expect(made.every((m) => m.summoned)).toBe(true);
  });

  it('called up (a wave\'s typo): on open ground, hunting at once from far off, no loot, never back; none without its body', () => {
    const made: unknown[] = [];
    const spawnEnemy = vi.fn((def: unknown, x: number, z: number, noRespawn: boolean, _home: unknown, summoned: boolean) => { const e = { ...fake(x, z), def, noRespawn, summoned }; made.push(e); return e; });
    const s = self({ spawnEnemy, freeSpot: (x: number, z: number) => ({ x: x + 1, z }) });
    const e = proto.callUp.call(s, bare(ENEMY_DEFS.typo), -1010, 3048, 90);
    expect(e).toBe(made[0]);
    expect(spawnEnemy.mock.calls[0].slice(1)).toEqual([-1009, 3048, true, {}, true]);
    expect(e.brain.state).toBe('chase');
    expect(e.brain.p.aggroRange).toBe(90);
    expect(proto.callUp.call(s, { ...ENEMY_DEFS.typo, model: 'a-body-not-made' }, 0, 0, 90)).toBeNull();
    expect(spawnEnemy).toHaveBeenCalledTimes(1);
  });

  it('a late joiner is told of the ones still alive: every mob past the world\'s own, never another player', () => {
    const mk = (netId: number, o: object = {}) => ({ ...fake(0, 0, { netId }), ...o });
    const a = mk(3), b = mk(40), c = mk(41, { alive: false }), d = mk(42, { rival: 1 }), e = mk(57), local = mk(-1);
    const s = self({ enemies: [a, b, c, d, e, local], statics: 40 });
    expect(proto.runtimeMobs.call(s)).toEqual([b, e]);
  });

  it('a guest makes the host\'s runner as a runner (its bar measures against a runner\'s health)', () => {
    const spawnEnemy = vi.fn((def: unknown, x: number, z: number) => ({ ...fake(x, z), def }));
    const s = self({ spawnEnemy, enemyByNet: () => undefined });
    const r = proto.netSpawn.call(s, 77, 'typo-teal', 1, 2, 0.5, true, true);
    expect(r.def).toBe(runnerOf(ENEMY_DEFS['typo-teal']));
    expect(r.netId).toBe(77);
    expect(r.summoned).toBe(true);
    const w = proto.netSpawn.call(s, 78, 'typo-teal', 1, 2, 0.5, true);
    expect(w.def).toBe(ENEMY_DEFS['typo-teal']);
    // (One it already has is not made twice: a spawn told again to a late joiner.)
    expect(proto.netSpawn.call(self({ spawnEnemy, enemyByNet: () => r }), 77, 'typo-teal', 1, 2, 0, true, true)).toBeNull();
  });
});

describe('the capped spawners: the Alley of Graves\' risen dead, the typo wave', () => {
  const R = GRAVEYARD;
  const world = (o: Record<string, unknown> = {}) => {
    const enemies: Array<ReturnType<typeof fake>> = [];
    const born: number[] = [];
    let now = 0;
    const spawnEnemy = vi.fn((_def: unknown, x: number, z: number) => { const e = Object.assign(fake(x, z), { riseFromGrave: vi.fn() }); enemies.push(e); born.push(now); return e; });
    const despawn = vi.fn((e: ReturnType<typeof fake>) => { const i = enemies.indexOf(e); if (i >= 0) enemies.splice(i, 1); });
    const onWaveCancel = vi.fn();
    const s = self({
      enemies, spawnEnemy, despawn, net: null, packStep: proto.packStep, waveGround: null as unknown, onWaveCancel,
      packs: { graves: { list: [] as unknown[], gate: { wait: 3 } }, wave: { list: [] as unknown[], gate: { wait: 0 } } },
      marks: [{ x: R.x, y: 0, z: R.z }], d: { controller: { pos: { x: R.x, y: 0, z: R.z } } }, ...o,
    });
    const graves = (seconds: number, each?: () => void) => { for (let t = 0; t < seconds - 1e-9; t += 0.1) { now += 0.1; proto.updateGraveRising.call(s, 0.1); each?.(); } };
    return { s, enemies, born, spawnEnemy, despawn, onWaveCancel, graves };
  };
  const alive = (list: Array<{ alive: boolean }>) => list.filter((e) => e.alive).length;

  it('the grave pack is still capped at six, the first after 3 s, then one every 6 to 10 s', () => {
    const w = world();
    let most = 0;
    w.graves(120, () => { most = Math.max(most, alive(w.enemies)); });
    expect(most).toBe(6);
    expect(w.born.length).toBe(6);
    expect(w.born[0]).toBeGreaterThan(2.9);
    expect(w.born[0]).toBeLessThan(3.2);
    for (let i = 1; i < w.born.length; i++) {
      expect(w.born[i] - w.born[i - 1]).toBeGreaterThan(5.9);
      expect(w.born[i] - w.born[i - 1]).toBeLessThan(10.2);
    }
    // Each climbs out hunting the whole alley, at the foot of the graves' wall.
    for (const e of w.enemies) {
      expect(e.brain.p.aggroRange).toBe(30);
      expect(Math.abs(e.pos.x - R.x)).toBeCloseTo(2.3, 6);
      expect((e as any).riseFromGrave).toHaveBeenCalledWith(2.2);
    }
  });

  it('one falls and burns away: it is cleared, and the next rises at once', () => {
    const w = world();
    w.graves(120);
    const e = w.enemies[0];
    e.alive = false; e.object.visible = false;
    w.graves(0.3);
    expect(w.despawn).toHaveBeenCalledWith(e);
    expect(alive(w.enemies)).toBe(6);
    expect(w.born.length).toBe(7);
  });

  it('the dead rise for a friend walking the alley while the host is elsewhere, near the friend', () => {
    const friend = { x: R.x + 4, y: 0, z: R.z + 40 };
    const w = world({ marks: [{ x: 0, y: 0, z: 0 }, friend], d: { controller: { pos: { x: 0, y: 0, z: 0 } } } });
    w.graves(60);
    expect(w.born.length).toBeGreaterThan(2);
    for (const e of w.enemies) expect(Math.abs(e.pos.z - friend.z)).toBeLessThanOrEqual(16.01);
  });

  it('nobody left in the alley lays them all back down, and the wait starts again', () => {
    const w = world();
    w.graves(40);
    expect(w.enemies.length).toBeGreaterThan(2);
    w.s.marks = [{ x: 0, y: 0, z: 0 }];
    w.graves(0.2);
    expect(w.enemies.length).toBe(0);
    expect(w.s.packs.graves.gate.wait).toBe(3);
    w.graves(30);
    expect(w.spawnEnemy.mock.calls.length).toBeGreaterThan(0);
    expect(w.enemies.length).toBe(0);
  });

  it('a guest raises nothing: the host\'s dead come over the wire', () => {
    const w = world({ net: { role: 'guest' } });
    w.graves(60);
    expect(w.spawnEnemy).not.toHaveBeenCalled();
  });

  const waveAlive = (s: unknown) => Object.getOwnPropertyDescriptor(proto, 'waveAlive')!.get!.call(s) as number;

  it('the wave pack runs by the same gate: one at a time up to its cap, refilled as they fall', () => {
    const w = world();
    const make = vi.fn(() => { const e = fake(0, 0); w.enemies.push(e); return e; });
    proto.beginWave.call(w.s, { x: -1000, z: 3000, r: 75 });
    const step = (seconds: number, cap = 4, m: typeof make | null = make) => { for (let t = 0; t < seconds - 1e-9; t += 0.05) proto.waveStep.call(w.s, 0.05, cap, () => 0.5, m); };
    step(0.06);
    expect(make).toHaveBeenCalledTimes(1);
    step(10);
    expect(make).toHaveBeenCalledTimes(4);
    expect(waveAlive(w.s)).toBe(4);
    // Two fall and burn away: cleared from the pack, and two more come.
    for (const e of w.enemies.slice(0, 2)) { e.alive = false; e.object.visible = false; }
    step(2);
    expect(w.despawn).toHaveBeenCalledTimes(2);
    expect(make).toHaveBeenCalledTimes(6);
    expect(waveAlive(w.s)).toBe(4);
    // Nothing more to send: the dead are still cleared, nothing comes.
    w.enemies[0].alive = false;
    step(3, 4, null);
    expect(make).toHaveBeenCalledTimes(6);
    expect(waveAlive(w.s)).toBe(3);
  });

  it('a body that could not be made (no model yet) is not counted, and the gate tries again', () => {
    const w = world();
    const make = vi.fn(() => null);
    proto.beginWave.call(w.s, { x: 0, z: 0, r: 10 });
    for (let i = 0; i < 40; i++) proto.waveStep.call(w.s, 0.05, 4, () => 0.5, make);
    expect(make.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(waveAlive(w.s)).toBe(0);
  });

  it('cancelled, every one of the pack is taken out of the world and the wave\'s driver is told, once', () => {
    const w = world();
    const make = () => { const e = fake(0, 0); w.enemies.push(e); return e; };
    proto.beginWave.call(w.s, { x: 0, z: 0, r: 10 });
    for (let i = 0; i < 200; i++) proto.waveStep.call(w.s, 0.05, 5, () => 0.5, make);
    const other = fake(9, 9);
    w.enemies.push(other);
    proto.cancelWave.call(w.s);
    expect(w.enemies).toEqual([other]);
    expect(w.onWaveCancel).toHaveBeenCalledTimes(1);
    expect(w.s.waveGround).toBeNull();
    proto.cancelWave.call(w.s);
    expect(w.onWaveCancel).toHaveBeenCalledTimes(1);
  });

  it('won, the pack is let go: its dead burn away where they lie, and nobody is told of a cancel', () => {
    const w = world();
    const make = () => { const e = fake(0, 0); w.enemies.push(e); return e; };
    proto.beginWave.call(w.s, { x: 0, z: 0, r: 10 });
    for (let i = 0; i < 100; i++) proto.waveStep.call(w.s, 0.05, 3, () => 0.5, make);
    proto.endWave.call(w.s);
    expect(w.enemies.length).toBe(3);
    expect(w.despawn).not.toHaveBeenCalled();
    expect(w.onWaveCancel).not.toHaveBeenCalled();
    expect(waveAlive(w.s)).toBe(0);
    expect(w.s.waveGround).toBeNull();
  });

  it('a guest runs no wave of its own', () => {
    const w = world({ net: { role: 'guest' } });
    const make = vi.fn(() => fake(0, 0));
    for (let i = 0; i < 40; i++) proto.waveStep.call(w.s, 0.05, 4, () => 0.5, make);
    expect(make).not.toHaveBeenCalled();
  });

  const ground = { x: -1000, z: 3000, r: 75 };
  const leaving = (heroAt: { x: number; z: number }, friendAt: { x: number; z: number } | null, waveGround: unknown = ground) => {
    const cancelWave = vi.fn();
    const allies = friendAt ? [{ pos: { ...friendAt, y: 0 }, hp: 500, slot: 1 }] : [];
    const s = self({ cancelWave, waveGround, allies, enemies: [], windups: new Map(), projectiles: [], summoned: new Map(), contact: new Map(), d: { controller: { pos: { ...heroAt, y: 0 } } } });
    proto.resetAggro.call(s);
    return cancelWave;
  };

  it('the hero through a portal or back at the spawn with nobody left in the realm: the wave is cancelled', () => {
    expect(leaving({ x: 0, z: 40 }, null)).toHaveBeenCalledTimes(1);
    expect(leaving({ x: 0, z: 40 }, { x: 0, z: 30 })).toHaveBeenCalledTimes(1);
  });

  it('...not while a friend is still in it, nor for a move inside it, nor when no wave runs', () => {
    expect(leaving({ x: 0, z: 40 }, { x: -1010, z: 3030 })).not.toHaveBeenCalled();
    expect(leaving({ x: -1000, z: 3014 }, null)).not.toHaveBeenCalled();
    expect(leaving({ x: 0, z: 40 }, null, null)).not.toHaveBeenCalled();
  });

  it('a PvP match puts the mobs away: the wave is cancelled first, so none of it comes back with them', () => {
    const order: string[] = [];
    const a = fake(0, 0), b = fake(1, 1);
    const enemies = [a, b];
    const s = self({
      enemies, stash: null as unknown, projectiles: [], lockTarget: null,
      cancelWave: () => { order.push('cancel'); enemies.splice(enemies.indexOf(b), 1); },
      d: { scene: { remove: () => { order.push('stash'); } }, hud: deep },
    });
    proto.stashMobs.call(s);
    expect(order[0]).toBe('cancel');
    expect(s.stash).toEqual([a]);
  });
});
