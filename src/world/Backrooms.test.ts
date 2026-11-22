import { describe, expect, it } from 'vitest';
import { carryAcross, HALLS_CORNER, keepOnHalls } from './Backrooms';

describe('the Endless Halls\' seam carries what is near the hero too (review of v14.5)', () => {
  it('a shade at the hero\'s heels and a companion cross with the hero; a mob far off stays', () => {
    const hero = { x: HALLS_CORNER.x + 79.8, z: HALLS_CORNER.z + 20 };
    const heel = { pos: { x: hero.x - 2, z: hero.z } };
    const far = { pos: { x: HALLS_CORNER.x + 30, z: HALLS_CORNER.z + 20 } };
    carryAcross(hero, -80, 0, [heel, far]);
    expect(heel.pos.x).toBeCloseTo(hero.x - 82);
    expect(far.pos.x).toBeCloseTo(HALLS_CORNER.x + 30);
  });

  it('a body that walks far over the seam on its own comes back round; one inside, or out on the island, does not move', () => {
    const over = { pos: { x: HALLS_CORNER.x - 17, z: HALLS_CORNER.z + 10 } };
    const inside = { pos: { x: HALLS_CORNER.x + 10, z: HALLS_CORNER.z + 10 } };
    const island = { pos: { x: 3, z: 4 } };
    keepOnHalls([over, inside, island]);
    expect(over.pos.x).toBeCloseTo(HALLS_CORNER.x + 63);
    expect(inside.pos.x).toBeCloseTo(HALLS_CORNER.x + 10);
    expect(island.pos).toEqual({ x: 3, z: 4 });
  });
  it('a shade carried across with the hero, a step behind them, is not thrown back again', () => {
    const hero = { x: HALLS_CORNER.x + 79.8, z: HALLS_CORNER.z + 20 };
    const heel = { pos: { x: hero.x - 2, z: hero.z } };
    carryAcross(hero, -80, 0, [heel]);
    keepOnHalls([heel]);
    expect(heel.pos.x).toBeCloseTo(HALLS_CORNER.x - 2.2);
  });
});

describe('the way in sits at the arch (the playtest of 2026-11-22: "make the clickbox for F closer to the actual door")', () => {
  it('the prompt is on the arch\'s threshold up its steps, well clear of the terrace hoard', async () => {
    const { HALLS_DOOR, hallsPrompt } = await import('./Backrooms');
    const p = hallsPrompt();
    // The arch's threshold, measured headless: 2.4-3.0 m back into the rock from HALLS_DOOR along its facing.
    const back = -((p.x - HALLS_DOOR.x) * Math.sin(HALLS_DOOR.yaw) + (p.z - HALLS_DOOR.z) * Math.cos(HALLS_DOOR.yaw));
    expect(back).toBeGreaterThan(2.2);
    expect(back).toBeLessThan(3.2);
    expect(Math.hypot(p.x - -80, p.z - 2)).toBeGreaterThan(3.5);
  });
});
