import { describe, expect, it } from 'vitest';
import { CLEARANCE, gridFootprint, HeightWorld, trunkFootprint } from './Colliders';
import { COLLIDER_GRIDS, PRESENT_MODELS } from '../data/colliderGrids';
import { MODELS } from '../data/models';

const flat = { heightAt: () => 0 };

describe('HeightWorld — rubble colliders', () => {
  it('a falling piece of rubble does not land on another piece\'s collider (they meet as boxes in the debris sim); a walker does', () => {
    const w = new HeightWorld(flat);
    w.add({ kind: 'box', x: 0, z: 0, hw: 1, hd: 1, top: 1.2, rubble: true }, { kind: 'box', x: 5, z: 0, hw: 1, hd: 1, top: 2 });
    expect(w.heightAt(0, 0, 3)).toBe(1.2);
    expect(w.heightAt(0, 0, 3, undefined, undefined, true)).toBe(0);
    expect(w.heightAt(5, 0, 3, undefined, undefined, true)).toBe(2);
  });
});

describe('HeightWorld — overhangs', () => {
  it('lets a walker pass under a raised deck and stand on it from above', () => {
    const w = new HeightWorld(flat);
    w.add({ kind: 'box', x: 0, z: 0, hw: 3, hd: 10, top: 6, bottom: 5.1 });
    expect(w.heightAt(0, 0, 0)).toBe(0);
    expect(w.heightAt(0, 0, 6)).toBe(6);
    expect(w.heightAt(0, 0)).toBe(6);
  });

  it('blocks a walker whose head would hit the underside', () => {
    const w = new HeightWorld(flat);
    w.add({ kind: 'box', x: 0, z: 0, hw: 3, hd: 3, top: 2.4, bottom: CLEARANCE - 0.2 });
    expect(w.heightAt(0, 0, 0)).toBe(2.4);
  });

  it('a footprint without an underside is a solid block', () => {
    const w = new HeightWorld(flat);
    w.add({ kind: 'cyl', x: 0, z: 0, r: 2, top: 8 });
    expect(w.heightAt(0, 0, 0)).toBe(8);
    expect(w.heightAt(5, 0, 0)).toBe(0);
    expect(w.blocked(0, 0)).toBe(true);
    expect(w.near(3, 0, (f) => (f.kind === 'cyl' ? f.r + 2 : 0))).toBe(true);
    expect(w.near(5, 0, (f) => (f.kind === 'cyl' ? f.r + 2 : 0))).toBe(false);
  });
});

describe('HeightWorld — moving footprints', () => {
  it('a moving body is solid where it is now, not where it was', () => {
    const w = new HeightWorld(flat);
    const snail = { kind: 'box' as const, x: 0, z: 0, hw: 2, hd: 4, top: 6 };
    w.moving.push(snail);
    expect(w.heightAt(0, 0, 0)).toBe(6);
    expect(w.blocked(0, 3)).toBe(true);
    snail.x = 20;
    expect(w.heightAt(0, 0, 0)).toBe(0);
    expect(w.blocked(20, 0)).toBe(true);
  });
});

describe('baked model colliders', () => {
  it('only exist for models whose file is present', () => {
    // (`<id>:inside` is a hall's second grid, of what stands under its roof: the same model's.)
    for (const id of Object.keys(COLLIDER_GRIDS)) expect(PRESENT_MODELS.has(id.split(':')[0])).toBe(true);
    // A registry id with no baked grid (and no dressed stand-in) stays null.
    expect(gridFootprint('__no-such-model__', 0, 0, 0)).toBeNull();
  });

  it('keep the cloister arches open and its columns solid', () => {
    const f = gridFootprint('cloister', 0, 0, 0);
    expect(f).not.toBeNull();
    const w = new HeightWorld(flat);
    w.add(f!);
    // Walking along the arcade's axis at ground level: open bays between solid columns.
    let open = 0;
    let solid = 0;
    for (let x = -4.5; x <= 4.5; x += 0.25) {
      const h = w.heightAt(x, 0, 0);
      if (h < 0.6) open++;
      else if (h > MODELS.cloister.height * 0.6) solid++;
    }
    expect(open).toBeGreaterThan(10);
    expect(solid).toBeGreaterThan(3);
  });

  it('make a closed building solid inside, and follow its rotation and scale', () => {
    const w = new HeightWorld(flat);
    w.add(gridFootprint('village-house', 10, 0, 10, Math.PI / 2, 1.5)!);
    expect(w.heightAt(10, 10, 0)).toBeGreaterThan(MODELS['village-house'].height);
    expect(w.heightAt(10 + MODELS['village-house'].height * 2, 10, 0)).toBe(0);
  });
});

describe('heightAt below (a piece of rubble knocked loose inside a building falls to the floor under it)', () => {
  it('surfaces higher than `below` are passed over: the house\'s roof is not the floor of a piece inside it', () => {
    const w = new HeightWorld(flat);
    w.add(gridFootprint('village-house', 10, 0, 10, 0, 1)!);
    w.add({ kind: 'box', x: 30, z: 0, hw: 2, hd: 2, rotY: 0, top: 4 });
    expect(w.heightAt(10, 10, 2)).toBeGreaterThan(2);
    expect(w.heightAt(10, 10, 2, undefined, 2)).toBeLessThanOrEqual(2);
    expect(w.heightAt(30, 0, 2, undefined, 2)).toBe(0);
    expect(w.heightAt(30, 0, 5, undefined, 5)).toBe(4);
  });
});

describe('trunkFootprint — a tree is solid only at its trunk', () => {
  it('never makes a trunk wider than a tenth of the tree, whatever fraction a caller passes (realm scatter passed 0.5)', () => {
    for (const id of ['dead-forest-tree', 'pine', 'gnarled-tree', 'flower-tree']) {
      if (!PRESENT_MODELS.has(id)) continue;
      const H = MODELS[id].height;
      const f = trunkFootprint(id, 0, 0, 0, 1, 0.5);
      expect(f && f.kind === 'cyl' ? f.r : 0, id).toBeLessThanOrEqual(H * 0.1 + 1e-9);
    }
  });
});

describe('a ceiling (the Endless Halls\' drop ceiling, 2026-11-21)', () => {
  it('stops rises under it, but is never ground: not for a climber, not for the camera', () => {
    const w = new HeightWorld({ heightAt: () => 0 });
    w.addCeiling(-10, -10, 10, 10, 3.47);
    expect(w.ceilingAt(0, 0, 0)).toBeCloseTo(3.47);
    expect(w.ceilingAt(20, 0, 0)).toBe(Infinity);
    expect(w.heightAt(0, 0, 3)).toBe(0);
    expect(w.heightAt(0, 0, 5)).toBe(0);
  });
});

describe('a clear line between two bodies (the playtest of 2026-11-22: mobs hit through walls)', () => {
  it('is blocked by a wall between them, never by open ground, a low step or a deck overhead', () => {
    const w = new HeightWorld(flat);
    w.add({ kind: 'box', x: 0, z: 0, hw: 0.2, hd: 4, top: 3 });
    expect(w.clearLine(-2, 1, 0, 2, 1, 0)).toBe(false);
    expect(w.clearLine(-2, 1, 6, 2, 1, 6)).toBe(true);
    // (A hero pressed against the far side of a thin wall is still behind it.)
    expect(w.clearLine(-2, 1, 0, 0.6, 1, 0)).toBe(false);
    expect(w.clearLine(-2, 1, 0, 2, 1, 0.3)).toBe(false);
    const v = new HeightWorld(flat);
    v.add({ kind: 'box', x: 0, z: 0, hw: 0.5, hd: 4, top: 0.3 });
    v.add({ kind: 'box', x: 0, z: 0, hw: 3, hd: 4, top: 6, bottom: 4 });
    expect(v.clearLine(-2, 1, 0, 2, 1, 0)).toBe(true);
  });
  it('a low arch or bridge a hero walks under does not block a blow at chest height (review 2026-11-22)', () => {
    const w = new HeightWorld(flat);
    w.add({ kind: 'box', x: 0, z: 0, hw: 3, hd: 3, top: 3, bottom: 2.5 });
    expect(w.clearLine(-2, 1.15, 0, 2, 1.15, 0)).toBe(true);
  });
  it('the striker\'s own solid body (the Frog God\'s) never blocks its own blow (review 2026-11-22)', () => {
    const w = new HeightWorld(flat);
    w.moving.push({ kind: 'cyl', x: 0, z: 0, r: 3.2, top: 5.4 } as never);
    expect(w.clearLine(0, 1.2, 0, 3.6, 1.1, 0)).toBe(true);
  });
});

describe('the ground under a fungus walk (the playtest of 2026-11-22: a jump in the Halls sank Wren to -70)', () => {
  it('is the floor a room stands on, not the void under it, and never the walk\'s own slices', () => {
    const w = new HeightWorld({ heightAt: () => -90 });
    w.add({ kind: 'box', x: 0, z: 0, hw: 20, hd: 20, top: 0 });
    expect(w.groundUnder(0, 0, 1)).toBe(0);
    w.add({ kind: 'cyl', x: 0, z: 0, r: 1, top: 1.5, walk: true });
    expect(w.groundUnder(0, 0, 1.5)).toBe(0);
    expect(w.heightAt(0, 0, 1.5)).toBe(1.5);
    // (A wall it walks into is not ground: no snapping up onto a roof.)
    w.add({ kind: 'box', x: 5, z: 0, hw: 1, hd: 1, top: 6 });
    expect(w.groundUnder(5, 0, 1)).toBe(0);
  });
});

describe('a blow straight up through a deck (review 2026-11-22)', () => {
  it('a deck between a mob below and a hero on it, nearly overhead, blocks the blow', () => {
    const w = new HeightWorld(flat);
    w.add({ kind: 'box', x: 0, z: 0, hw: 3, hd: 3, top: 3, bottom: 2.6 });
    expect(w.clearLine(0, 1.2, 0, 0.3, 4.1, 0)).toBe(false);
    expect(w.clearLine(0, 1.2, 0, 0.3, 2.1, 0)).toBe(true);
  });
});

describe('HeightWorld — what stands in the way', () => {
  it('a realm floor is not in the way of feet on it; a wall or a railing taller than a step is', () => {
    const w = new HeightWorld(flat);
    // (A realm's floor: one wide box whose top is the ground.)
    w.add({ kind: 'box', x: 0, z: 0, hw: 60, hd: 80, top: 0 }, { kind: 'box', x: 10, z: 0, hw: 0.1, hd: 2, top: 1.25 });
    expect(w.blocked(3, 3, 0.3)).toBe(false);
    expect(w.blocked(10, 0, 0.3)).toBe(true);
    // Without a height every footprint counts, the floor too (the old meaning).
    expect(w.blocked(3, 3)).toBe(true);
  });
});
