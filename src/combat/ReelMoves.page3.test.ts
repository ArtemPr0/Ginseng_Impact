import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { SpellCast } from './SpellCast';
import { fakeHost } from './spellHost.fixture';
import { SPELLS, PAGE3 } from './Spells';
import { STONES } from './ReelMoves';

function mob(x: number, z: number) {
  return {
    id: Math.random(), alive: true, pos: new Vector3(x, 0, z), def: { height: 1.8, speed: 3, bodyRadius: 0.4 }, held: false, thrown: null as unknown,
    object: new Group(), leaps: 0, shoves: [] as Array<[number, number]>, shove(x: number, z: number) { this.shoves.push([x, z]); }, afflict() {}, leap() { this.leaps++; }, dodge() {},
  };
}
type M = ReturnType<typeof mob>;
const rock = () => { const g = new Group(); g.add(new Mesh(new BoxGeometry(1, 3, 1), new MeshStandardMaterial())); return g; };

/** Casts page-3 move `id` facing +z at `aim` with `mobs` about, for `seconds`; returns what it asked of the game. */
function run(hero: string, id: string, aim: Vector3, mobs: M[], seconds = 3) {
  const hits = new Map<M, number>();
  const solids: Array<{ x: number; z: number; r: number; top: number; gone: boolean }> = [];
  const asked = { ward: 0, deflects: 0, surf: 0, smash: 0 };
  const { host } = fakeHost({
    enemies: mobs as never,
    reachable: (e, r, at) => Math.hypot(e.pos.x - at.x, e.pos.z - at.z) <= r + 0.4 && Math.abs(e.pos.y - at.y) < 2.5,
    hit: (e) => { hits.set(e as unknown as M, (hits.get(e as unknown as M) ?? 0) + 1); },
    model: (m) => (m === 'pinnacle' || m === 'boulder' ? rock() : null),
    solid: (x, z, r, top) => { const s = { x, z, r, top, gone: false }; solids.push(s); return () => { s.gone = true; }; },
    smash: () => { asked.smash++; },
    ward: (s) => { asked.ward = Math.max(asked.ward, s); },
    deflect: () => { asked.deflects++; return 0; },
    surf: () => { asked.surf++; },
  });
  host.controller.yaw = Math.PI / 2;
  const sc = new SpellCast(host);
  const slot = SPELLS[hero].findIndex((s) => s.id === id);
  expect(slot).toBeGreaterThanOrEqual(12);
  sc.cast(hero, slot, aim);
  const start = { dash: host.controller.dashLeft, dir: { ...host.controller.dashDir }, speed: host.controller.dashSpeedNow, yaw: host.controller.yaw };
  for (let t = 0; t < seconds; t += 0.05) sc.update(0.05);
  return { hits, solids, asked, start, host, sc };
}

describe('page 3 (Alt+1-7): the new Flowbound reels — earth (DfzobEFAvlx), air (DfqmKWQt6sl), ice (DfwNbybgw7w)', () => {
  it('Sir Aldric gets two earth moves and Moonfall, Wren three (air and ice), all on the third page', () => {
    expect(PAGE3.knight).toEqual(['standing-stones', 'rubble-wave', 'moonfall']);
    expect(PAGE3.archer).toEqual(['whirlwind', 'wind-dash', 'ice-surf']);
    for (const hero of ['knight', 'archer']) expect(SPELLS[hero].slice(12, 15).map((s) => s.id)).toEqual(PAGE3[hero]);
  });
});

describe('Sir Aldric: Standing Stones (DfzobEFAvlx 21-33 s)', () => {
  it('a ring of tall stones erupts round him like a cage: solid, tall, standing a while, then gone', () => {
    const r = run('knight', 'standing-stones', new Vector3(0, 0, 0), [], 1);
    const stones = r.solids.filter((s) => s.top > 2.5);
    expect(stones.length).toBe(STONES.count);
    for (const s of stones) expect(Math.hypot(s.x, s.z)).toBeCloseTo(STONES.radius, 1);
    // (No gap a mob walks through: every point round the ring is within a body's half-width of a post.)
    for (let i = 0; i < 360; i++) {
      const a = (i / 360) * Math.PI * 2, x = Math.cos(a) * STONES.radius, z = Math.sin(a) * STONES.radius;
      expect(Math.min(...r.solids.map((s) => Math.hypot(s.x - x, s.z - z) - s.r))).toBeLessThan(0.3);
      expect(Math.max(...r.solids.filter((s) => Math.hypot(s.x - x, s.z - z) - s.r < 0.3).map((s) => s.top))).toBeGreaterThan(1.2);
    }
    expect(stones.every((s) => !s.gone)).toBe(true);
    const later = run('knight', 'standing-stones', new Vector3(0, 0, 0), [], STONES.life + 1);
    expect(later.solids.every((s) => s.gone)).toBe(true);
  });
  it('whoever is caught where the stones burst up is hit and thrown clear; those inside and far off are spared', () => {
    const onRing = mob(0, STONES.radius), inside = mob(0, 0.8), far = mob(0, 12);
    const r = run('knight', 'standing-stones', new Vector3(0, 0, 0), [onRing, inside, far], 1);
    expect(r.hits.get(onRing)).toBeGreaterThan(0);
    expect(onRing.leaps + onRing.shoves.length).toBeGreaterThan(0);
    expect(r.hits.has(far)).toBe(false);
    expect(r.hits.has(inside)).toBe(false);
  });
});

describe('Sir Aldric: Rubble Wave (DfzobEFAvlx 7-14 s)', () => {
  it('runs along the ground to the crosshair, sweeping what it meets on ahead of it, and bursts into rubble at its end', () => {
    const inLane = mob(0.5, 6), atEnd = mob(0, 14), aside = mob(5, 8);
    const r = run('knight', 'rubble-wave', new Vector3(0, 0, 14), [inLane, atEnd, aside], 2);
    expect(r.hits.get(inLane)).toBeGreaterThan(0);
    // Carried on with the wave (+z), not merely hit.
    expect(inLane.shoves.some(([, z]) => z > 0)).toBe(true);
    expect(r.hits.get(atEnd)).toBeGreaterThan(0);
    expect(r.hits.has(aside)).toBe(false);
    expect(r.asked.smash).toBeGreaterThan(0);
  });
});

describe('Wren: Whirlwind (DfqmKWQt6sl 36 s)', () => {
  it('he spins in a whirlwind: untouchable while it lasts, shots near him turned back, the nearest blown off him', () => {
    const near = mob(1.2, 0.5), far = mob(0, 9);
    const r = run('archer', 'whirlwind', new Vector3(0, 0, 8), [near, far], 2.5);
    expect(r.asked.ward).toBeGreaterThanOrEqual(2);
    expect(r.asked.deflects).toBeGreaterThan(10);
    expect(r.hits.get(near)).toBeGreaterThan(0);
    expect(near.shoves.length).toBeGreaterThan(0);
    expect(r.hits.has(far)).toBe(false);
  });
});

describe('Wren: Wind Dash (DfqmKWQt6sl)', () => {
  it('a dash on white wind toward the crosshair, untouchable while it carries him, cutting through what it passes', () => {
    const inPath = mob(0, 5), aside = mob(6, 5);
    const r = run('archer', 'wind-dash', new Vector3(0, 0, 10), [inPath, aside], 1);
    expect(r.start.dash).toBeGreaterThan(0);
    expect(r.start.dir.z).toBeCloseTo(1, 3);
    expect(r.start.speed * r.start.dash).toBeGreaterThan(8);
    expect(r.asked.ward).toBeGreaterThan(0);
    expect(r.hits.get(inPath)).toBe(1);
    expect(r.hits.has(aside)).toBe(false);
  });
});

describe('Wren: Ice Surf (DfwNbybgw7w)', () => {
  it('hands him to the ride (IceSurf, driven by the game loop)', () => {
    const r = run('archer', 'ice-surf', new Vector3(0, 0, 8), [], 0.1);
    expect(r.asked.surf).toBe(1);
  });
});

describe('review 2026-12-08: page 3 keeps to its caster, its height and its time', () => {
  it('Standing Stones and Whirlwind strike only what is level with them, not a mob on a deck overhead', () => {
    const above = mob(0, STONES.radius); above.pos.y = 6;
    expect(run('knight', 'standing-stones', new Vector3(0, 0, 0), [above], 1).hits.has(above)).toBe(false);
    const over = mob(1, 0); over.pos.y = 6;
    expect(run('archer', 'whirlwind', new Vector3(0, 0, 0), [over], 1).hits.has(over)).toBe(false);
  });
  it('a released caster (its player left) takes its stones down at once, not never', () => {
    const r = run('knight', 'standing-stones', new Vector3(0, 0, 0), [], 1);
    expect(r.solids.some((s) => !s.gone)).toBe(true);
    r.sc.release();
    expect(r.solids.every((s) => s.gone)).toBe(true);
    expect(r.sc.reel.running).toBe(0);
  });
  it('the whirlwind ends when its hero leaves the field (a switch, a fall): the next one does not spin', () => {
    const r = run('archer', 'whirlwind', new Vector3(0, 0, 0), [], 0.3);
    r.sc.reel.endSelf();
    const yaw = r.host.controller.yaw;
    for (let t = 0; t < 1; t += 0.05) r.sc.update(0.05);
    expect(r.host.controller.yaw).toBe(yaw);
  });
});
