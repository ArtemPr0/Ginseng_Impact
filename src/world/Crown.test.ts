import { describe, expect, it } from 'vitest';
import { CROWN, crownBase } from './Crown';

describe('the lost crown fits a head (playtest 2026-11-18, round 4: "too big for the skeleton and for the player\'s head")', () => {
  it('is about a head across (skulls and the heroes\' heads measure 0.30-0.34 m), not 0.65 m', () => {
    expect(CROWN.width).toBeGreaterThan(0.3);
    expect(CROWN.width).toBeLessThan(0.38);
  });
  it('sits down over the crown of the head, its rim a few centimetres under the top', () => {
    expect(crownBase(1.75)).toBeCloseTo(1.75 - CROWN.sink, 5);
    expect(CROWN.sink).toBeGreaterThan(0.03);
    expect(CROWN.sink).toBeLessThan(0.12);
  });
});

// The playtest of 2026-11-28: "the crown is not sitting well on the heads". The rim goes just under the skull's real
// top (its highest head vertex along the neck-to-head axis, not the HeadTop_End bone, which floats over the skull),
// and it tilts with the head.
describe('crownPose', () => {
  it('skullTopAlong: the furthest point along the head axis from the head joint', async () => {
    const { skullTopAlong } = await import('./Crown');
    const pts = [[0, 0.05, 0], [0.08, 0.17, 0.02], [0, 0.21, -0.03], [0, -0.1, 0]];
    expect(skullTopAlong(pts, [0, 0, 0], [0, 1, 0])).toBeCloseTo(0.21);
    // tilted head: measured along its own axis
    const s = Math.SQRT1_2;
    expect(skullTopAlong([[0.1, 0.1, 0]], [0, 0, 0], [s, s, 0])).toBeCloseTo(0.1414, 3);
  });

  it('puts the rim CROWN.sink under the skull top, along the head axis, and points the crown up that axis', async () => {
    const { crownPose, CROWN } = await import('./Crown');
    const p = crownPose([1, 2, 3], [0, 1, 0], 0.2);
    expect(p.pos[0]).toBeCloseTo(1);
    expect(p.pos[1]).toBeCloseTo(2 + 0.2 - CROWN.sink);
    expect(p.pos[2]).toBeCloseTo(3);
    const t = crownPose([0, 0, 0], [1, 1, 0], 0.2);
    const len = Math.hypot(...t.up);
    expect(len).toBeCloseTo(1);
    expect(t.up[0]).toBeCloseTo(Math.SQRT1_2);
    expect(t.pos[0]).toBeCloseTo((0.2 - CROWN.sink) * Math.SQRT1_2);
  });
});

// The playtest of 2026-12-26: "make the crown a bit smaller to fit the skeletons head better". Measured headless on the
// throne: his skull is 0.17 m across and 0.25 front to back where the rim sat, the crown 0.34 across: a hoop round it.
describe("the keeper's own fit", () => {
  it('is sized to his bare skull, not to a helmeted head: its rim (0.85 of its width) just clears the skull', async () => {
    const { KEEPER_CROWN, CROWN } = await import('./Crown');
    expect(KEEPER_CROWN.width).toBeLessThan(CROWN.width - 0.05);
    // (0.2 m front to back where the rim sits; at 0.27 it still stood a hand clear of his temples.)
    expect(KEEPER_CROWN.width * 0.85).toBeGreaterThan(0.2);
    expect(KEEPER_CROWN.width).toBeLessThan(0.26);
    // Higher on the skull, where it is narrower (the rim 0.07 m down cut through his brow).
    expect(KEEPER_CROWN.sink).toBeLessThan(CROWN.sink);
    expect(KEEPER_CROWN.sink).toBeGreaterThan(0.03);
  });
  it('crownPose puts the rim a given sink under the top (the keeper\'s), CROWN.sink when none is given', async () => {
    const { crownPose, CROWN } = await import('./Crown');
    expect(crownPose([0, 0, 0], [0, 1, 0], 0.2, 0.05).pos[1]).toBeCloseTo(0.15);
    expect(crownPose([0, 0, 0], [0, 1, 0], 0.2).pos[1]).toBeCloseTo(0.2 - CROWN.sink);
  });
  it('falls from his skull the crown it was: on the ground it is no wider than a hero wears it, not a hoop wider than both fits', async () => {
    const { KEEPER_CROWN, CROWN } = await import('./Crown');
    const { ITEM_LOOKS } = await import('../items/ItemLooks');
    const look = ITEM_LOOKS['bonesworth-crown'];
    if (!('model' in look)) throw new Error('the crown is a model on the ground');
    // (It lay 0.4 m across beside the bones of a king who wore it at 0.24: two thirds wider the moment it fell.)
    // (No smaller than 0.35 either: ItemLooks.test, "a size you can see".)
    expect(look.size).toBeLessThanOrEqual(CROWN.width + 0.011);
    expect(look.size).toBeGreaterThanOrEqual(KEEPER_CROWN.width);
  });
});
