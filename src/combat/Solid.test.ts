import { describe, expect, it } from 'vitest';
import { HeightWorld } from '../world/Colliders';
import { HERO_R, inTheWay, npcBody, pushOut, SolidBodies, type PushBody, type SolidBody, blocksHero } from './Solid';

const flat = { heightAt: () => 0 };

function frog(x: number, z: number, y = 0.5): SolidBody {
  return { pos: { x, y, z }, alive: true, def: { solid: { r: 3, top: 5 } } };
}

describe('SolidBodies', () => {
  it('lets the hero land on a solid body: its top is the ground over it', () => {
    const world = new HeightWorld(flat);
    const bodies = new SolidBodies(world.moving);
    const f = frog(10, 10);
    bodies.after(f);
    expect(world.heightAt(10, 10, 9)).toBeCloseTo(5.5);
    expect(world.heightAt(14, 10, 9)).toBe(0);
  });

  it('follows the body as it moves', () => {
    const world = new HeightWorld(flat);
    const bodies = new SolidBodies(world.moving);
    const f = frog(10, 10);
    bodies.after(f);
    f.pos.x = 30;
    bodies.after(f);
    expect(world.heightAt(10, 10, 9)).toBe(0);
    expect(world.heightAt(30, 10, 9)).toBeCloseTo(5.5);
  });

  it('is out of the way while the body itself steps (it must not climb onto itself)', () => {
    const world = new HeightWorld(flat);
    const bodies = new SolidBodies(world.moving);
    const f = frog(10, 10);
    bodies.after(f);
    bodies.before(f);
    expect(world.heightAt(10, 10, 0.5)).toBe(0);
  });

  it('is gone once the body is dead', () => {
    const world = new HeightWorld(flat);
    const bodies = new SolidBodies(world.moving);
    const f = frog(10, 10);
    bodies.after(f);
    f.alive = false;
    bodies.after(f);
    expect(world.heightAt(10, 10, 9)).toBe(0);
  });

  it('ignores bodies that are not solid', () => {
    const world = new HeightWorld(flat);
    const bodies = new SolidBodies(world.moving);
    bodies.after({ pos: { x: 0, y: 0, z: 0 }, alive: true, def: {} });
    expect(world.moving.length).toBe(0);
  });

  it('stands aside while shots fly (its own orbs start inside it), then comes back', () => {
    const world = new HeightWorld(flat);
    const bodies = new SolidBodies(world.moving);
    const f = frog(10, 10);
    bodies.after(f);
    let during = NaN;
    bodies.aside(() => { during = world.heightAt(10, 10, 9); });
    expect(during).toBe(0);
    expect(world.heightAt(10, 10, 9)).toBeCloseTo(5.5);
  });
});

// The full pass of 2026-11-15: the hero walked through the Hollow King (6 m across) and off the cliff behind him.
// A body on foot stands its ground: the hero is put back at its edge.
describe('pushOut', () => {
  const body = (x: number, z: number, r: number, extra: Partial<PushBody> = {}): PushBody => ({ pos: { x, y: 0, z }, r, alive: true, ...extra });
  const free = () => false;
  it('puts a hero inside a body back on its edge, along the line from its centre', () => {
    const p = { x: 1, y: 0, z: 0 };
    pushOut(p, [body(0, 0, 3)], free);
    expect(p.x).toBeCloseTo(3 + HERO_R, 5);
    expect(p.z).toBeCloseTo(0, 5);
  });
  it('leaves the hero alone outside, over or under a body, or by a dead or flying one', () => {
    const p = { x: 5, y: 0, z: 0 };
    pushOut(p, [body(0, 0, 3)], free);
    expect(p.x).toBe(5);
    const up = { x: 1, y: 4, z: 0 };
    pushOut(up, [body(0, 0, 3, { height: 3 })], free);
    expect(up.x).toBe(1);
    const q = { x: 1, y: 0, z: 0 };
    pushOut(q, [body(0, 0, 3, { alive: false }), body(0, 0, 3, { flying: true })], free);
    expect(q.x).toBe(1);
  });
  it('never puts the hero into a wall, and goes round to the nearest open side of the body instead', () => {
    const p = { x: 1, y: 0, z: 0.1 };
    pushOut(p, [body(0, 0, 3)], (x) => x > 2);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(3 + HERO_R, 5);
    expect(p.x).toBeLessThanOrEqual(2);
    expect(p.z).toBeGreaterThan(0);
    const boxed = { x: 1, y: 0, z: 0 };
    pushOut(boxed, [body(0, 0, 3)], () => true);
    expect(boxed).toEqual({ x: 1, y: 0, z: 0 });
  });

  it('takes away the part of the hero\'s velocity that runs into the body', () => {
    const p = { x: 1, y: 0, z: 0 };
    const v = { x: -6, y: 1, z: 2 };
    pushOut(p, [body(0, 0, 3)], free, v);
    expect(v).toEqual({ x: 0, y: 1, z: 2 });
    const away = { x: 4, y: 0, z: 0 };
    pushOut({ x: 1, y: 0, z: 0 }, [body(0, 0, 3)], free, away);
    expect(away.x).toBe(4);
  });
});

describe('blocksHero: which mobs the hero cannot walk through', () => {
  const def = { flying: false, passive: false, solid: false };
  it('a mob on its feet blocks', () => {
    expect(blocksHero({ alive: true, held: false, thrown: null, def })).toBe(true);
  });
  it('one the hero holds (or has thrown) does not: it shoved him across the plaza (trailer 2026-11-18)', () => {
    expect(blocksHero({ alive: true, held: true, thrown: null, def })).toBe(false);
    expect(blocksHero({ alive: true, held: false, thrown: {}, def })).toBe(false);
  });
  it('dead, flying, passive or standable ones do not', () => {
    expect(blocksHero({ alive: false, held: false, thrown: null, def })).toBe(false);
    expect(blocksHero({ alive: true, held: false, thrown: null, def: { ...def, flying: true } })).toBe(false);
    expect(blocksHero({ alive: true, held: false, thrown: null, def: { ...def, solid: true } })).toBe(false);
  });
});

// The playtest of 2026-12-26 (the Sunken City): "here we are running through an NPC. Instead we should be running near
// him but not physically going through him". Only mobs stood their ground; the folk of every town were air.
describe('npcBody: the folk stand their ground too', () => {
  const at = { x: 3, y: 0, z: 4 };
  it('a person is a body a person wide, as tall as he is', () => {
    const b = npcBody({ object: { position: at }, hidden: false, def: {} }, 1.8)!;
    expect(b.pos).toBe(at);
    expect(b.alive).toBe(true);
    expect(b.height).toBe(1.8);
    expect(b.r).toBeGreaterThan(0.2);
    expect(b.r).toBeLessThan(0.35);
    // The hero is put back at his side, not through him.
    const p = { x: 3.1, y: 0, z: 4 };
    pushOut(p, [b], () => false);
    expect(Math.hypot(p.x - 3, p.z - 4)).toBeCloseTo(b.r + HERO_R, 6);
  });
  it('a gnome on a table is a hand wide, an ogre no wider than a doorway leaves room for', () => {
    expect(npcBody({ object: { position: at }, hidden: false, def: {} }, 0.4)!.r).toBeLessThan(0.15);
    expect(npcBody({ object: { position: at }, hidden: false, def: {} }, 4)!.r).toBeLessThanOrEqual(0.4);
  });
  // (The review of 2026-12-26: a man who had stepped back from a swing, or run from a falling house, was air where he
  // stood and an unseen post where he had been: his body was read from his home spot, not from where he is drawn.)
  it('is where he is seen: a man startled a metre back is solid there, and his empty spot is not', () => {
    const drawn = { x: 4, y: 0, z: 4 };
    const b = npcBody({ object: { position: drawn }, hidden: false, def: {} }, 1.8)!;
    expect(b.pos).toBe(drawn);
    const home = { x: 3.05, y: 0, z: 4 };
    pushOut(home, [b], () => false);
    expect(home.x).toBe(3.05);
  });
  it('fills the body it is handed (one a townsman a step is not made new every frame)', () => {
    const mine: PushBody = { pos: { x: 0, y: 0, z: 0 }, r: 9, alive: false, height: 9 };
    const b = npcBody({ object: { position: at }, hidden: false, def: {} }, 1.8, mine)!;
    expect(b).toBe(mine);
    expect(b.pos).toBe(at);
    expect(b.alive).toBe(true);
    expect(b.height).toBe(1.8);
    expect(b.r).toBeLessThan(0.35);
  });
  it('one that is out of the world, or has no body of its own (the vale\'s dragon speaks for a landmark), is nothing', () => {
    expect(npcBody({ object: { position: at }, hidden: true, def: {} }, 1.8)).toBeNull();
    expect(npcBody({ object: { position: at }, hidden: false, def: { invisible: true } }, 1.8)).toBeNull();
  });
});

// The review of 2026-12-26: a townsman walking his round never yielded, so a hero standing in a talk, a menu or a cast
// was shoved along ahead of him (off a ledge, or out of the Worldbreaker's stand). He waits for a hero in his way.
describe('inTheWay: a walker waits for the hero standing before him', () => {
  it('the hero a step ahead, on his line, is in the way', () => {
    expect(inTheWay(0, 0, 1, 0, 0.8, 0.1)).toBe(true);
  });
  it('one at his side, behind him, or a few steps off is not', () => {
    expect(inTheWay(0, 0, 1, 0, 0.1, 0.8)).toBe(false);
    expect(inTheWay(0, 0, 1, 0, -0.8, 0)).toBe(false);
    expect(inTheWay(0, 0, 1, 0, 1.6, 0)).toBe(false);
  });
  it('the reach covers both bodies: where pushOut would put the hero is still in the way, so he is never pushed', () => {
    const b = npcBody({ object: { position: { x: 0, y: 0, z: 0 } }, hidden: false, def: {} }, 1.8)!;
    expect(inTheWay(0, 0, 1, 0, b.r + HERO_R + 0.05, 0)).toBe(true);
  });
});
