/**
 * The whole-game review's deferred findings (round 10): C3-C12. Each test pins one finding.
 */
import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { SpellCast, type CasterStamp } from './SpellCast';
import { fakeHost } from './spellHost.fixture';
import { SPELLS } from './Spells';
import { CombatSystem } from './CombatSystem';
import { AttackTokens } from './EnemyBrain';

function mob(x: number, z: number, y = 0) {
  return {
    id: Math.random(), alive: true, pos: new Vector3(x, y, z), def: { height: 1.8, speed: 3, bodyRadius: 0.4 }, held: false, thrown: null as unknown,
    object: new Group(), leaps: 0, shoves: 0,
    shove(dx: number, dz: number) { this.shoves++; this.pos.x += dx; this.pos.z += dz; }, afflict() {}, leap() { this.leaps++; }, dodge() {},
  };
}
type M = ReturnType<typeof mob>;
const rock = () => { const g = new Group(); g.add(new Mesh(new BoxGeometry(1, 3, 1), new MeshStandardMaterial())); return g; };
const slotOf = (hero: string, id: string) => SPELLS[hero].findIndex((s) => s.id === id);

/** A host whose casting hero can change, recording which hero each hit was dealt as. */
function stampedHost(mobs: M[]) {
  let hero = 'A';
  let now: CasterStamp | null = null;
  const dealtAs: string[] = [];
  const solids: Array<{ gone: boolean }> = [];
  const r = fakeHost({
    enemies: mobs as never,
    reachable: (e, rr, at) => Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= rr + 0.4,
    stamp: () => ({ atk: hero === 'A' ? 100 : 1, element: hero as never }),
    as: (w) => { now = w; },
    hit: () => { dealtAs.push(String(now?.element ?? hero)); },
    burn: () => { dealtAs.push(String(now?.element ?? hero)); },
    model: (m) => (m === 'pinnacle' || m === 'purple-crystal' || m === 'boulder' ? rock() : null),
    solid: () => { const s = { gone: false }; solids.push(s); return () => { s.gone = true; }; },
  });
  r.host.controller.yaw = Math.PI / 2;
  return { ...r, dealtAs, solids, switchTo: (h: string) => { hero = h; } };
}

describe('C3: a lingering spell hits as the hero who cast it', () => {
  it("a fire tornado still whirling after the switch deals the caster's attack and element", () => {
    const a = mob(0, 6);
    const r = stampedHost([a]);
    const sc = new SpellCast(r.host);
    sc.cast('wizard', slotOf('wizard', 'fire-tornado'), new Vector3(0, 0, 8));
    r.switchTo('B');
    for (let t = 0; t < 4; t += 0.05) sc.update(0.05);
    expect(r.dealtAs.length).toBeGreaterThan(0);
    expect(new Set(r.dealtAs)).toEqual(new Set(['A']));
  });
  it('a fireball landing after the switch, and the fire it leaves, hit as the caster', () => {
    const a = mob(0, 12);
    const r = stampedHost([a]);
    const sc = new SpellCast(r.host);
    sc.cast('wizard', slotOf('wizard', 'fireball'), new Vector3(0, 0, 12));
    r.switchTo('B');
    for (let t = 0; t < 1; t += 0.05) sc.update(0.05);
    const landed = r.dealtAs.length;
    expect(landed).toBeGreaterThan(0);
    // (Then it stands in the fire the fireball left.)
    let spot: [number, number] | null = null;
    for (let x = -3; x <= 3 && !spot; x += 0.25) for (let z = 9; z <= 15 && !spot; z += 0.25) if (sc.fires.burning(x, z, 0.9)) spot = [x, z];
    expect(spot).not.toBeNull();
    a.pos.set(spot![0], 0, spot![1]);
    for (let t = 0; t < 1.5; t += 0.05) sc.update(0.05);
    expect(r.dealtAs.length).toBeGreaterThan(landed);
    expect(new Set(r.dealtAs)).toEqual(new Set(['A']));
  });
  it("a page-2 move's later ticks (Flame Body) hit as the caster", () => {
    const a = mob(0, 1);
    const r = stampedHost([a]);
    const sc = new SpellCast(r.host);
    sc.cast('wizard', slotOf('wizard', 'flame-body'), new Vector3(0, 0, 5));
    r.switchTo('B');
    for (let t = 0; t < 3; t += 0.05) sc.update(0.05);
    expect(r.dealtAs.length).toBeGreaterThan(2);
    expect(new Set(r.dealtAs)).toEqual(new Set(['A']));
  });
  it('the next cast by the new hero hits as the new hero', () => {
    const a = mob(0, 12);
    const r = stampedHost([a]);
    const sc = new SpellCast(r.host);
    r.switchTo('B');
    sc.cast('wizard', slotOf('wizard', 'fireball'), new Vector3(0, 0, 12));
    for (let t = 0; t < 1; t += 0.05) sc.update(0.05);
    expect(r.dealtAs.length).toBeGreaterThan(0);
    expect(new Set(r.dealtAs)).toEqual(new Set(['B']));
  });
  it("CombatSystem's spell blows use the stamp when one is set, else the hero on the field", () => {
    const proto = CombatSystem.prototype as any;
    const knight = { id: 'knight' };
    const s: any = { active: knight, spellWho: null, atkOf: () => 7, elementOf: () => 'geo' };
    expect(proto.spellAtk.call(s)).toBe(7);
    expect(proto.spellElement.call(s)).toBe('geo');
    s.spellWho = { atk: 99, element: 'pyro' };
    expect(proto.spellAtk.call(s)).toBe(99);
    expect(proto.spellElement.call(s)).toBe('pyro');
  });
});

describe("C4: Rock Armor, Fire Jets and Flame Body end with the caster's turn", () => {
  for (const [hero, id] of [['knight', 'rock-armor'], ['wizard', 'fire-jets'], ['wizard', 'flame-body']] as const) {
    it(`${id} stops at endSelf`, () => {
      const r = stampedHost([]);
      const sc = new SpellCast(r.host);
      sc.cast(hero, slotOf(hero, id), new Vector3(0, 0, 5));
      sc.update(0.05);
      expect(sc.reel.running).toBeGreaterThan(0);
      sc.reel.endSelf();
      expect(sc.reel.running).toBe(0);
    });
  }
});

describe('C6: what a released caster leaves standing comes down', () => {
  for (const [hero, id] of [['knight', 'pillars'], ['archer', 'water-shield']] as const) {
    it(`${id}: its solids go at release`, () => {
      const r = stampedHost([]);
      const sc = new SpellCast(r.host);
      sc.cast(hero, slotOf(hero, id), new Vector3(0, 0, 5));
      sc.update(0.05);
      expect(r.solids.length).toBeGreaterThan(0);
      sc.release();
      expect(r.solids.every((s) => s.gone)).toBe(true);
    });
  }
  it('the stone wall, flights, plants, groves and shards go at release', () => {
    const solids: Array<{ gone: boolean }> = [];
    const plant = () => ({ object: new Group(), scale: 1 });
    const { host, scene, sim } = fakeHost({
      solid: () => { const s = { gone: false }; solids.push(s); return () => { s.gone = true; }; },
      sprout: plant,
    });
    const sc = new SpellCast(host);
    const base = scene.children.length;
    sc.cast('knight', slotOf('knight', 'stone-wall'), new Vector3(0, 0, 6));
    sc.cast('wizard', slotOf('wizard', 'overgrowth'), new Vector3(8, 0, 8));
    sc.cast('archer', slotOf('archer', 'moonbomb'), new Vector3(0, 0, 3));
    for (let t = 0; t < 0.4; t += 0.05) sc.update(0.05);
    sc.cast('wizard', slotOf('wizard', 'fireball'), new Vector3(0, 0, 30));
    sc.update(0.02);
    expect(scene.children.length).toBeGreaterThan(base);
    expect(solids.length).toBeGreaterThan(0);
    sc.release();
    expect(solids.every((s) => s.gone)).toBe(true);
    const names = scene.children.slice(base).map((o) => o.name || o.type);
    expect(names).toEqual([]);
    expect(sim.pieces.filter((p) => !p.dead && (p.obj as Mesh | undefined)?.name === 'ice-shard')).toHaveLength(0);
    expect(sc.wallUp()).toBe(false);
  });
});

describe("C7: a friend's replay caster is cleaned up when they go", () => {
  it('a hole released while it bursts takes its dark dome with it', () => {
    const { host, scene } = fakeHost();
    const sc = new SpellCast(host);
    sc.cast('wizard', slotOf('wizard', 'black-hole'), new Vector3(0, 0, 10));
    for (let t = 0; t < 5.6; t += 0.05) sc.update(0.05);
    const dark = () => { let n = 0; scene.traverse((o) => { if (o.name === 'hole-dark') n++; }); return n; };
    expect(dark()).toBe(1);
    sc.release();
    expect(dark()).toBe(0);
  });
  it('dispose takes everything the caster added out of the scene', () => {
    const { host, scene } = fakeHost({ solid: () => () => {} });
    const sc = new SpellCast(host);
    sc.cast('knight', 0, new Vector3(0, 0, 8));
    sc.cast('archer', slotOf('archer', 'ice-wall'), new Vector3(0, 0, 8));
    for (let t = 0; t < 0.5; t += 0.05) sc.update(0.05);
    sc.dispose();
    expect(scene.children.map((o) => o.name || o.type)).toEqual([]);
  });
  it('a friend who leaves has their replay caster disposed, not only released', async () => {
    const { RemotePlayer } = await import('../net/RemotePlayers');
    const caster = { release: vi.fn(), dispose: vi.fn() };
    const s = self({ caster, rigs: new Map() });
    (RemotePlayer.prototype as any).dispose.call(s);
    expect(caster.dispose).toHaveBeenCalledTimes(1);
    expect(s.caster).toBeNull();
  });
});

/** Anything not given: a callable, endlessly nested no-op. */
const deep: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : deep), apply: () => deep });
function self<T extends object>(props: T): T & Record<string, any> {
  return new Proxy(props, { get: (t, k) => (k in t ? (t as any)[k] : deep) }) as T & Record<string, any>;
}
const proto = CombatSystem.prototype as any;

describe('C8 / C12: a despawned or stashed mob leaves nothing behind', () => {
  const body = (id: number) => ({ id, netId: -1, rival: -1, alive: true, object: new Group(), dropGems: vi.fn() });
  it('despawn forgets its stuck arrows and its bone list, and takes its circling gems away', () => {
    const e = body(5);
    const stuck = { clear: vi.fn() };
    const bonesOf = new Map([[5, [new Group()]]]);
    const s = self({ enemies: [e], windups: new Map(), stuck, bonesOf, net: null, grab: null, seized: null, lockTarget: null });
    proto.despawn.call(s, e);
    expect(stuck.clear).toHaveBeenCalledWith(5);
    expect(bonesOf.has(5)).toBe(false);
    expect(e.dropGems).toHaveBeenCalledWith(true);
  });
  it('stashing the mobs (PvP) takes their gems out of the scene too', () => {
    const e = body(6);
    const s = self({ enemies: [e], projectiles: [], stash: null, d: { scene: new Group(), hud: deep } });
    proto.stashMobs.call(s);
    expect(e.dropGems).toHaveBeenCalledWith(false);
  });
  it('Enemy.dropGems takes the gems group out of the scene (and frees it when asked)', async () => {
    const { Enemy } = await import('./Enemy');
    const { ENEMY_DEFS } = await import('../data/enemies');
    const e = new Enemy({ ...ENEMY_DEFS.beast, body: 'proxy' as const }, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
    const scene = new Group();
    const group = new Group();
    scene.add(group);
    (e as any).gems = { group, list: [], t: 0, spin: false, tumble: false };
    e.dropGems(true);
    expect(group.parent).toBeNull();
    expect((e as any).gems).toBeNull();
  });
});

describe('C9: a mob held or dazed in its wind-up lets its turn and its warning go', () => {
  for (const how of ['held', 'stunned', 'thrown'] as const) {
    it(`${how}: back to the chase, its token free`, async () => {
      const { Enemy } = await import('./Enemy');
      const { ENEMY_DEFS } = await import('../data/enemies');
      const e = new Enemy({ ...ENEMY_DEFS.beast, body: 'proxy' as const }, { x: 0, z: 0 } as never, { heightAt: () => 0 } as never);
      const tokens = new AttackTokens<typeof e>(2);
      e.tokens = tokens;
      tokens.take(e);
      e.brain.state = 'windup';
      if (how === 'held') e.held = true;
      else if (how === 'stunned') e.afflict('stun', 2);
      else e.thrown = { vx: 0, vy: 5, vz: 0, spin: 1, angle: 0 };
      e.update(0.02, [{ x: 1, y: 0, z: 0 }]);
      expect(e.state).not.toBe('windup');
      // (CombatSystem's settle: the token goes back from one no longer winding up or striking.)
      tokens.settle((x) => x.alive && (x.state === 'windup' || x.state === 'attack'));
      expect(tokens.holds(e)).toBe(false);
    });
  }
});

describe('C10: Dust Kick, Gale Shot and Wrecking Charge never hit what they cannot reach', () => {
  const unreachable = (hero: string, id: string, at: M) => {
    const hits: M[] = [];
    const { host } = fakeHost({ enemies: [at] as never, reachable: () => false, hit: (e) => { hits.push(e as never); } });
    host.controller.yaw = Math.PI / 2;
    const sc = new SpellCast(host);
    sc.cast(hero, slotOf(hero, id), new Vector3(0, 0, 6));
    for (let t = 0; t < 0.6; t += 0.05) sc.update(0.05);
    return hits;
  };
  for (const [hero, id] of [['knight', 'dust-kick'], ['archer', 'gale-shot'], ['knight', 'wrecking-charge']] as const) {
    it(`${id}: a mob right in front, on the floor above, is not hit`, () => {
      expect(unreachable(hero, id, mob(0, 2, 6))).toHaveLength(0);
    });
  }
});

describe('C11: Chain Hook and Water Whip pull through the safe move, never through walls', () => {
  it('the hook pulls by shoves (a wall stops it), never by writing its position', () => {
    const a = mob(0, 10);
    a.shove = function (this: M) { this.shoves++; };  // a wall: every step refused
    const { host } = fakeHost({ enemies: [a] as never });
    host.controller.yaw = Math.PI / 2;
    const sc = new SpellCast(host);
    sc.cast('knight', slotOf('knight', 'chain-hook'), new Vector3(0, 0, 10));
    expect(a.shoves).toBeGreaterThan(0);
    expect(a.pos.z).toBe(10);
  });
  it('the hook still brings a mob on open ground to his feet', () => {
    const a = mob(0, 10);
    const { host } = fakeHost({ enemies: [a] as never });
    host.controller.yaw = Math.PI / 2;
    const sc = new SpellCast(host);
    sc.cast('knight', slotOf('knight', 'chain-hook'), new Vector3(0, 0, 10));
    expect(a.pos.z).toBeCloseTo(1.6, 1);
  });
  it('the whip drags by shoves (a wall stops it)', () => {
    const a = mob(0, 8);
    a.shove = function (this: M) { this.shoves++; };
    const r = stampedHost([a]);
    const sc = new SpellCast(r.host);
    sc.cast('archer', slotOf('archer', 'water-whip'), new Vector3(0, 0, 8));
    for (let t = 0; t < 0.7; t += 0.05) sc.update(0.05);
    expect(a.shoves).toBeGreaterThan(0);
    expect(a.pos.z).toBe(8);
  });
});
