import { describe, expect, it } from 'vitest';
import { Group, Vector3, type Object3D } from 'three';
import { SpellCast, type SpellHost } from './SpellCast';
import { fakeHost } from './spellHost.fixture';
import { SPELLS, PAGE1, PAGE2, PAGE3 } from './Spells';
import { BAR } from './SpellBar';
import { AZURE, CONVERGENCE, DOMAIN, EXPLOSION, GATHER, HOLLOW, RIFT, SPEAR, WORLDBREAK, ZENITH } from './SmallMagic';

function mob(x: number, z: number, y = 0) {
  return {
    id: Math.random(), alive: true, pos: new Vector3(x, y, z), def: { height: 1.8, speed: 3, bodyRadius: 0.4 } as Record<string, unknown>,
    held: false, thrown: null as unknown, rival: -1, netId: 1,
    object: new Group(), leaps: 0, shove() {}, afflict() {}, leap() { this.leaps++; }, dodge() {},
  };
}
type M = ReturnType<typeof mob>;

interface Asked { grades: Array<[string, number]>; smash: Array<{ x: number; y: number; z: number; r: number }>; tear: number; blink: Array<[number, number, number]>; peeks: number }

/** Casts round-10 spell `id` of `hero` from the origin facing +z at `aim`; steps `seconds`, recording each hit's time. */
function cast(hero: string, id: string, aim: Vector3, mobs: M[], seconds: number, o: { each?: (t: number, host: SpellHost, scene: Object3D) => void; host?: Partial<SpellHost> } = {}) {
  const hits: Array<{ t: number; e: M; mult: number }> = [];
  const asked: Asked = { grades: [], smash: [], tear: 0, blink: [], peeks: 0 };
  let t = 0;
  const { host, scene } = fakeHost({
    enemies: mobs as never,
    reachable: (e, r, at) => Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= r + 0.4 && Math.abs(e.pos.y - at.y) < 4,
    hit: (e, mult) => { hits.push({ t, e: e as unknown as M, mult }); },
    smash: (x, y, z, r) => { asked.smash.push({ x, y, z, r }); },
    tear: () => { asked.tear++; return 1; },
    grade: (look, s) => { asked.grades.push([look, s]); },
    blink: (x, y, z) => { asked.blink.push([x, y, z]); },
    peek: () => { asked.peeks++; },
    ...o.host,
  });
  host.controller.yaw = Math.PI / 2;
  const sc = new SpellCast(host);
  const slot = SPELLS[hero].findIndex((s) => s.id === id);
  expect(slot).toBeGreaterThanOrEqual(12);
  sc.cast(hero, slot, aim);
  for (; t < seconds; t += 0.05) { sc.update(0.05); o.each?.(t, host, scene); }
  return { hits, asked, sc, scene, host };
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
