import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { BORE, CarrySystem, type CarryHost } from './CarrySystem';
import { thrownGround, type Flight } from './Carry';
import type { Enemy } from './Enemy';

function mob(x: number, z: number, over: Record<string, unknown> = {}): Enemy {
  return { alive: true, held: false, pos: new Vector3(x, 0, z), object: { rotation: { z: 0 } }, def: { height: 1.8, bodyRadius: 0.4, scale: 1, ...over } } as unknown as Enemy;
}

function host(o: { aim: Vector3 | null; enemies?: Enemy[]; pieces?: { x: number; y: number; z: number; dead?: boolean }[]; building?: boolean }): CarryHost {
  return {
    enemies: () => o.enemies ?? [],
    hero: () => ({ pos: new Vector3(0, 0, 0), yaw: 0, grounded: true }),
    heroId: () => 'wizard',
    aimAt: () => o.aim,
    lookDir: () => new Vector3(1, 0, 0),
    debris: () => [{ pieces: o.pieces ?? [] }] as never,
    breakAt: () => 0,
    building: (x, z) => (o.building ? { x, y: 0, z, r: 3 } : null),
    hit: () => {},
    groundAt: () => 0,
    fx: { shock: () => {}, dust: () => {}, sparks: () => {} },
    shake: () => {},
    sound: { grab: () => {}, throw: () => {}, land: () => {} },
  };
}

describe('CarrySystem.liftTarget (what Orlan\'s Telekinesis would take: it glows under the crosshair)', () => {
  it('a mob near the crosshair comes first', () => {
    const e = mob(10, 1);
    const t = new CarrySystem(host({ aim: new Vector3(10, 0, 0), enemies: [e], pieces: [{ x: 10, y: 0, z: 0 }], building: true })).liftTarget();
    expect(t?.kind).toBe('mob');
    expect(t?.e).toBe(e);
  });
  it('bosses and giants are too heavy; then loose rubble; then a small building', () => {
    const boss = mob(10, 0, { boss: true });
    expect(new CarrySystem(host({ aim: new Vector3(10, 0, 0), enemies: [boss], pieces: [{ x: 10.5, y: 0, z: 0 }] })).liftTarget()?.kind).toBe('rubble');
    expect(new CarrySystem(host({ aim: new Vector3(10, 0, 0), enemies: [boss], building: true })).liftTarget()?.kind).toBe('building');
  });
  it('nothing past 22 m, and nothing when the crosshair has no ground', () => {
    expect(new CarrySystem(host({ aim: new Vector3(30, 0, 0), enemies: [mob(30, 0)] })).liftTarget()).toBeNull();
    expect(new CarrySystem(host({ aim: null })).liftTarget()).toBeNull();
  });
});

describe('CarrySystem.holding (where the Telekinesis beam runs to)', () => {
  it('nothing held: null; a mob lifted: the hold ahead of him, sized to the mob', () => {
    const e = mob(6, 0);
    const c = new CarrySystem(host({ aim: new Vector3(6, 0, 0), enemies: [e] }));
    expect(c.holding()).toBeNull();
    c.update(0.016, { attack: false, heavyHeld: true, grab: false } as never);
    const h = c.holding();
    expect(h).not.toBeNull();
    expect(h!.r).toBeGreaterThan(0.5);
    expect(h!.to.y).toBeGreaterThan(1);
  });
});

describe('Telekinesis cooldown', () => {
  it('no lift while it cools; the throw spends it', () => {
    const e = mob(6, 0);
    let ready = false, spent = 0;
    const h = { ...host({ aim: new Vector3(6, 0, 0), enemies: [e] }), mindReady: () => ready, mindSpent: () => { spent++; } };
    const c = new CarrySystem(h);
    c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    expect(c.mind).toBeNull();
    c.update(0.016, { attack: false, heavyHeld: false, grab: false });
    ready = true;
    c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    expect(c.mind).not.toBeNull();
    expect(spent).toBe(0);
    c.update(0.016, { attack: false, heavyHeld: false, grab: false });
    expect(c.mind).toBeNull();
    expect(spent).toBe(1);
  });
});

describe('CarrySystem.glowTarget (the glow under the crosshair)', () => {
  it('looks again at most ten times a second', () => {
    let scans = 0;
    const base = host({ aim: new Vector3(6, 0, 0), enemies: [mob(6, 0)] });
    const c = new CarrySystem({ ...base, enemies: () => { scans++; return base.enemies(); } });
    const a = c.glowTarget(0.016);
    expect(a?.kind).toBe('mob');
    for (let i = 0; i < 4; i++) expect(c.glowTarget(0.016)).toBe(a);
    expect(scans).toBe(1);
    c.glowTarget(0.05);
    expect(scans).toBe(2);
  });
});

// ------------------------------------------------------------------------------- v13 (playtest 2026-11-17)
import { THROW_G, flightStep, aimedVelocity } from './Carry';

function whole() {
  const log = { moves: 0, landed: null as null | { x: number; y: number; z: number }, broke: [] as number[] };
  const b = {
    x: 6, y: 0, z: 0, r: 2.5, height: 5,
    move: () => { log.moves++; },
    land: (x: number, y: number, z: number) => { log.landed = { x, y, z }; },
  };
  return { b, log };
}

describe('Telekinesis lifts a building whole (playtest 2026-11-17: "he automatically breaks it into pieces")', () => {
  it('nothing breaks on the lift: the building rises in one piece', () => {
    const { b, log } = whole();
    let breaks = 0;
    const h = { ...host({ aim: new Vector3(6, 0, 0), building: true }), breakAt: () => { breaks++; return 1; }, takeBuilding: () => b };
    const c = new CarrySystem(h);
    c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    for (let i = 0; i < 30; i++) c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    expect(breaks).toBe(0);
    expect(log.moves).toBeGreaterThan(10);
    expect(c.holding()).not.toBeNull();
  });
  it('left click throws it at the crosshair; it lands there and breaks only where it hits', () => {
    const { b, log } = whole();
    const breaks: number[] = [];
    let aim = new Vector3(6, 0, 0);
    const h = { ...host({ aim: null, building: true }), aimAt: () => aim, breakAt: (_x: number, _y: number, _z: number, r: number) => { breaks.push(r); return 1; }, takeBuilding: () => b };
    const c = new CarrySystem(h);
    c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    for (let i = 0; i < 40; i++) c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    aim = new Vector3(18, 0, 4);
    c.update(0.016, { attack: true, heavyHeld: true, grab: false });
    for (let i = 0; i < 300 && !log.landed; i++) c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    expect(log.landed).not.toBeNull();
    expect(Math.hypot(log.landed!.x - 18, log.landed!.z - 4)).toBeLessThan(2);
    expect(breaks.length).toBeGreaterThanOrEqual(1);
    // (Headless check: 2.8 m took half a 6 m house; the corner that struck is what breaks.)
    expect(Math.max(...breaks)).toBeLessThanOrEqual(2.2);
  });
  // Playtest 2026-11-18: "the house that was thrown stays on top of the other house, both broken ... floating".
  it('thrown onto another building (its ground well over the land round it), it smashes whole, and so does the roof under it', () => {
    const { b, log } = whole();
    const breaks: Array<{ y: number; r: number; kind: string }> = [];
    let aim = new Vector3(6, 0, 0);
    const roof = (x: number, z: number) => (Math.hypot(x - 18, z - 4) < 3 ? 4 : 0);
    const h = {
      ...host({ aim: null, building: true }), aimAt: () => aim, groundAt: (x: number, z: number) => roof(x, z),
      breakAt: (_x: number, y: number, _z: number, r: number, kind: string) => { breaks.push({ y, r, kind }); return 1; }, takeBuilding: () => b,
    };
    const c = new CarrySystem(h as never);
    c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    for (let i = 0; i < 40; i++) c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    aim = new Vector3(18, 4, 4);
    c.update(0.016, { attack: true, heavyHeld: true, grab: false });
    for (let i = 0; i < 300 && !log.landed; i++) c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    expect(log.landed).not.toBeNull();
    // The thrown house: a blow over all of it (its radius and more), strong enough to shatter it.
    expect(breaks.some((k) => k.r >= b.r + 0.5 && k.y > 4 && k.kind === 'skill')).toBe(true);
    // The roof under it: struck at the roof, not only where the corner touched.
    expect(breaks.some((k) => k.y <= 4 && k.r >= 2.5)).toBe(true);
  });
  it('letting go of right click without throwing sets it down where it hangs', () => {
    const { b, log } = whole();
    const h = { ...host({ aim: new Vector3(6, 0, 0), building: true }), takeBuilding: () => b };
    const c = new CarrySystem(h);
    for (let i = 0; i < 20; i++) c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    c.update(0.016, { attack: false, heavyHeld: false, grab: false });
    for (let i = 0; i < 200 && !log.landed; i++) c.update(0.016, { attack: false, heavyHeld: false, grab: false });
    expect(log.landed).not.toBeNull();
    expect(Math.hypot(log.landed!.x, log.landed!.z)).toBeLessThan(10);
  });
});

describe('Telekinesis: left click throws a mob at the crosshair', () => {
  it('it flies to where the crosshair is', () => {
    const e = mob(6, 0);
    (e as unknown as { thrown: unknown }).thrown = null;
    let aim = new Vector3(6, 0, 0);
    const h = { ...host({ aim: null, enemies: [e] }), aimAt: () => aim };
    const c = new CarrySystem(h);
    for (let i = 0; i < 30; i++) c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    aim = new Vector3(16, 0, -6);
    c.update(0.016, { attack: true, heavyHeld: true, grab: false });
    const f = (e as unknown as { thrown: { vx: number; vy: number; vz: number; spin: number; angle: number } }).thrown;
    expect(f).toBeTruthy();
    const p = { x: e.pos.x, y: e.pos.y, z: e.pos.z };
    for (let i = 0; i < 400; i++) if (flightStep(f, p, 1 / 120, () => 0)) break;
    expect(Math.hypot(p.x - 16, p.z + 6)).toBeLessThan(1.5);
  });
});

describe('aimedVelocity', () => {
  it('a ballistic throw that lands on the target', () => {
    const v = aimedVelocity({ x: 0, y: 2, z: 0 }, { x: 12, y: 0, z: 5 }, THROW_G, 20);
    const p = { x: 0, y: 2, z: 0 };
    const f = { vx: v.x, vy: v.y, vz: v.z, spin: 0, angle: 0 };
    for (let i = 0; i < 600; i++) if (flightStep(f, p, 1 / 240, () => 0)) break;
    expect(Math.hypot(p.x - 12, p.z - 5)).toBeLessThan(0.3);
  });
});

describe('Sir Aldric swings a mob he holds as a club (playtest 2026-11-17)', () => {
  it('left click swings it: the mob in front is hit, so is the one he holds, and he keeps hold', () => {
    const held = mob(1.5, 0, { speed: 3 });
    const other = mob(2.2, 0.8, { speed: 3 });
    (held as unknown as { id: number }).id = 1; (other as unknown as { id: number }).id = 2;
    const hits: unknown[] = [];
    const h = { ...host({ aim: new Vector3(10, 0, 0), enemies: [held, other] }), heroId: () => 'knight', hit: (e: Enemy) => { hits.push(e); } };
    const c = new CarrySystem(h);
    c.update(0.016, { attack: false, heavyHeld: false, grab: true });
    expect(c.hand?.e).toBe(held);
    for (let i = 0; i < 20; i++) c.update(0.016, { attack: false, heavyHeld: false, grab: false });
    c.update(0.016, { attack: true, heavyHeld: false, grab: false });
    for (let i = 0; i < 40; i++) c.update(0.016, { attack: false, heavyHeld: false, grab: false });
    expect(hits).toContain(other);
    expect(hits).toContain(held);
    expect(c.hand?.e).toBe(held);
  });
  it('G again throws it at the crosshair', () => {
    const held = mob(1.5, 0, { speed: 3 });
    const h = { ...host({ aim: new Vector3(4, 0, 9), enemies: [held] }), heroId: () => 'knight' };
    const c = new CarrySystem(h);
    c.update(0.016, { attack: false, heavyHeld: false, grab: true });
    for (let i = 0; i < 20; i++) c.update(0.016, { attack: false, heavyHeld: false, grab: false });
    c.update(0.016, { attack: false, heavyHeld: false, grab: true });
    expect(c.hand).toBeNull();
    const f = (held as unknown as { thrown: { vx: number; vz: number } }).thrown;
    expect(f.vz).toBeGreaterThan(Math.abs(f.vx) * 0.5);
  });
});

describe('throwPreview (the arc to where a held thing will land)', () => {
  it('nothing held: null; a mob lifted: from the hold to the crosshair, its arc as high as the real flight', () => {
    const e = mob(6, 0);
    let aim = new Vector3(6, 0, 0);
    const c = new CarrySystem({ ...host({ aim: null, enemies: [e] }), aimAt: () => aim });
    expect(c.throwPreview()).toBeNull();
    for (let i = 0; i < 30; i++) c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    aim = new Vector3(18, 0, 0);
    const p = c.throwPreview()!;
    expect(p.to.distanceTo(aim)).toBeLessThan(1e-6);
    // The real flight's peak over the line between its ends, by stepping it.
    const v = aimedVelocity(p.from, aim, THROW_G, 24 / Math.sqrt(1));
    const f = { vx: v.x, vy: v.y, vz: v.z, spin: 0, angle: 0 };
    const q = { x: p.from.x, y: p.from.y, z: p.from.z };
    let sag = 0;
    for (let i = 0; i < 2000; i++) {
      const k = (q.x - p.from.x) / (aim.x - p.from.x);
      sag = Math.max(sag, q.y - (p.from.y + (aim.y - p.from.y) * k));
      if (flightStep(f, q, 1 / 2000, () => -50)) break;
      if (q.x >= aim.x) break;
    }
    expect(p.arc).toBeCloseTo(sag, 1);
  });
});

describe('A mob thrown into a building punches a hole and flies on through (playtest 2026-11-18: "like in action marvel movies")', () => {
  /**
   * A wall 1 m thick at x 6..7, 5 m high, broken where struck when `breakable`. `grid`: its collider stays whole
   * whatever is knocked out of it (a baked model's grid, the crowned head's: the stone is still over every step).
   */
  function run(breakable: boolean, depth = 1, mode?: 'stop' | 'bore' | 'through', grid = false, over: Record<string, unknown> = {}) {
    return fly([{ x0: 6, x1: 6 + depth, mode, breakable, grid }], over);
  }
  /** One thing in the body's way, from x0 to x1, `top` (5) m high: what Breakables.impact says of it (`mode`), as `run`'s. */
  interface Wall { x0: number; x1: number; mode?: 'stop' | 'bore' | 'through'; breakable?: boolean; grid?: boolean; top?: number }
  /** The same throw at several things in a row (a hut, then the head behind it). */
  function fly(walls: Wall[], over: Record<string, unknown> = {}) {
    const e = mob(3, 0, over);
    (e as unknown as { id: number }).id = 1;
    (e as unknown as { thrown: unknown }).thrown = null;
    e.pos.y = 0.2;
    let aim = new Vector3(3, 0, 0);
    const holes: Array<{ x: number; y: number; z: number; r: number; w: Wall }> = [];
    const wallAt = (x: number, z: number, y: number) => {
      const w = walls.find((o) => x >= o.x0 && x <= o.x1);
      if (!w) return 0;
      if (!w.grid && holes.some((h) => h.w === w && Math.abs(z - h.z) < h.r && y + 0.5 < h.y + h.r)) return 0;
      return w.top ?? 5;
    };
    const struck = (x: number) => walls.find((o) => x >= o.x0 - 0.5 && x <= o.x1 + 0.5);
    const h = {
      ...host({ aim: null, enemies: [e] }), aimAt: () => aim,
      groundAt: (x: number, z: number, y: number) => wallAt(x, z, y),
      breakAt: (x: number, y: number, z: number, r: number) => { const w = struck(x); if (!w?.breakable) return 0; holes.push({ x, y, z, r, w }); return 1; },
      ...(walls.some((o) => o.mode) ? { impact: (x: number, y: number, z: number, r: number) => { const w = struck(x); if (!w) return 'none' as const; holes.push({ x, y, z, r, w }); return w.mode!; } } : {}),
    };
    const c = new CarrySystem(h);
    for (let i = 0; i < 30; i++) c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    aim = new Vector3(18, 0, 0);
    c.update(0.016, { attack: true, heavyHeld: true, grab: false });
    const f = (e as unknown as { thrown: Flight }).thrown;
    const p = e.pos;
    const speed0 = Math.hypot(f.vx, f.vz);
    const last = walls[walls.length - 1];
    let maxX = 0, landedY = -1, entryY = NaN, exitY = NaN, speedIn = NaN;
    for (let i = 0; i < 400; i++) {
      c.update(1 / 60, { attack: false, heavyHeld: false, grab: false });
      const through = (e as unknown as { through: number }).through ?? 0;
      if (flightStep(f, p, 1 / 60, (x, z) => thrownGround(wallAt(x, z, p.y + 0.5), 0, p.y, through))) { landedY = p.y; break; }
      (e as unknown as { through: number }).through = Math.max(0, through - 1 / 60);
      maxX = Math.max(maxX, p.x);
      if (Number.isNaN(entryY) && p.x >= walls[0].x0) entryY = p.y;
      if (Number.isNaN(exitY) && p.x >= last.x1) exitY = p.y;
      // (Its speed over the ground once it is well inside the last thing in its way.)
      if (Number.isNaN(speedIn) && p.x >= last.x0 + 1) speedIn = Math.hypot(f.vx, f.vz);
    }
    return { maxX, landedY, holes, x: p.x, entryY, exitY, speed0, speedIn };
  }
  it('breakable: a hole about its size where it hit, at its body\'s height, and it comes out the other side', () => {
    const r = run(true);
    expect(r.holes.length).toBeGreaterThan(0);
    expect(r.holes[0].r).toBeGreaterThanOrEqual(0.8);
    expect(r.holes[0].r).toBeLessThan(2);
    expect(r.x).toBeGreaterThan(9);
    expect(r.landedY).toBeLessThan(1);
  });
  it('it keeps its line through a house 6 m deep: it comes out no lower than a metre under where it went in', () => {
    const r = run(true, 6);
    expect(r.x).toBeGreaterThan(13);
    expect(r.exitY).toBeGreaterThan(r.entryY - 1);
  });
  it('rubble or a floor inside does not catch it while it punches through', () => {
    expect(thrownGround(1.2, 0, 1.0, 0.2)).toBe(0);
    expect(thrownGround(1.2, 0, 1.0, 0)).toBe(1.2);
  });
  // (The playtest of 2026-12-27: "it should clearly show how when we throw them in the statue, the area of where it hit
  // the statue breaks and the mob goes inside the statue as if it went through it and created a hole". It knocked a
  // crater in the face and dropped at the head's foot.)
  it('a monolith (the crowned head) does not stop it: it bores in where it struck, goes on through the stone at its own height, and comes out the far side', () => {
    const r = run(true, 6, 'bore', true);
    expect(r.holes.length).toBeGreaterThan(1);
    // The first hole is where it struck, at its body's height; every one after is further in, on its line.
    expect(r.holes[0].x).toBeLessThan(7.6);
    // (Slowed as it breaks in, it reaches less far ahead of itself: the second is a hand's width back, no more.)
    for (let i = 1; i < r.holes.length; i++) expect(r.holes[i].x).toBeGreaterThan(r.holes[i - 1].x - 0.3);
    expect(r.holes[r.holes.length - 1].x).toBeGreaterThan(r.holes[0].x + 4);
    for (const h of r.holes) expect(Math.abs(h.y - r.holes[0].y)).toBeLessThan(1);
    expect(r.x).toBeGreaterThan(12);
    expect(r.exitY).toBeGreaterThan(r.entryY - 1);
    expect(r.landedY).toBeLessThan(1);
  });
  it('solid stone takes far more of its speed than a house wall: it comes out of a monolith slower, and lands nearer', () => {
    const stone = run(true, 6, 'bore', true), house = run(true, 6, 'through', true);
    expect(stone.x).toBeLessThan(house.x - 2);
    expect(BORE.keep).toBeLessThan(0.75);
    expect(BORE.keep).toBeGreaterThan(0.4);
  });
  // The review of 2026-12-27: whatever said 'stop' was bored through, so a mob thrown at a keep or a cathedral flew
  // level from wall to wall, and one thrown at the head before it was cut into blocks came out of stone still whole.
  it('a wall that stops it (a keep\'s, a head not cut yet) takes a crater where it struck, and it drops at the wall\'s foot: it does not go in', () => {
    const r = run(true, 6, 'stop', true);
    expect(r.holes.length).toBeGreaterThan(0);
    expect(r.holes.length).toBeLessThan(4);
    expect(r.maxX).toBeLessThan(6.2);
    expect(r.landedY).toBeLessThan(1);
  });
  // (The same review: thrown from a few steps off, or a heavy body, it kept under the speed a body must have to
  // break anything once the stone had taken its share: it struck no more, coasted in, and was set down on the crown.)
  it('thrown too slowly to bore, stone stops it at its face: it is never left inside to come down on top of the head', () => {
    const r = run(true, 6, 'bore', true, { height: 5 });
    expect(r.speed0).toBeGreaterThan(BORE.least);
    expect(r.speed0 * BORE.keep).toBeLessThan(BORE.least);
    expect(r.holes.length).toBeGreaterThan(0);
    expect(r.maxX).toBeLessThan(6.2);
    expect(r.landedY).toBeLessThan(1);
  });
  it('once in, it does not stop inside: stone takes its speed once, as it breaks in, and no more on the way through', () => {
    const r = run(true, 14, 'bore', true);
    expect(r.speed0 * BORE.keep).toBeGreaterThan(BORE.least);
    expect(r.x).toBeGreaterThan(20);
    expect(r.landedY).toBeLessThan(1);
  });
  // The second review of 2026-12-27. The way ahead of a body is looked at a body's width in front of it: at the far
  // face that way is clear while its middle is still under the stone, and the quarter second nothing built catches
  // it for is not enough for a wide body at boring speed to get out. It was set down on the crown after all.
  it('a wide body boring out of the far face is not set down on the crown: nothing built catches it until its middle is out', () => {
    const r = run(true, 6, 'bore', true, { height: 3.6, bodyRadius: 1.5 });
    expect(r.speed0 * BORE.keep).toBeGreaterThan(BORE.least);
    // (The case: further to go, once the way ahead is clear, than it flies in a quarter of a second.)
    expect(0.6 + 1.5).toBeGreaterThan(r.speed0 * BORE.keep * 0.25);
    expect(r.x).toBeGreaterThan(12);
    expect(r.landedY).toBeLessThan(1);
  });
  // (The same review: a body just out of a hut's wall was taken for one already inside the stone: it went into the
  // head behind the hut at the speed it had, with no blow at the face, and one too slow to bore went in too.)
  it('out of a hut and into the head behind it: the stone takes its share of the speed as it breaks in, as from the open', () => {
    const r = fly([{ x0: 6, x1: 7, mode: 'through' }, { x0: 8.5, x1: 14.5, mode: 'bore', grid: true }]);
    expect(r.speed0 * 0.94 * BORE.keep).toBeGreaterThan(BORE.least);
    expect(r.speedIn).toBeCloseTo(r.speed0 * 0.94 * BORE.keep, 1);
    expect(r.x).toBeGreaterThan(14.5);
    expect(r.landedY).toBeLessThan(1);
  });
  it('out of a hut too slowly to bore: the head behind it stops it at its face', () => {
    // (A body that tall is held high and thrown in a high arc: the hut and the head stand over it.)
    // (The head right behind the hut's wall: it is at the stone before the quarter second of the hut's wall is out.)
    const r = fly([{ x0: 6, x1: 7, mode: 'through', top: 14 }, { x0: 7.2, x1: 13.2, mode: 'bore', grid: true, top: 14 }], { height: 5 });
    expect(r.speed0 * 0.94).toBeGreaterThan(BORE.least);
    expect(r.speed0 * 0.94 * BORE.keep).toBeLessThan(BORE.least);
    expect(r.holes.filter((h) => h.w.mode === 'bore').length).toBe(1);
    expect(r.maxX).toBeLessThan(7.2);
    expect(r.landedY).toBeLessThan(1);
  });
  it('rock that cannot break: it stops against it, never lands on top of it', () => {
    const r = run(false);
    expect(r.x).toBeLessThan(6.2);
    expect(r.landedY).toBeLessThan(1);
  });

  /**
   * A roofed house at x 10..16: its roof is over every step of the way through it, whatever holes its walls have (as a
   * baked house's grid is), and the crosshair is on its near wall, `aimY` up. Stepped `fps` times a second.
   */
  function house(fps: number, aimY = 1.3) {
    const e = mob(3, 0);
    (e as unknown as { id: number }).id = 1;
    (e as unknown as { thrown: unknown }).thrown = null;
    e.pos.y = 0.2;
    let aim = new Vector3(3, 0, 0);
    const roofAt = (x: number) => (x >= 10 && x <= 16 ? 5 : 0);
    const holes: Array<{ x: number; y: number }> = [];
    const h = {
      ...host({ aim: null, enemies: [e] }), aimAt: () => aim,
      groundAt: (x: number) => roofAt(x),
      impact: (x: number, y: number) => { if (x < 9.5 || x > 16.5) return 'none' as const; holes.push({ x, y }); return 'through' as const; },
    };
    const c = new CarrySystem(h);
    for (let i = 0; i < 30; i++) c.update(0.016, { attack: false, heavyHeld: true, grab: false });
    aim = new Vector3(10, aimY, 0);
    c.update(0.016, { attack: true, heavyHeld: true, grab: false });
    const f = (e as unknown as { thrown: Flight }).thrown;
    const p = e.pos;
    let landed = false, entryY = NaN, exitY = NaN, exitSpeed = NaN;
    for (let i = 0; i < 20 * fps; i++) {
      c.update(1 / fps, { attack: false, heavyHeld: false, grab: false });
      const through = (e as unknown as { through: number }).through ?? 0;
      if (flightStep(f, p, 1 / fps, (x) => thrownGround(roofAt(x), 0, p.y, through))) { landed = true; break; }
      (e as unknown as { through: number }).through = Math.max(0, through - 1 / fps);
      if (Number.isNaN(entryY) && p.x >= 10) entryY = p.y;
      if (Number.isNaN(exitY) && p.x >= 16) { exitY = p.y; exitSpeed = Math.hypot(f.vx, f.vz); }
    }
    return { landed, x: p.x, entryY, exitY, exitSpeed, holes };
  }
  // (The playtest of 2026-12-26, the third: "we throw the mob into the middle of the house, but for some reason the top
  // of the house breaks". He lost a 16th of his speed every frame he was under its roof, stopped inside and landed
  // there, and his landing blew the house out from within, the roof first.)
  it('thrown at the middle of a house\'s wall, it goes in there, crosses the house level and comes down beyond the far wall', () => {
    const r = house(60);
    expect(r.landed).toBe(true);
    expect(r.entryY).toBeGreaterThan(0.8);
    expect(r.entryY).toBeLessThan(2.2);
    expect(r.exitY).toBeGreaterThan(r.entryY - 0.3);
    expect(r.x).toBeGreaterThan(17.5);
    // (Every hole it makes is at the height it went in at: none in the roof.)
    for (const o of r.holes) expect(o.y).toBeLessThan(r.entryY + 1.8 * 0.5 + 0.6);
  });
  it('a wall takes its speed once, however many frames the house is drawn in while it crosses', () => {
    const a = house(60), b = house(120), c = house(30);
    expect(a.exitSpeed).toBeGreaterThan(12);
    expect(Math.abs(a.exitSpeed - b.exitSpeed)).toBeLessThan(0.5);
    expect(Math.abs(a.exitSpeed - c.exitSpeed)).toBeLessThan(0.5);
    expect(Math.abs(a.x - b.x)).toBeLessThan(1.5);
  });
});
