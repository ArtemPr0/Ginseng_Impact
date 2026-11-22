import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { HOLE_BURST, SpellCast, type SpellHost } from './SpellCast';
import { Color } from 'three';

import { fakeHost } from './spellHost.fixture';
export { fakeHost };

const runes = (scene: Group) => {
  const out: Mesh[] = [];
  scene.traverse((o) => { if (o.name === 'rune' && o.visible) out.push(o as Mesh); });
  return out;
};

describe('No circles once a spell is cast (playtest 2026-11-18: circles only while placing it)', () => {
  it('no rune circle shows at the hand, the target or the hero after any page-1 cast', () => {
    for (const [hero, n] of [['wizard', 7], ['knight', 7], ['archer', 7]] as const) {
      for (let i = 0; i < n; i++) {
        const { host, scene } = fakeHost({ solid: () => () => {} });
        const sc = new SpellCast(host);
        sc.cast(hero, i, new Vector3(0, 0, 12));
        let most = 0;
        for (let k = 0; k < 10; k++) { sc.update(0.1); most = Math.max(most, runes(scene).length); }
        expect(`${hero} ${i}: ${most}`).toBe(`${hero} ${i}: 0`);
      }
    }
  });
});

describe('SpellCast fire (v12: the reel\'s fireball)', () => {
  it('a fireball lands as a volumetric explosion and leaves the ground burning', () => {
    const { host } = fakeHost();
    const sc = new SpellCast(host);
    sc.cast('wizard', 0, new Vector3(0, 0, 12));
    for (let i = 0; i < 10; i++) sc.update(0.1);
    expect(sc.explosions.live).toBeGreaterThan(30);
    expect(sc.fires.live).toBeGreaterThanOrEqual(15);
  });
  it('a mob standing in the fire burns, a little every half second', () => {
    const e = { id: 1, alive: true, pos: new Vector3(0, 0, 12), def: {} } as never;
    let burns = 0;
    const { host } = fakeHost({ enemies: [e], hit: (_e, mult) => { if (mult < 0.5) burns++; } });
    const sc = new SpellCast(host);
    sc.fires.ignite(new Vector3(0, 0, 12), 1, 10, () => 0);
    for (let i = 0; i < 30; i++) sc.update(0.1);
    expect(burns).toBeGreaterThanOrEqual(4);
  });
});

function mob(x: number, z: number) {
  return { id: Math.random(), alive: true, pos: new Vector3(x, 0, z), def: { height: 1.8 }, held: false, thrown: null as unknown, object: new Group(), shove() {}, afflict() {} };
}

describe('SpellCast black hole (v12: in the sky, as in the reel)', () => {
  const coreY = (scene: Group) => { let y = -Infinity; scene.traverse((o) => { if (o.name === 'core') y = o.getWorldPosition(new Vector3()).y; }); return y; };
  it('opens 8-12 m above where it is aimed', () => {
    const { host, scene } = fakeHost();
    const sc = new SpellCast(host);
    sc.cast('wizard', 1, new Vector3(0, 2, 10));
    sc.update(0.1);
    scene.updateMatrixWorld(true);
    expect(coreY(scene)).toBeGreaterThanOrEqual(10);
    expect(coreY(scene)).toBeLessThanOrEqual(14);
  });
  it('tears what stands under it apart block by block, all the time it is open', () => {
    const tears: number[] = [];
    const { host } = fakeHost({ tear: (_x, _z, r, n) => { tears.push(r); return n; } });
    const sc = new SpellCast(host);
    sc.cast('wizard', 1, new Vector3(0, 0, 10));
    for (let i = 0; i < 40; i++) sc.update(0.1);
    expect(tears.length).toBeGreaterThan(10);
    expect(Math.min(...tears)).toBeGreaterThanOrEqual(6);
  });
  it('lifts mobs up into it, spiralling, and flings out those it has not eaten when it collapses', () => {
    // (v13: one that reaches the core is eaten; this one starts far enough out to be spinning still at the end.)
    const e = mob(8.5, 10);
    const { host } = fakeHost({ enemies: [e as never] });
    const sc = new SpellCast(host);
    sc.cast('wizard', 1, new Vector3(0, 0, 10));
    let top = 0;
    for (let i = 0; i < 30; i++) { sc.update(0.1); top = Math.max(top, e.pos.y); }
    expect(e.held).toBe(true);
    expect(top).toBeGreaterThan(4);
    for (let i = 0; i < 60; i++) sc.update(0.1);
    expect(e.held).toBe(false);
    expect(e.thrown).toBeTruthy();
  });
  it('rubble rises up into it', () => {
    const { host, sim } = fakeHost();
    const p = sim.add({ x: 3, y: 0.3, z: 10, r: 0.3, box: { x: 0.2, y: 0.2, z: 0.2 }, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, density: 2000 });
    const sc = new SpellCast(host);
    sc.cast('wizard', 1, new Vector3(0, 0, 10));
    let top = 0;
    for (let i = 0; i < 25; i++) { sc.update(0.1); sim.step(0.1); top = Math.max(top, p.y); }
    expect(top).toBeGreaterThan(4);
  });
});

describe('SpellCast tornadoes (v12: the reel\'s, fire and storm)', () => {
  const named = (scene: Group, n: string) => { let f = null as null | { scale: Vector3 }; scene.traverse((o) => { if (o.name === n) f = o; }); return f; };
  for (const [hero, slot, label] of [['wizard', 2, 'fire'], ['archer', 4, 'storm']] as const) {
    it(`${label}: tears buildings apart, sucks a mob up its funnel and flings it out, burns the ground it crosses`, () => {
      const tears: number[] = [];
      const e = mob(0, 6);
      const { host } = fakeHost({ enemies: [e as never], tear: (_x, _z, r, n) => { tears.push(r); return n; } });
      host.controller.yaw = Math.PI / 2;
      const sc = new SpellCast(host);
      sc.cast(hero, slot, new Vector3(0, 0, 6));
      let top = 0, held = false, fires = 0;
      for (let i = 0; i < 90; i++) { sc.update(0.1); top = Math.max(top, e.pos.y); held ||= e.held; fires = Math.max(fires, sc.fires.live); }
      expect(tears.length).toBeGreaterThan(8);
      expect(held).toBe(true);
      expect(top).toBeGreaterThan(3);
      expect(e.held).toBe(false);
      expect(e.thrown).toBeTruthy();
      expect(fires).toBeGreaterThan(label === 'fire' ? 10 : 2);
    });
  }
  it('storm: a grey funnel under a dark storm cloud spreading wide over the sky, gone when it ends', () => {
    const { host, scene } = fakeHost();
    const sc = new SpellCast(host);
    sc.cast('archer', 4, new Vector3(0, 0, 10));
    for (let i = 0; i < 20; i++) sc.update(0.1);
    expect(named(scene, 'storm-funnel')).toBeTruthy();
    // The shelf cloud: billowing puffs hanging over it, spread wide.
    expect(sc.explosions.live).toBeGreaterThanOrEqual(40);
    expect(sc.explosions.meanY()).toBeGreaterThan(9);
    expect(sc.explosions.extent(new Vector3(0, 0, 10))).toBeGreaterThan(12);
    for (let i = 0; i < 80; i++) sc.update(0.1);
    expect(named(scene, 'storm-funnel')).toBeNull();
  });
});

describe('SpellCast Stone Wall (v12: Sir Aldric pulls a wall of stone out of the ground and kicks it apart)', () => {
  const wall = (scene: Group) => { let w: Group | null = null; scene.traverse((o) => { if (o.name === 'stone-wall') w = o as Group; }); return w as Group | null; };
  const blocks = (w: Group) => w.children.filter((c) => c.name === 'chunk');
  it('a wall of stone blocks rises at the crosshair, across his line of sight, solid to walk into', () => {
    let solids = 0;
    const { host, scene } = fakeHost({ solid: () => { solids++; return () => { solids--; }; } });
    host.controller.yaw = Math.PI / 2;
    const sc = new SpellCast(host);
    sc.cast('knight', 4, new Vector3(0, 0, 8));
    for (let i = 0; i < 10; i++) sc.update(0.1);
    const w = wall(scene)!;
    expect(w).toBeTruthy();
    const b = blocks(w);
    expect(b.length).toBeGreaterThanOrEqual(30);
    const xs = b.map((o) => o.position.x), zs = b.map((o) => o.position.z), ys = b.map((o) => o.position.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(4);
    expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(1.2);
    expect(Math.max(...ys)).toBeGreaterThan(3.2);
    expect(solids).toBeGreaterThanOrEqual(4);
    expect(sc.wallUp()).toBe(true);
  });
  /** Raised at z 8 facing +z, then thrown at `to`; steps `seconds`. */
  function thrown(to: Vector3, over: Partial<SpellHost> = {}, seconds = 2.5) {
    let solids = 0;
    const hits: unknown[] = [];
    const smashed: number[] = [];
    const { host, sim } = fakeHost({ solid: () => { solids++; return () => { solids--; }; }, hit: (x) => hits.push(x), smash: (_x, _y, z) => smashed.push(z), ...over });
    host.controller.yaw = Math.PI / 2;
    const sc = new SpellCast(host);
    sc.cast('knight', 4, new Vector3(0, 0, 8));
    for (let i = 0; i < 10; i++) sc.update(0.1);
    sc.kickWall(to);
    const whole = { up: sc.wallUp(), solids, pieces: sim.pieces.length };
    for (let i = 0; i < 4; i++) { sim.step(0.05); sc.update(0.05); }
    const early = sim.pieces.length;
    for (let t = 0.2; t < seconds; t += 0.05) { sim.step(0.05); sc.update(0.05); }
    const z = sim.pieces.length ? sim.pieces.reduce((a, p) => a + p.z, 0) / sim.pieces.length : NaN;
    return { whole, early, hits, smashed, z, pieces: sim.pieces.length };
  }
  it('thrown (playtest 2026-11-18: "throw that wall into the snail"): it flies whole to the crosshair 20 m off and shatters there on what it hits', () => {
    const e = mob(0, 20);
    const r = thrown(new Vector3(0, 0, 20), { enemies: [e as never] });
    expect(r.whole).toEqual({ up: false, solids: 0, pieces: 0 });
    // In flight it is still one wall, not blocks.
    expect(r.early).toBe(0);
    expect(r.hits).toContain(e);
    expect(r.pieces).toBeGreaterThanOrEqual(30);
    expect(r.z).toBeGreaterThan(15);
    expect(r.smashed.length).toBeGreaterThan(0);
  });
  it('a mob in its way stops it: it smashes into that mob, not past it', () => {
    const e = mob(0, 14);
    const r = thrown(new Vector3(0, 0, 26), { enemies: [e as never] });
    expect(r.hits).toContain(e);
    expect(r.z).toBeLessThan(19);
  });
  it('it breaks against something solid in its way (the snail\'s shell), never through it', () => {
    const r = thrown(new Vector3(0, 0, 26), { heightAt: (_x, z) => (z > 15 && z < 30 ? 9 : 0) });
    expect(r.pieces).toBeGreaterThanOrEqual(30);
    expect(r.z).toBeLessThan(16.5);
    expect(Math.min(...r.smashed)).toBeLessThan(16.5);
  });
  it('left standing, it crumbles after about ten seconds', () => {
    let solids = 0;
    const { host, sim } = fakeHost({ solid: () => { solids++; return () => { solids--; }; } });
    const sc = new SpellCast(host);
    sc.cast('knight', 4, new Vector3(0, 0, 8));
    for (let i = 0; i < 115; i++) sc.update(0.1);
    expect(sc.wallUp()).toBe(false);
    expect(solids).toBe(0);
    expect(sim.pieces.length).toBeGreaterThan(0);
  });
});

describe('SpellCast Stone Wall before its model has loaded', () => {
  it('raises nothing and breaks nothing (the dust and rumble still come)', () => {
    const { host, scene } = fakeHost({ model: () => null });
    const sc = new SpellCast(host);
    expect(() => { sc.cast('knight', 4, new Vector3(0, 0, 8)); for (let i = 0; i < 5; i++) sc.update(0.1); }).not.toThrow();
    expect(sc.wallUp()).toBe(false);
    let w = false;
    scene.traverse((o) => { if (o.name === 'stone-wall') w = true; });
    expect(w).toBe(false);
  });
});

// Playtest 2026-11-18: "show that the mobs fly out when we use the spikes" — a hop of 1.8 m read as nothing.
describe('SpellCast Earthsplitter throws mobs (they fly out of the spikes)', () => {
  const foe = (x: number, z: number) => ({ ...mob(x, z), leap() {}, def: { height: 1.8, speed: 3 } });
  it('a mob on the line is flung up and off to the side it stood on; one at the end flies out of the burst', () => {
    const side = foe(0.4, 4), end = foe(0.8, 9.5), boss = { ...foe(-0.5, 6), def: { height: 1.8, speed: 3, boss: true } };
    const { host } = fakeHost({ enemies: [side, end, boss] as never });
    host.controller.yaw = Math.PI / 2;
    const sc = new SpellCast(host);
    sc.cast('knight', 0, new Vector3(0, 0, 10));
    for (let i = 0; i < 12; i++) sc.update(0.1);
    const fs = side.thrown as { vx: number; vy: number; vz: number } | null;
    expect(fs).not.toBeNull();
    expect(fs!.vy).toBeGreaterThanOrEqual(9);
    expect(fs!.vx).toBeGreaterThan(2);
    const fe = end.thrown as { vx: number; vy: number } | null;
    expect(fe).not.toBeNull();
    expect(fe!.vy).toBeGreaterThanOrEqual(10);
    expect(boss.thrown).toBeNull();
  });
});

describe('SpellCast Earthsplitter (v13: a ring of spiky rocks bursts up where the fissure ends)', () => {
  it('the rocks round the end lean out of it, then sink back into the ground', () => {
    const rock = new Group();
    rock.add(new Mesh(new BoxGeometry(1, 3, 1), new MeshStandardMaterial()));
    const { host, scene } = fakeHost({ model: (id) => (id === 'pinnacle' ? rock : null) });
    host.controller.yaw = Math.PI / 2;
    const sc = new SpellCast(host);
    sc.cast('knight', 0, new Vector3(0, 0, 6));
    for (let i = 0; i < 5; i++) sc.update(0.1);
    let spikes: InstancedMesh | null = null;
    scene.traverse((o) => { if (o.name === 'spikes') spikes = o as InstancedMesh; });
    expect(spikes).toBeTruthy();
    const m = spikes! as InstancedMesh;
    const end = new Vector3(0, 0, 6);
    let out = 0, ring = 0;
    const mat = new Matrix4(), p = new Vector3(), q = new Quaternion(), sc3 = new Vector3();
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, mat);
      mat.decompose(p, q, sc3);
      const d = Math.hypot(p.x - end.x, p.z - end.z);
      // (Not the fissure's own spikes, running up the line to it along x = 0.)
      if (d < 1.5 || d > 5 || (Math.abs(p.x) < 1.2 && p.z < 6)) continue;
      ring++;
      const away = new Vector3(p.x - end.x, 0, p.z - end.z).normalize();
      if (new Vector3(0, 1, 0).applyQuaternion(q).dot(away) > 0.15) out++;
    }
    expect(ring).toBeGreaterThanOrEqual(8);
    expect(out / ring).toBeGreaterThan(0.7);
    for (let i = 0; i < 50; i++) sc.update(0.1);
    expect(sc.spikes.count).toBe(0);
  });
});

describe('SpellCast.impact (v12: every spell hit lands as the reel\'s blast)', () => {
  it('a hot impact billows, tears blocks loose and leaves fires', () => {
    const tears: number[] = [];
    const { host } = fakeHost({ tear: (_x, _z, _r, n) => { tears.push(n); return n; } });
    const sc = new SpellCast(host);
    sc.impact(new Vector3(0, 0, 5), 0xffd27a, 2, { fires: 4, tear: 5 });
    sc.update(0.1);
    expect(sc.explosions.live).toBeGreaterThan(15);
    expect(sc.fires.live).toBe(4);
    expect(tears).toEqual([5]);
  });
  it('a cold one billows without fires', () => {
    const { host } = fakeHost();
    const sc = new SpellCast(host);
    sc.impact(new Vector3(0, 0, 5), 0x7fe8ff, 2);
    sc.update(0.1);
    expect(sc.explosions.live).toBeGreaterThan(15);
    expect(sc.fires.live).toBe(0);
  });
});

describe('SpellCast older spells use the v12 blasts', () => {
  const run = (hero: string, slot: number, over: Partial<SpellHost> = {}) => {
    const tears: number[] = [];
    const { host } = fakeHost({ tear: (_x, _z, _r, n) => { tears.push(n); return n; }, ...over });
    const sc = new SpellCast(host);
    sc.cast(hero, slot, new Vector3(0, 0, 10));
    for (let i = 0; i < 12; i++) sc.update(0.1);
    return { sc, tears };
  };
  it('storm arrow: a blast and a few fires where the bolt strikes', () => {
    const { sc } = run('archer', 2);
    expect(sc.explosions.live).toBeGreaterThan(15);
    expect(sc.fires.live).toBeGreaterThanOrEqual(3);
  });
  it('frost arrow: an icy burst, nothing burning', () => {
    const { sc } = run('archer', 1);
    expect(sc.explosions.live).toBeGreaterThan(15);
    expect(sc.fires.live).toBe(0);
  });
  it('gale shot tears blocks loose down its cone', () => {
    const { tears } = run('archer', 3);
    expect(tears.length).toBeGreaterThanOrEqual(3);
  });
  it('wrecking charge tears blocks loose along its rush', () => {
    const { tears } = run('knight', 1);
    expect(tears.length).toBeGreaterThanOrEqual(2);
  });
  it('earthsplitter tears the blocks off what it lands by', () => {
    const { tears } = run('knight', 0);
    expect(tears.length).toBeGreaterThanOrEqual(1);
  });
});

describe('SpellCast.skillImpact (the 1-2 slot skills land as v12 blasts)', () => {
  const at = new Vector3(0, 0, 5);
  const one = (kind: Parameters<SpellCast['skillImpact']>[0]) => {
    const tears: number[] = [];
    const { host } = fakeHost({ tear: (_x, _z, _r, n) => { tears.push(n); return n; } });
    const sc = new SpellCast(host);
    sc.skillImpact(kind, at, 0xff3a4a);
    sc.update(0.1);
    return { sc, tears };
  };
  it('a falling star: a blast, a couple of fires, blocks off', () => {
    const { sc, tears } = one('star');
    expect(sc.explosions.live).toBeGreaterThan(15);
    expect(sc.fires.live).toBeGreaterThanOrEqual(2);
    expect(tears[0]).toBeGreaterThan(0);
  });
  it('the crescent breaking: a blast and blocks off, no fire (it burns its own ground)', () => {
    const { sc, tears } = one('crescent');
    expect(sc.explosions.live).toBeGreaterThan(15);
    expect(sc.fires.live).toBe(0);
    expect(tears[0]).toBeGreaterThan(0);
  });
  it('a volley arrow: a small puff, a block or two', () => {
    const { sc, tears } = one('arrow');
    expect(sc.explosions.live).toBeGreaterThan(0);
    expect(sc.explosions.live).toBeLessThanOrEqual(40);
    expect(tears[0]).toBeGreaterThan(0);
  });
});

describe('SpellCast overgrowth (v12)', () => {
  it('its roots prise blocks off anything built where it grows', () => {
    const tears: number[] = [];
    const { host } = fakeHost({ tear: (_x, _z, _r, n) => { tears.push(n); return n; } });
    new SpellCast(host).cast('wizard', 3, new Vector3(0, 0, 8));
    expect(tears.length).toBe(1);
  });
});

describe('SpellCast warns the mobs under its rune circles', () => {
  it('a mob inside the circle is told to dodge, one far off is not', () => {
    const asked: number[] = [];
    const near = { ...mob(0, 11), dodge: () => { asked.push(1); return false; } };
    const far = { ...mob(40, 40), dodge: () => { asked.push(2); return false; } };
    const { host } = fakeHost({ enemies: [near, far] as never });
    new SpellCast(host).cast('wizard', 0, new Vector3(0, 0, 12));
    expect(asked).toEqual([1]);
  });
});

describe('SpellCast lasting spells keep sounding (v12 sound beds)', () => {
  it('the black hole, both tornadoes and a fireball\'s fires start a bed', () => {
    const beds: string[] = [];
    for (const [hero, slot] of [['wizard', 1], ['wizard', 2], ['archer', 4], ['wizard', 0]] as const) {
      const { host } = fakeHost({ audio: new Proxy({}, { get: (_t, k) => (...a: unknown[]) => { if (k === 'bed') beds.push(String(a[0])); } }) as SpellHost['audio'] });
      const sc = new SpellCast(host);
      sc.cast(hero, slot, new Vector3(0, 0, 10));
      for (let i = 0; i < 10; i++) sc.update(0.1);
    }
    expect(beds).toEqual(['hole', 'tornado', 'fire', 'tornado', 'fire']);
  });
});

describe('review 2026-11-16 fixes', () => {
  it('fire ticks are burns (damage over time), not heavy hits', () => {
    const e = { id: 1, alive: true, pos: new Vector3(0, 0, 12), def: {} } as never;
    let burns = 0, hits = 0;
    const { host } = fakeHost({ enemies: [e], hit: () => { hits++; }, burn: () => { burns++; } });
    const sc = new SpellCast(host);
    sc.fires.ignite(new Vector3(0, 0, 12), 1, 10, () => 0);
    for (let i = 0; i < 30; i++) sc.update(0.1);
    expect(burns).toBeGreaterThanOrEqual(4);
    expect(hits).toBe(0);
  });
  it('the wall is thrown where he aims when he throws, not the way he faced when he raised it', () => {
    const { host, sim } = fakeHost();
    const sc = new SpellCast(host);
    host.controller.yaw = Math.PI / 2;
    sc.cast('knight', 4, new Vector3(0, 0, 6));
    for (let i = 0; i < 10; i++) sc.update(0.1);
    // He walks round it and throws it back the other way (-z).
    host.controller.yaw = -Math.PI / 2;
    sc.kickWall(new Vector3(0, 0, -10));
    for (let i = 0; i < 50; i++) { sim.step(0.05); sc.update(0.05); }
    expect(sim.pieces.length).toBeGreaterThan(10);
    expect(sim.pieces.reduce((a, p) => a + p.z, 0) / sim.pieces.length).toBeLessThan(-4);
  });
});

describe('the black hole\'s collapse (critic round 2: it burst as a flat white disc)', () => {
  it('bursts deep violet, not near-white, with a flash that lights the scene without blowing it out', () => {
    const hsl = new Color(HOLE_BURST.hot).getHSL({ h: 0, s: 0, l: 0 });
    expect(hsl.s).toBeGreaterThanOrEqual(0.8);
    expect(hsl.l).toBeLessThanOrEqual(0.7);
    expect(HOLE_BURST.flash).toBeLessThanOrEqual(70);
  });
});

describe('the black hole ends as in the reel (playtest 2026-11-18, third round: "more epic than just purple smoke")', () => {
  const named = (scene: Group, n: string) => { let f = null as null | Group; scene.traverse((o) => { if (o.name === n) f = o as Group; }); return f as Group | null; };
  it('keeps what it swallowed and, when it bursts, blasts it all out wide and it rains down', () => {
    const { host, sim } = fakeHost();
    const pieces = [0.4, -0.6, 1.2].map((x) => sim.add({ x, y: 0.3, z: 10, r: 0.3, box: { x: 0.2, y: 0.2, z: 0.2 }, density: 2000, obj: new Group() as never }));
    const sc = new SpellCast(host);
    sc.cast('wizard', 1, new Vector3(0, 0, 10));
    let t = 0, burstAt = -1;
    const speed = (p: typeof pieces[0]) => Math.hypot(p.vx, p.vz);
    let fastest = 0;
    for (let i = 0; i < 120; i++) {
      sc.update(0.05); sim.step(0.05); t += 0.05;
      if (burstAt < 0 && pieces.some((p) => speed(p) > 8)) burstAt = t;
      if (burstAt > 0) fastest = Math.max(fastest, ...pieces.map(speed));
    }
    for (const p of pieces) expect(p.dead).toBeFalsy();
    expect(burstAt).toBeGreaterThan(5);
    expect(fastest).toBeGreaterThan(12);
    for (const p of pieces) expect((p.obj as unknown as Group).scale.x).toBeGreaterThan(0.8);
    // Flung out, far from where it was eaten, and coming down.
    expect(Math.max(...pieces.map((p) => Math.hypot(p.x, p.z - 10)))).toBeGreaterThan(10);
  });
  it('a shockwave ring spreads flat and wide from the point it collapsed to, then is gone', () => {
    const { host, scene } = fakeHost();
    const sc = new SpellCast(host);
    sc.cast('wizard', 1, new Vector3(0, 0, 10));
    let widest = 0, seen = false;
    for (let i = 0; i < 160; i++) {
      sc.update(0.05);
      const r = named(scene, 'hole-shock');
      if (r) { seen = true; widest = Math.max(widest, r.scale.x); expect(Math.abs(r.rotation.x + Math.PI / 2)).toBeLessThan(0.3); }
    }
    expect(seen).toBe(true);
    expect(widest).toBeGreaterThan(25);
    expect(named(scene, 'hole-shock')).toBeNull();
  });
  it('the view goes dark violet as it implodes (no trip warp: its colours swirled for seconds), then flashes when it bursts', () => {
    const calls: string[] = [];
    const { host, scene } = fakeHost({ trip: () => calls.push('trip'), pulse: (n: number) => calls.push(`pulse ${n}`) } as never);
    const sc = new SpellCast(host);
    sc.cast('wizard', 1, new Vector3(0, 0, 10));
    let dark = 0;
    for (let i = 0; i < 80; i++) {
      sc.update(0.1);
      const d = named(scene, 'hole-dark') as unknown as { scale: Vector3; material: { opacity: number } } | null;
      if (d && !calls.length) { dark = Math.max(dark, d.material.opacity); expect(d.scale.x).toBeGreaterThan(40); }
    }
    expect(dark).toBeGreaterThan(0.3);
    expect(calls).toEqual(['pulse 1']);
    expect(named(scene, 'hole-dark')).toBeNull();
  });
  it('released in its last moments (its caster left), the dark dome goes with it (review 2026-11-22)', () => {
    const { host, scene } = fakeHost();
    const sc = new SpellCast(host);
    sc.cast('wizard', 1, new Vector3(0, 0, 10));
    for (let i = 0; i < 2000 && !named(scene, 'hole-dark'); i++) sc.update(0.02);
    expect(named(scene, 'hole-dark')).not.toBeNull();
    sc.release();
    expect(named(scene, 'hole-dark')).toBeNull();
  });
});

describe('Wrecking Charge leaves a speed wake (critic round 3: the rush showed nothing on screen)', () => {
  it('feeds a ribbon trail behind him while he rushes, and lets it go when the rush ends', () => {
    const trails: Array<{ id: string; on: boolean; ay: number; by: number }> = [];
    const fx = new Proxy({}, { get: (_t, k) => (...a: unknown[]) => {
      if (k === 'trail') trails.push({ id: a[0] as string, on: a[4] as boolean, ay: (a[1] as Vector3).y, by: (a[2] as Vector3).y });
    } }) as SpellHost['fx'];
    const { host } = fakeHost({ fx });
    const sc = new SpellCast(host);
    sc.cast('knight', 1, new Vector3(0, 0, 10));
    for (let i = 0; i < 10; i++) sc.update(0.1);
    const fed = trails.filter((t) => t.on);
    expect(fed.length).toBeGreaterThanOrEqual(3);
    expect(new Set(fed.map((t) => t.id)).size).toBe(1);
    // A tall ribbon, from about the knees to the shoulders.
    expect(fed[0].by - fed[0].ay).toBeGreaterThan(0.8);
    expect(trails[trails.length - 1].on).toBe(false);
  });
});

describe('Gale Shot shows its wind (critic round 3: the cone was invisible but for a little dust)', () => {
  it('sweeps wind fronts across its cone, out to its reach, along her heading', () => {
    const arcs: Array<{ yaw: number; radius: number; half: number }> = [];
    const fx = new Proxy({}, { get: (_t, k) => (...a: unknown[]) => {
      if (k === 'arc') arcs.push({ yaw: a[1] as number, radius: a[3] as number, half: a[5] as number });
    } }) as SpellHost['fx'];
    const { host } = fakeHost({ fx });
    host.controller.yaw = 0.7;
    const sc = new SpellCast(host);
    sc.cast('archer', 3, new Vector3(0, 0, 10));
    for (let i = 0; i < 6; i++) sc.update(0.1);
    expect(arcs.length).toBeGreaterThanOrEqual(3);
    for (const a of arcs) { expect(a.yaw).toBeCloseTo(0.7, 5); expect(a.half).toBeCloseTo(0.55, 5); }
    expect(Math.max(...arcs.map((a) => a.radius))).toBeGreaterThanOrEqual(8);
  });
});


describe('Orlan\'s tree heals (round 2 of the co-op playtest, 2026-11-21)', () => {
  it('for its 20 s life it heals whoever stands within 6 m of it: 2% of their health a second', () => {
    const heals: Array<{ x: number; z: number; r: number; share: number }> = [];
    const { host } = fakeHost({ heal: (at: Vector3, r: number, share: number) => { heals.push({ x: at.x, z: at.z, r, share }); } } as never);
    const sc = new SpellCast(host);
    sc.cast('wizard', 3, new Vector3(0, 0, 8));
    for (let i = 0; i < 250; i++) sc.update(0.1);
    expect(heals.length).toBeGreaterThan(10);
    expect(heals.every((h) => h.r === 6 && Math.hypot(h.x, h.z - 8) < 0.01)).toBe(true);
    // Over the tree's life: 2% a second, 20 seconds (40% in all), no more.
    const total = heals.reduce((n, h) => n + h.share, 0);
    expect(total).toBeGreaterThan(0.36);
    expect(total).toBeLessThanOrEqual(0.4 + 1e-9);
  });
});

describe('tornadoes and the black hole whirl what is near (round 2 of the co-op playtest, 2026-11-21)', () => {
  const cast = (enemies: unknown[], extra: Partial<SpellHost> = {}) => {
    const { host } = fakeHost({ enemies: enemies as never, ...extra });
    const sc = new SpellCast(host);
    sc.cast('wizard', 1, new Vector3(0, 0, 10));
    return sc;
  };
  it('a mob a few metres past the black hole\'s reach is dragged round and in, not left standing', () => {
    const e = mob(0, 10 + 9 + 3);
    const sc = cast([e]);
    const d0 = Math.hypot(e.pos.x, e.pos.z - 10);
    for (let i = 0; i < 10; i++) sc.update(0.1);
    const d1 = Math.hypot(e.pos.x, e.pos.z - 10);
    expect(d1).toBeLessThan(d0 - 0.5);
    expect(Math.abs(e.pos.x)).toBeGreaterThan(0.3);
  });
  it('one well past the pull stands where it was; a boss is never pulled', () => {
    const far = mob(0, 10 + 9 + 6);
    const boss = { ...mob(0, 10 + 9 + 2), def: { height: 3, boss: true } };
    const sc = cast([far, boss]);
    for (let i = 0; i < 10; i++) sc.update(0.1);
    expect(far.pos.z).toBeCloseTo(25);
    expect(boss.pos.z).toBeCloseTo(21);
  });
  it('a passive flyer (koi, jelly) is whirled up too', () => {
    const koi = { ...mob(2, 12), def: { height: 1, flying: true, passive: true } };
    const sc = cast([koi]);
    for (let i = 0; i < 10; i++) sc.update(0.1);
    expect(koi.held).toBe(true);
  });
  it('replaying a friend\'s hole on the host moves the host\'s mobs but never eats or hurts them (their game does)', () => {
    const e = mob(0.5, 10.5);
    const sc = cast([e], { moveOnly: true } as Partial<SpellHost>);
    for (let i = 0; i < 40; i++) sc.update(0.1);
    expect(e.held).toBe(true);
    expect((e as unknown as { swallow?: number }).swallow ?? 1).not.toBeLessThan(1);
    expect(e.object.visible).toBe(true);
  });
});

describe('open whirls are shared with the fish (2026-11-21)', () => {
  it('a black hole is listed while open and gone once it bursts', async () => {
    const { WHIRLS } = await import('../world/Whirls');
    WHIRLS.length = 0;
    const { host } = fakeHost();
    const sc = new SpellCast(host);
    sc.cast('wizard', 1, new Vector3(0, 0, 10));
    sc.update(0.1);
    expect(WHIRLS.length).toBe(1);
    expect(WHIRLS[0].r).toBe(9);
    for (let i = 0; i < 120; i++) sc.update(0.1);
    expect(WHIRLS.length).toBe(0);
  });
});

describe('review of v14.3 (2026-11-21): the host\'s replay of a friend\'s whirl', () => {
  const run = (enemies: unknown[], extra: Partial<SpellHost> = {}, steps = 10) => {
    const { host } = fakeHost({ enemies: enemies as never, ...extra });
    const sc = new SpellCast(host);
    sc.cast('wizard', 1, new Vector3(0, 0, 10));
    for (let i = 0; i < steps; i++) sc.update(0.1);
    return sc;
  };
  it('never takes hold of another player (a PvP rival) nor this screen\'s own frogs: only mobs every screen shares', () => {
    const rival = { ...mob(1, 10), rival: 2, netId: 5 };
    const frog = { ...mob(-1, 10), rival: -1, netId: -1 };
    const shared = { ...mob(0, 11), rival: -1, netId: 7 };
    run([rival, frog, shared], { moveOnly: true } as Partial<SpellHost>);
    expect(rival.held).toBe(false);
    expect(frog.held).toBe(false);
    expect(shared.held).toBe(true);
  });
  it('a prop (the Pit\'s frogs) is whirled but never eaten: it is flung out whole when the hole bursts', () => {
    const frog = { ...mob(0.3, 10.2), def: { height: 0.6, prop: true }, swallow: 1 };
    run([frog], {}, 70);
    expect(frog.object.visible).toBe(true);
    expect(frog.swallow).toBe(1);
  });
  it('released (its player left mid-spell): what it held is let go and its whirls are gone', async () => {
    const { WHIRLS } = await import('../world/Whirls');
    WHIRLS.length = 0;
    const e = mob(0.5, 10.5);
    const sc = run([e], {}, 5);
    expect(e.held).toBe(true);
    expect(WHIRLS.length).toBe(1);
    sc.release();
    expect(e.held).toBe(false);
    // (It falls from where it hung, not left hanging in the air: play check of the release.)
    expect(e.thrown).not.toBeNull();
    expect(WHIRLS.length).toBe(0);
  });
});
