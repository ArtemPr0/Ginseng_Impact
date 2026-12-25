import { describe, expect, it } from 'vitest';
import { Group, Matrix4, Quaternion, Vector3, type InstancedMesh, type Object3D } from 'three';
import { SpellCast, type SpellHost } from './SpellCast';
import { fakeHost } from './spellHost.fixture';
import { SPELLS, PAGE1, PAGE2, PAGE3 } from './Spells';
import { BAR } from './SpellBar';
import { AZURE, CONVERGENCE, DOMAIN, EXPLOSION, GATHER, HOLLOW, RIFT, SPEAR, WORLDBREAK, ZENITH, worldbreakScreen } from './SmallMagic';
import { shatterCue } from '../render/ShatterPass';

function mob(x: number, z: number, y = 0) {
  return {
    id: Math.random(), alive: true, pos: new Vector3(x, y, z), def: { height: 1.8, speed: 3, bodyRadius: 0.4 } as Record<string, unknown>,
    held: false, thrown: null as unknown, rival: -1, netId: 1,
    object: new Group(), leaps: 0, shove() {}, afflict() {}, leap() { this.leaps++; }, dodge() {},
  };
}
type M = ReturnType<typeof mob>;

interface Asked {
  grades: Array<[string, number]>; smash: Array<{ x: number; y: number; z: number; r: number; t: number }>; tear: number; blink: Array<[number, number, number]>; peeks: number;
  dig: Array<{ x: number; z: number; r: number; depth: number; t: number }>; shake: Array<{ n: number; t: number }>;
}

/**
 * Casts round-10 (or round-11) spell `id` of `hero` from the origin facing +z at `aim`; steps `seconds` in ticks of
 * 0.05 s, recording each hit's time (the time the tick began; `each` runs after the tick).
 */
function cast(hero: string, id: string, aim: Vector3, mobs: M[], seconds: number, o: { each?: (t: number, host: SpellHost, scene: Object3D, sc: SpellCast) => void; host?: Partial<SpellHost> } = {}) {
  const hits: Array<{ t: number; e: M; mult: number }> = [];
  const asked: Asked = { grades: [], smash: [], tear: 0, blink: [], peeks: 0, dig: [], shake: [] };
  const cue = shatterCue();
  let t = 0;
  const { host, scene, log } = fakeHost({
    enemies: mobs as never,
    reachable: (e, r, at) => Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= r + 0.4 && Math.abs(e.pos.y - at.y) < 4,
    hit: (e, mult) => { hits.push({ t, e: e as unknown as M, mult }); },
    smash: (x, y, z, r) => { asked.smash.push({ x, y, z, r, t }); },
    dig: (x, z, r, depth) => { asked.dig.push({ x, z, r, depth, t }); },
    shake: (n) => { asked.shake.push({ n, t }); },
    tear: () => { asked.tear++; return 1; },
    grade: (look, s) => { asked.grades.push([look, s]); },
    blink: (x, y, z) => { asked.blink.push([x, y, z]); },
    peek: () => { asked.peeks++; },
    shatter: () => cue,
    ...o.host,
  });
  host.controller.yaw = Math.PI / 2;
  const sc = new SpellCast(host);
  const slot = SPELLS[hero].findIndex((s) => s.id === id);
  expect(slot).toBeGreaterThanOrEqual(12);
  sc.cast(hero, slot, aim);
  for (; t < seconds; t += 0.05) { sc.update(0.05); o.each?.(t, host, scene, sc); }
  return { hits, asked, sc, scene, host, cue, log };
}
const hitsOf = (r: { hits: Array<{ e: M }> }, e: M) => r.hits.filter((h) => h.e === e).length;
const named = (scene: Object3D, prefix: string) => { const out: Object3D[] = []; scene.traverse((o) => { if (o.name.startsWith(prefix)) out.push(o); }); return out; };

describe('round 10: the Small Magic reels on the new keys (8, 9, 0 and Alt)', () => {
  it('no spell moved: the old ones keep their slots, the new ones come after', () => {
    expect(SPELLS.knight.findIndex((s) => s.id === 'moonfall')).toBe(14);
    expect(SPELLS.archer.findIndex((s) => s.id === 'ice-surf')).toBe(14);
    expect(SPELLS.wizard.slice(12, 16).map((s) => s.id)).toEqual(['zenith', 'explosion', 'hollow', 'rift']);
  });
  it('they sit on keys 8, 9 and 0 of the first page; the Rift is Orlan\'s Alt+1', () => {
    expect(PAGE1.knight.slice(5, 7)).toEqual(['crimson-domain', 'gather']);
    expect(PAGE1.archer.slice(5)).toEqual(['azure-pull', 'thunder-spear']);
    expect(PAGE1.wizard.slice(5)).toEqual(['zenith', 'explosion', 'hollow']);
    expect(PAGE3.wizard).toEqual(['rift']);
    const at = (hero: string, k: number) => { const a = BAR[hero][k]?.action; return a?.kind === 'spell' ? SPELLS[hero][a.slot].id : null; };
    expect([at('knight', 7), at('knight', 8)]).toEqual(['crimson-domain', 'gather']);
    expect([at('wizard', 7), at('wizard', 8), at('wizard', 9)]).toEqual(['zenith', 'explosion', 'hollow']);
    expect(at('wizard', 20)).toBe('rift');
    for (const hero of ['knight', 'archer', 'wizard']) for (const s of SPELLS[hero]) expect(s.icon).toMatch(/<(path|circle|polygon|line|ellipse|rect)/);
  });
});

describe('round 11: the quake reels and the twin-orb reels, appended after round 10', () => {
  const at = (hero: string, k: number) => { const a = BAR[hero][k]?.action; return a?.kind === 'spell' ? SPELLS[hero][a.slot].id : null; };
  it("Worldbreaker is Sir Aldric's slot 17, Convergence Orlan's 16; no older slot moved", () => {
    expect(SPELLS.knight.findIndex((s) => s.id === 'worldbreak')).toBe(17);
    expect(SPELLS.wizard.findIndex((s) => s.id === 'convergence')).toBe(16);
    expect([SPELLS.knight.length, SPELLS.archer.length, SPELLS.wizard.length]).toEqual([18, 17, 17]);
    expect(SPELLS.knight.findIndex((s) => s.id === 'gather')).toBe(16);
    expect(SPELLS.wizard.findIndex((s) => s.id === 'rift')).toBe(15);
  });
  it("Worldbreaker is on Sir Aldric's key 0, Convergence on Orlan's Shift+8; Hollow keeps Orlan's key 0", () => {
    expect(at('knight', 9)).toBe('worldbreak');
    expect(at('wizard', 17)).toBe('convergence');
    expect(at('wizard', 9)).toBe('hollow');
    expect(PAGE1.knight[7]).toBe('worldbreak');
    expect(PAGE2.wizard[7]).toBe('convergence');
    expect(PAGE2.knight).toHaveLength(7);
    // (Wren got nothing this round: his first page still ends at key 9.)
    expect(at('archer', 9)).toBeNull();
  });
  it('their numbers', () => {
    const w = SPELLS.knight[17], c = SPELLS.wizard[16];
    expect([w.name, w.cooldown, w.color, w.mult, w.radius, w.aimed]).toEqual(['Worldbreaker', 50, 0xfff0c8, 4.2, 6, true]);
    expect([c.name, c.cooldown, c.color, c.mult, c.radius, c.aimed]).toEqual(['Convergence', 55, 0xb45cff, 5, 4, true]);
    expect(WORLDBREAK).toEqual({ build: 1.66, length: 26, width: 12, wave: 60, step: 3, slabsAt: 0.9, slabs: 12, dig: 4.2, depth: 1.5, leash: 1.5, rest: 8 });
    expect(CONVERGENCE).toEqual({ blue: 0.25, merge: 1.25, black: 1.6, fire: 1.9, speed: 34, reach: 60, radius: 4, step: 2.5, dig: 4, depth: 1.6, glow: 6, fade: 1.5 });
  });
  it("Worldbreaker's blade ribbon is drawn as the fist comes down, not while it is raised; the older slams keep theirs", async () => {
    const { spellMove } = await import('./CombatSystem');
    const m = spellMove('knight', 'worldbreak')!;
    expect(m.duration).toBeCloseTo(2.1 / 0.9, 6);
    // (The slam's hands drive down from 1.44 s of the clip and are on the ground by 1.8.)
    expect(Math.abs(m.blade![0] - 1.44 / 2.1)).toBeLessThan(0.01);
    expect(Math.abs(m.blade![1] - 1.8 / 2.1)).toBeLessThan(0.01);
    const old = spellMove('knight', 'stone-wall')!.blade!;
    expect(Math.abs(old[0] - 0.18)).toBeLessThan(0.01);
    expect(Math.abs(old[1] - 0.62)).toBeLessThan(0.01);
  });
});

describe('Sir Aldric: Crimson Domain (DgbdLRHAOSs)', () => {
  it('the world goes red and black; slashes cut every mob inside again and again, none outside', () => {
    const a = mob(2, 3), b = mob(-4, -5), far = mob(0, DOMAIN.radius + 5);
    const r = cast('knight', 'crimson-domain', new Vector3(0, 0, 6), [a, b, far], DOMAIN.open + DOMAIN.last + 1);
    expect(r.asked.grades.some(([g, s]) => g === 'crimson' && s >= DOMAIN.last - 0.1)).toBe(true);
    for (const e of [a, b]) {
      expect(hitsOf(r, e)).toBeGreaterThanOrEqual(4);
      expect(r.hits.filter((h) => h.e === e).every((h) => h.t >= DOMAIN.open - 0.06)).toBe(true);
    }
    expect(hitsOf(r, far)).toBe(0);
  });
  it('what stands inside is cut down, and nothing of it is left in the scene after', () => {
    const r = cast('knight', 'crimson-domain', new Vector3(0, 0, 6), [], DOMAIN.open + DOMAIN.last + 1.5);
    expect(r.asked.smash.length).toBeGreaterThan(5);
    expect(r.asked.smash.every((s) => Math.hypot(s.x, s.z) <= DOMAIN.radius + 0.5)).toBe(true);
    expect(named(r.scene, 'crimson').filter((o) => o.visible)).toHaveLength(0);
  });
});

describe('Sir Aldric: Gather (DgUujBBOdyv)', () => {
  it('a bead rises over the crosshair; mobs under it are drawn up to it, then it falls and bursts on them', () => {
    const a = mob(0.5, 12), far = mob(0, 12 + GATHER.radius + 6);
    let top = 0, heldUp = false;
    const T = GATHER.rise + GATHER.pull + GATHER.fall;
    const r = cast('knight', 'gather', new Vector3(0, 0, 12), [a, far], T + 1.5, { each: (t) => { if (t < T - 0.1) { top = Math.max(top, a.pos.y); heldUp ||= a.held; } } });
    expect(heldUp).toBe(true);
    expect(top).toBeGreaterThan(GATHER.up * 0.5);
    const late = r.hits.filter((h) => h.e === a && h.t >= T - 0.1);
    expect(late.length).toBeGreaterThan(0);
    expect(Math.max(...late.map((h) => h.mult))).toBeGreaterThanOrEqual(SPELLS.knight.find((s) => s.id === 'gather')!.mult);
    expect(a.held).toBe(false);
    expect(hitsOf(r, far)).toBe(0);
    expect(r.asked.tear).toBeGreaterThan(0);
  });
  it('a boss is struck but never lifted', () => {
    const boss = mob(0, 12); boss.def.boss = true;
    let up = false;
    cast('knight', 'gather', new Vector3(0, 0, 12), [boss], GATHER.rise + GATHER.pull, { each: () => { up ||= boss.held || boss.pos.y > 0.5; } });
    expect(up).toBe(false);
  });
});

describe('Wren: Azure Pull (DgxYfTJySSi)', () => {
  it('a blue orb rolls toward the crosshair under a night-blue sky, dragging the mobs it passes in, then spits them out', () => {
    const a = mob(1.5, 9), far = mob(0, 40);
    const zs: number[] = [];
    let wasHeld = false;
    const r = cast('archer', 'azure-pull', new Vector3(0, 0, 14), [a, far], AZURE.life + 0.6, {
      each: (_t, _h, scene) => { const o = scene.getObjectByName('azure-orb'); if (o?.visible) zs.push(o.position.z); wasHeld ||= a.held; },
    });
    expect(r.asked.grades.some(([g]) => g === 'azure')).toBe(true);
    expect(zs[0]).toBeLessThan(4);
    expect(zs.at(-1)!).toBeGreaterThan(10);
    expect(zs.at(-1)!).toBeLessThan(14.5);
    expect(wasHeld).toBe(true);
    expect(a.held).toBe(false);
    expect(a.thrown).not.toBeNull();
    expect(hitsOf(r, a)).toBeGreaterThan(1);
    expect(hitsOf(r, far)).toBe(0);
    expect(r.asked.tear).toBeGreaterThan(0);
  });
});

describe('Wren: Thunder Spear (DgiMwGhKfYd)', () => {
  it('a charge in the hand, then the spear flies and bursts into a web of bolts where aimed', () => {
    const a = mob(1, 16), side = mob(SPEAR.radius - 1, 16), far = mob(0, 16 + SPEAR.radius + 6);
    const r = cast('archer', 'thunder-spear', new Vector3(0, 0, 16), [a, side, far], 2);
    const first = r.hits.find((h) => h.e === a);
    expect(first!.t).toBeGreaterThanOrEqual(SPEAR.charge);
    expect(hitsOf(r, side)).toBeGreaterThan(0);
    expect(hitsOf(r, far)).toBe(0);
  });
  it('after the throw, bolts rain under him while he is in the air, not while he walks', () => {
    const under = mob(0, 0);
    const air = cast('archer', 'thunder-spear', new Vector3(0, 0, 20), [under], SPEAR.rain, { each: (_t, h) => { h.controller.mode = 'air'; } });
    expect(hitsOf(air, under)).toBeGreaterThan(0);
    const walk = cast('archer', 'thunder-spear', new Vector3(0, 0, 20), [mob(0, 0)], SPEAR.rain);
    expect(walk.hits).toHaveLength(0);
  });
});

describe('Orlan: Zenith (DgW6VFjhHy_)', () => {
  it('a sun swells over his staff, is hurled down on the golden circle, and leaves the ground burning', () => {
    const a = mob(1, 14), far = mob(0, 14 + ZENITH.radius + 5);
    let sunMax = 0;
    const r = cast('wizard', 'zenith', new Vector3(0, 0, 14), [a, far], ZENITH.grow + ZENITH.fly + 1, {
      each: (_t, _h, scene) => { const o = scene.getObjectByName('zenith-sun'); if (o) sunMax = Math.max(sunMax, o.scale.x); },
    });
    expect(sunMax).toBeGreaterThan(ZENITH.size * 0.8);
    const first = r.hits.find((h) => h.e === a)!;
    expect(first.t).toBeGreaterThanOrEqual(ZENITH.grow + ZENITH.fly - 0.1);
    expect(hitsOf(r, far)).toBe(0);
    expect(r.sc.fires.live).toBeGreaterThan(0);
    expect(r.scene.getObjectByName('zenith-sun')).toBeUndefined();
  });
});

describe('Orlan: Explosion (DgaeJYgTh5V)', () => {
  it('circles stack over the target; only then the blast, which breaks what stands there', () => {
    const a = mob(0, 12), far = mob(0, 12 + EXPLOSION.radius + 4);
    const r = cast('wizard', 'explosion', new Vector3(0, 0, 12), [a, far], EXPLOSION.lead + 1);
    expect(r.hits.find((h) => h.e === a)!.t).toBeGreaterThanOrEqual(EXPLOSION.lead - 0.06);
    expect(hitsOf(r, far)).toBe(0);
    expect(r.asked.smash.some((s) => Math.hypot(s.x, s.z - 12) < 1)).toBe(true);
  });
});

describe('Orlan: Hollow (DgaeJYgTh5V)', () => {
  it('a charged orb bores straight on through what is in its line, at the height it was fired', () => {
    const a = mob(0.3, 8), b = mob(-0.4, 20), off = mob(4, 14);
    const r = cast('wizard', 'hollow', new Vector3(0, 0, 12), [a, b, off], HOLLOW.charge + HOLLOW.reach / HOLLOW.speed + 0.5);
    expect(hitsOf(r, a)).toBe(1);
    expect(hitsOf(r, b)).toBe(1);
    expect(hitsOf(r, off)).toBe(0);
    expect(r.hits.every((h) => h.t >= HOLLOW.charge - 0.06)).toBe(true);
    const bored = r.asked.smash.filter((s) => s.z > 5);
    expect(bored.length).toBeGreaterThan(5);
    expect(Math.max(...bored.map((s) => s.z))).toBeGreaterThan(HOLLOW.reach * 0.8);
  });
});

describe('Orlan: Rift (Dgnxo3hu1f4)', () => {
  it('a tear opens before him showing the aimed spot; he walks through and is there', () => {
    const r = cast('wizard', 'rift', new Vector3(0, 0, 30), [], 3, {
      each: (t, h) => { if (t > RIFT.open + 0.2) h.controller.pos.z += 0.25; },
    });
    expect(r.asked.peeks).toBeGreaterThan(3);
    expect(r.asked.blink).toHaveLength(1);
    const [x, , z] = r.asked.blink[0];
    expect(Math.hypot(x, z - 30)).toBeLessThan(2);
    expect(r.hits).toHaveLength(0);
  });
  it('left alone it closes; stepping round its side does nothing', () => {
    const r = cast('wizard', 'rift', new Vector3(0, 0, 30), [], RIFT.life + 1, {
      each: (t, h) => { if (t > RIFT.open + 0.2) { h.controller.pos.x = 4; h.controller.pos.z += 0.25; } },
    });
    expect(r.asked.blink).toHaveLength(0);
    expect(named(r.scene, 'rift').filter((o) => o.visible)).toHaveLength(0);
  });
  it("a friend's rift (replayed) never moves this screen's hero", () => {
    const r = cast('wizard', 'rift', new Vector3(0, 0, 30), [], 3, {
      host: { moveOnly: true },
      each: (t, h) => { if (t > RIFT.open + 0.2) h.controller.pos.z += 0.25; },
    });
    expect(r.asked.blink).toHaveLength(0);
  });
});

describe('Sir Aldric: Worldbreaker (DhEHHzEOGeE, DhGN75ANhdA, DhI91CLu9oh)', () => {
  const W = WORLDBREAK;
  /** He faces +z: the lane runs from the origin to z = 26, x within 6. */
  const AIM = new Vector3(0, 0, 20);
  /** The front has run its lane. */
  const RUN = W.build + W.length / W.wave;
  /** The slabs standing in the scene now: each one's tilt off level, radians. */
  const slabsUp = (scene: Object3D): number[] => {
    const mesh = scene.getObjectByName('worldbreak-slabs') as InstancedMesh | undefined;
    if (!mesh) return [];
    const out: number[] = [], m = new Matrix4(), p = new Vector3(), q = new Quaternion(), s = new Vector3();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      if (m.elements[0] === 0 && m.elements[5] === 0 && m.elements[10] === 0) continue;
      m.decompose(p, q, s);
      out.push(Math.acos(Math.min(1, Math.abs(new Vector3(0, 1, 0).applyQuaternion(q).y))));
    }
    return out;
  };

  it('nothing is struck while the air cracks; then the front runs the lane and strikes each mob in it once, the near before the far', () => {
    const near = mob(1, 5), mid = mob(-3, 14), far = mob(2, 25);
    const r = cast('knight', 'worldbreak', AIM, [far, mid, near], RUN + 0.5);
    for (const e of [near, mid, far]) expect(hitsOf(r, e)).toBe(1);
    expect(r.hits.every((h) => h.t >= W.build - 0.06)).toBe(true);
    expect(r.hits.map((h) => h.e)).toEqual([near, mid, far]);
    expect(r.hits[0].t).toBeLessThan(r.hits[2].t);
    expect(r.hits.every((h) => h.mult === SPELLS.knight[17].mult)).toBe(true);
    // They are thrown on down the lane.
    for (const e of [near, mid, far]) expect((e.thrown as { vz: number } | null)?.vz).toBeGreaterThan(3);
  });
  it('none beside the lane, behind him or past its end', () => {
    const edge = mob(5.5, 10), beside = mob(7.5, 10), behind = mob(0, -1.5), atHisBack = mob(3, -0.8), past = mob(0, W.length + 3);
    const r = cast('knight', 'worldbreak', AIM, [edge, beside, behind, atHisBack, past], RUN + 0.5);
    expect(hitsOf(r, edge)).toBe(1);
    for (const e of [beside, behind, atHisBack, past]) expect(hitsOf(r, e)).toBe(0);
  });
  it('the lane runs the way he aimed, his body turned to it', () => {
    const on = mob(7, 7), off = mob(0, 10);
    const r = cast('knight', 'worldbreak', new Vector3(10, 0, 10), [on, off], RUN + 0.5);
    expect(r.host.controller.yaw).toBeCloseTo(Math.PI / 4, 5);
    expect(hitsOf(r, on)).toBe(1);
    expect(hitsOf(r, off)).toBe(0);
  });
  it('what the front cannot reach (behind a wall, on another storey) is never hit', () => {
    const open = mob(-2, 9), walled = mob(2, 9), upstairs = mob(0, 15, 9);
    const r = cast('knight', 'worldbreak', AIM, [open, walled, upstairs], RUN + 0.5, {
      host: { reachable: (e, rr, at) => (e as unknown) !== walled && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= rr + 0.4 && Math.abs(e.pos.y - at.y) < 4 },
    });
    expect(hitsOf(r, open)).toBe(1);
    expect(hitsOf(r, walled)).toBe(0);
    expect(hitsOf(r, upstairs)).toBe(0);
  });
  it('a boss is struck but never flung', () => {
    const boss = mob(0, 12); boss.def.boss = true;
    const grunt = mob(2, 12);
    const r = cast('knight', 'worldbreak', AIM, [boss, grunt], RUN + 0.5);
    expect(hitsOf(r, boss)).toBe(1);
    expect(boss.thrown).toBeNull();
    expect(grunt.thrown).not.toBeNull();
  });
  it('what stands in the lane is broken from his feet to its end: nothing behind him, nothing while he builds', () => {
    const r = cast('knight', 'worldbreak', AIM, [], RUN + 0.5);
    const s = r.asked.smash;
    expect(s.length).toBe(2 * Math.floor((W.length - 0.01) / W.step));
    expect(s.every((b) => b.t >= W.build - 0.06)).toBe(true);
    expect(Math.min(...s.map((b) => b.z))).toBeLessThanOrEqual(W.step + 0.01);
    expect(Math.max(...s.map((b) => b.z))).toBeGreaterThanOrEqual(W.length - W.step - 0.01);
    // Its reach, blow by blow: never behind where he stands, never more than a metre past the lane's end, never wider than the lane.
    for (const b of s) {
      expect(b.z - b.r).toBeGreaterThanOrEqual(-0.01);
      expect(b.z + b.r).toBeLessThanOrEqual(W.length + 1.01);
      expect(Math.abs(b.x) + b.r).toBeLessThanOrEqual(W.width / 2 + 0.01);
    }
    // Low and high: a wall's foot and its top.
    expect(s.some((b) => b.y < 2)).toBe(true);
    expect(s.some((b) => b.y > 4)).toBe(true);
    expect(Math.max(...s.map((b) => b.r))).toBeCloseTo(5.5, 5);
    expect(r.asked.tear).toBeGreaterThanOrEqual(8);
  });
  it('the trench is dug behind the front: only after the build, one dig a tick at most, each where the lane was just broken, never under his own feet', () => {
    const r = cast('knight', 'worldbreak', AIM, [], RUN + 1);
    const d = r.asked.dig;
    expect(d.length).toBe(Math.floor((W.length - 0.01) / W.step));
    expect(d.every((g) => g.t >= W.build - 0.06)).toBe(true);
    for (let i = 1; i < d.length; i++) expect(d[i].t).toBeGreaterThan(d[i - 1].t);
    for (const g of d) {
      // (Smashed first, dug after: a crater is refused beside anything still standing.)
      const broke = r.asked.smash.find((b) => Math.abs(b.z - g.z) < 0.01);
      expect(broke).toBeDefined();
      expect(broke!.t).toBeLessThan(g.t);
      expect(g.depth).toBe(W.depth);
      expect(g.r).toBeLessThanOrEqual(W.dig);
      // (A crater's raised rim runs half its radius past its bowl: even that stops short of where he stands.)
      expect(g.z - g.r * 1.5).toBeGreaterThanOrEqual(0.2);
      expect(g.z + g.r).toBeLessThanOrEqual(W.length + 1.01);
    }
    expect(Math.max(...d.map((g) => g.r))).toBe(W.dig);
  });
  it('twelve slabs of turf tilt up in the lane at 0.9 s, 20 to 50 degrees, and lie about as rubble after', () => {
    const seen: Array<{ t: number; tilts: number[] }> = [];
    const r = cast('knight', 'worldbreak', AIM, [], RUN + 3, { each: (t, _h, scene) => seen.push({ t, tilts: slabsUp(scene) }) });
    expect(seen.filter((s) => s.t < W.slabsAt - 0.06).every((s) => s.tilts.length === 0)).toBe(true);
    const up = seen.find((s) => s.t >= W.build - 0.15)!;
    expect(up.tilts).toHaveLength(W.slabs);
    for (const a of up.tilts) { expect(a).toBeGreaterThan((19 * Math.PI) / 180); expect(a).toBeLessThan((51 * Math.PI) / 180); }
    // Still there, on the ground, seconds after the blast.
    expect(seen.at(-1)!.tilts).toHaveLength(W.slabs);
    const mesh = r.scene.getObjectByName('worldbreak-slabs') as InstancedMesh;
    const m = new Matrix4(), p = new Vector3();
    for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); p.setFromMatrixPosition(m); expect(p.y).toBeLessThan(1.6); expect(p.y).toBeGreaterThan(-0.5); }
  });
  it('the cracks in the air only grow, and are gone with the blow', () => {
    const live: Array<{ t: number; n: number }> = [];
    cast('knight', 'worldbreak', AIM, [], W.build + 0.8, {
      each: (t, _h, scene) => {
        const cuts = scene.getObjectByName('worldbreak-cracks') as unknown as { geometry: { attributes: { aA: { array: Float32Array } } } } | undefined;
        let n = 0;
        if (cuts) for (let i = 0; i < cuts.geometry.attributes.aA.array.length; i += 6) if (cuts.geometry.attributes.aA.array[i] > 0.5) n++;
        live.push({ t, n });
      },
    });
    const build = live.filter((l) => l.t < W.build - 0.11);
    for (let i = 1; i < build.length; i++) expect(build[i].n).toBeGreaterThanOrEqual(build[i - 1].n);
    expect(build.at(-1)!.n).toBeGreaterThan(30);
    expect(live.at(-1)!.n).toBe(0);
  });
  it('the screen: its cracks only grow through the build, the frame breaks at the release, and the cue is let go by 0.6 s after', () => {
    const seen: Array<{ t: number; crack: number; shard: number; flash: number; lines: number; done: boolean; apart: number; near: number }> = [];
    const r = cast('knight', 'worldbreak', AIM, [], W.build + 1, {
      each: (t, h) => { const c = h.shatter!(); seen.push({ t, crack: c.crack, shard: c.shard, flash: c.flash, lines: c.lines, done: c.done, apart: c.a.distanceTo(c.b), near: Math.hypot(c.a.x, c.a.z) }); },
    });
    expect(r.cue.tint).toBe(SPELLS.knight[17].color);
    const build = seen.filter((s) => s.t < W.build - 0.06);
    for (let i = 1; i < build.length; i++) expect(build[i].crack).toBeGreaterThanOrEqual(build[i - 1].crack);
    expect(build[0].crack).toBeLessThan(0.1);
    expect(build.at(-1)!.crack).toBeGreaterThan(0.85);
    expect(build.every((s) => s.flash === 0 && !s.done)).toBe(true);
    // The two fists: two points, apart, on him.
    expect(build.every((s) => s.apart > 0.3 && s.apart < 2.5 && s.near < 1.2)).toBe(true);
    expect(seen.some((s) => s.flash > 0.5 && s.shard > 0.5)).toBe(true);
    expect(seen.filter((s) => s.t >= W.build + 0.6).every((s) => s.done)).toBe(true);
    expect(seen.filter((s) => s.t < W.build + 0.5).every((s) => !s.done)).toBe(true);
  });
  it('worldbreakScreen is that timeline: cracks rising to the release, speed lines just before it, the flash and the shards on it, nothing 0.6 s after', () => {
    let last = 0;
    for (let t = 0; t < W.build - 1e-6; t += 0.01) {
      const s = worldbreakScreen(t);
      expect(s.crack).toBeGreaterThanOrEqual(last);
      last = s.crack;
      expect(s.flash).toBe(0);
      expect(s.black).toBe(0);
      expect(s.done).toBe(false);
      for (const v of [s.crack, s.shard, s.wedge, s.lines]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    }
    expect(worldbreakScreen(0).crack).toBe(0);
    expect(worldbreakScreen(W.build - 0.001).crack).toBeGreaterThan(0.95);
    expect(worldbreakScreen(1.5).lines).toBe(0);
    expect(worldbreakScreen(1.6).lines).toBeGreaterThan(0.9);
    // Before the release the frame has only begun to give; on it, it is in pieces and white.
    expect(worldbreakScreen(W.build - 0.01).shard).toBeLessThan(0.4);
    const at = worldbreakScreen(W.build + 0.01);
    expect(at.shard).toBeGreaterThan(0.9);
    expect(at.flash).toBeGreaterThan(0.85);
    expect(at.wedge).toBeGreaterThan(0.5);
    expect(worldbreakScreen(W.build + 0.3).flash).toBeLessThan(0.2);
    const gone = worldbreakScreen(W.build + 0.6);
    expect(gone).toEqual({ crack: 0, shard: 0, wedge: 0, lines: 0, flash: 0, black: 0, done: true });
    expect(worldbreakScreen(W.build + 0.59).done).toBe(false);
  });
  it('the ground shakes harder as he builds, and hardest at the release', () => {
    const r = cast('knight', 'worldbreak', AIM, [], RUN + 0.3);
    // The camera's own rule (ThirdPersonCamera.shake): each call adds to its trauma, which drains 1.4 a second.
    const level = (until: number) => {
      let trauma = 0;
      for (let t = 0; t < until; t += 0.05) {
        trauma = Math.max(0, trauma - 1.4 * 0.05);
        for (const s of r.asked.shake) if (s.t === t) trauma = Math.min(1, trauma + s.n);
      }
      return trauma;
    };
    expect(level(0.3)).toBeGreaterThan(0.08);
    expect(level(0.3)).toBeLessThan(0.2);
    expect(level(1.6)).toBeGreaterThan(level(0.3) + 0.1);
    expect(level(1.6)).toBeLessThan(0.35);
    expect(Math.max(...r.asked.shake.map((s) => s.n))).toBe(1.4);
    expect(r.asked.shake.find((s) => s.n === 1.4)!.t).toBeGreaterThanOrEqual(W.build - 0.06);
    expect(r.log).toContain('shatter');
  });
  it('when its rubble has lain its time, nothing of it is left in the scene', () => {
    const r = cast('knight', 'worldbreak', AIM, [mob(0, 9)], W.build + W.rest + 2.5);
    expect(named(r.scene, 'worldbreak')).toHaveLength(0);
    expect(r.sc.magic.running).toBe(0);
    expect(r.cue.done).toBe(true);
  });
  it('but it lies there until then', () => {
    const r = cast('knight', 'worldbreak', AIM, [], W.build + W.rest - 0.5);
    expect(named(r.scene, 'worldbreak-slabs')).toHaveLength(1);
    expect(named(r.scene, 'worldbreak-rocks')).toHaveLength(1);
    // (What was only for the build is gone: the knots at his fists, the cracks in the air.)
    expect(named(r.scene, 'worldbreak-knot')).toHaveLength(0);
  });
  it('his turn ending while he builds calls it off: everything is taken away and there is no blast', () => {
    const a = mob(0, 8);
    const r = cast('knight', 'worldbreak', AIM, [a], RUN + 1, { each: (t, _h, _s, sc) => { if (t >= 1.2 && t < 1.25) sc.magic.endSelf(); } });
    expect(r.hits).toHaveLength(0);
    expect(r.asked.smash).toHaveLength(0);
    expect(r.asked.dig).toHaveLength(0);
    expect(named(r.scene, 'worldbreak')).toHaveLength(0);
    expect(r.sc.magic.running).toBe(0);
    expect(r.cue.done).toBe(true);
    expect(r.log).not.toContain('shatter');
  });
  it('rolling out of it calls it off too (a dodge ends the cast without ending his turn): past the leash, no blast', () => {
    const a = mob(0, 8);
    const r = cast('knight', 'worldbreak', AIM, [a], RUN + 1, { each: (t, h) => { if (t >= 1 && t < 1.05) h.controller.pos.x += W.leash + 0.6; } });
    expect(r.hits).toHaveLength(0);
    expect(r.asked.smash).toHaveLength(0);
    expect(named(r.scene, 'worldbreak')).toHaveLength(0);
    expect(r.sc.magic.running).toBe(0);
    expect(r.cue.done).toBe(true);
  });
  it('a roll that a wall stops short of the leash still calls it off: the roll itself is enough', () => {
    const a = mob(0, 8);
    const r = cast('knight', 'worldbreak', AIM, [a], RUN + 1, { each: (t, h) => { if (t >= 1 && t < 1.05) h.controller.dashLeft = 0.2; } });
    expect(r.hits).toHaveLength(0);
    expect(named(r.scene, 'worldbreak')).toHaveLength(0);
    expect(r.cue.done).toBe(true);
  });
  it('a shuffle inside the leash does not: the blast still comes, down the lane from where he cast', () => {
    const a = mob(0, 8);
    const r = cast('knight', 'worldbreak', AIM, [a], RUN + 0.5, { each: (t, h) => { if (t >= 1 && t < 1.05) h.controller.pos.x += W.leash - 0.5; } });
    expect(hitsOf(r, a)).toBe(1);
    expect(Math.max(...r.asked.smash.map((b) => Math.abs(b.x)))).toBeLessThan(0.01);
  });
  it('once the blast is away it is no longer his to call back: a switch after the release leaves it running', () => {
    const far = mob(0, 24);
    const r = cast('knight', 'worldbreak', AIM, [far], RUN + 0.5, { each: (t, _h, _s, sc) => { if (t >= W.build + 0.1 && t < W.build + 0.15) sc.magic.endSelf(); } });
    expect(hitsOf(r, far)).toBe(1);
  });
  it("a friend's cast replayed here still raises the slabs and breaks the air, but strikes nothing, breaks nothing and leaves this screen whole", () => {
    const a = mob(0, 8);
    let slabs = 0;
    const r = cast('knight', 'worldbreak', AIM, [a], RUN + 0.5, {
      // (CombatSystem.replayCaster: moveOnly, nothing reachable, no hit, no grade, no screen.)
      host: { moveOnly: true, reachable: () => false, shatter: undefined, grade: undefined, pulse: undefined, lights: undefined, smoke: undefined, tear: undefined },
      each: (_t, _h, scene) => { slabs = Math.max(slabs, slabsUp(scene).length); },
    });
    expect(slabs).toBe(W.slabs);
    expect(r.hits).toHaveLength(0);
    expect(a.thrown).toBeNull();
    // (The cue this screen would have handed out was never asked for.)
    expect(r.cue.crack).toBe(0);
    expect(r.cue.done).toBe(false);
  });
});

describe('their aim previews', () => {
  it('the domain rings him; Hollow and Azure Pull show their lanes; the Rift reaches far and marks one spot', async () => {
    const { aimShape, spellRange } = await import('./Aim');
    expect(aimShape('crimson-domain', DOMAIN.radius)).toEqual({ kind: 'ring', radius: DOMAIN.radius, self: true });
    expect(aimShape('hollow', HOLLOW.bore)).toMatchObject({ kind: 'lane', length: HOLLOW.reach });
    expect(aimShape('azure-pull', AZURE.radius)).toMatchObject({ kind: 'lane', length: AZURE.speed * AZURE.life });
    expect(aimShape('rift')).toMatchObject({ kind: 'marker' });
    expect(spellRange('rift')).toBe(RIFT.reach);
    expect(spellRange('azure-pull')).toBe(AZURE.speed * AZURE.life);
  });
  it('round 11: Worldbreaker and Convergence show the whole lane they will run, sized by their tables', async () => {
    const { aimShape, spellRange } = await import('./Aim');
    expect(aimShape('worldbreak', SPELLS.knight[17].radius)).toEqual({ kind: 'lane', length: WORLDBREAK.length, width: WORLDBREAK.width, full: true });
    expect(aimShape('convergence', SPELLS.wizard[16].radius)).toEqual({ kind: 'lane', length: CONVERGENCE.reach, width: 2 * CONVERGENCE.radius, full: true });
    expect(spellRange('worldbreak')).toBe(WORLDBREAK.length);
    expect(spellRange('convergence')).toBe(CONVERGENCE.reach);
  });
});

describe('nothing through walls (code review, round 10)', () => {
  const walled = (e: { pos: Vector3 }) => e.pos.x > 2.5;
  it('the domain never cuts a mob behind a wall', () => {
    const open = mob(-2, 3), behind = mob(4, 3);
    const r = cast('knight', 'crimson-domain', new Vector3(0, 0, 6), [open, behind], DOMAIN.open + DOMAIN.last + 1, {
      host: { reachable: (e, rr, at) => !walled(e as never) && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= rr + 0.4 },
    });
    expect(hitsOf(r, open)).toBeGreaterThan(0);
    expect(hitsOf(r, behind)).toBe(0);
  });
  it('the azure orb never drags a mob through a wall', () => {
    const behind = mob(4, 9);
    let held = false;
    cast('archer', 'azure-pull', new Vector3(0, 0, 14), [behind], AZURE.life + 0.6, {
      host: { reachable: (e) => !walled(e as never) }, each: () => { held ||= behind.held; },
    });
    expect(held).toBe(false);
  });
});
