import { describe, expect, it } from 'vitest';
import { Group } from 'three';
import { PlainMask } from '../render/PlainMask';
import { TYPO_DRAIN_REACH, TypoMarks, livingMark } from './TypoMarks';

// The playtest of 2026-12-26, the third: "this zombie scene isn't very clear that they are zombies". In the text
// world a typo was whatever its glyphs made of the night's dim light on it. Each is marked in the mask now, and the
// pass draws a marked body's glyphs by a typo's own ink (AsciiPass TYPO_INK: its own colours since the fifth look).
const mob = (kind: string, x = 0, z = 0) => ({ def: { kind, flammable: true }, alive: true, object: new Group(), aura: null as { element: string } | null, pos: { x, z } });
const HERE = { x: 0, z: 0 };

describe('the typos are marked in the text world', () => {
  it('every living typo is in the mask as a typo, once; nothing else is', () => {
    const mask = new PlainMask(), marks = new TypoMarks(mask);
    const a = mob('typo'), b = mob('typo-red'), c = mob('beast');
    marks.sync([a, b, c], HERE);
    expect(mask.entries.map((e) => e.root)).toEqual([a.object, b.object]);
    expect(mask.entries.every((e) => e.mark === 'typo')).toBe(true);
    // (And says how many are about him: while any is, the text world stays drained. main.ts)
    expect(marks.sync([a, b, c], HERE)).toBe(2);
    expect(mask.entries.length).toBe(2);
    a.alive = false; b.alive = false;
    expect(marks.sync([a, b, c], HERE)).toBe(0);
  });
  // The review of 2026-12-27: it said how many typos there were, and five shamble about the Gorge's west field for
  // good (they come back a minute and a half after they die): the whole Gorge was drained to grey nearly always,
  // not while the typos were upon him.
  it('says how many are near the hero, not how many there are: the Gorge keeps its colour until he is among them', () => {
    const mask = new PlainMask(), marks = new TypoMarks(mask);
    const near = mob('typo', 5, 0), far = mob('typo-teal', 80, 0);
    expect(marks.sync([near, far], HERE)).toBe(1);
    // (Both are marked all the same: a typo far off is still drawn green.)
    expect(mask.entries.length).toBe(2);
    expect(marks.sync([near, far], { x: 80, z: 3 })).toBe(1);
    expect(marks.sync([near, far], { x: 40, z: 0 })).toBe(0);
    near.alive = false;
    expect(marks.sync([near, far], HERE)).toBe(0);
    expect(TYPO_DRAIN_REACH).toBeGreaterThan(10);
    expect(TYPO_DRAIN_REACH).toBeLessThan(30);
  });
  it('one that has died or is gone is taken off; one alight is left to its fire\'s colour', () => {
    const mask = new PlainMask(), marks = new TypoMarks(mask);
    const a = mob('typo'), b = mob('typo-teal'), c = mob('typo-gold');
    marks.sync([a, b, c], HERE);
    a.alive = false;
    marks.sync([a, c], HERE);
    expect(mask.entries.map((e) => e.root)).toEqual([c.object]);
    expect(mask.entries[0].amount()).toBe(1);
    c.aura = { element: 'blood' };
    expect(mask.entries[0].amount()).toBe(0);
    marks.sync([], HERE);
    expect(mask.entries.length).toBe(0);
  });
});

// The playtest of 2026-12-27, the fifth look, the burning horde: "very hard to tell what's going on". The knight the
// horde comes at was drained with the lawn he stood on, a dim grey figure among bright ones. He is one of the living:
// in the text world he keeps his colours, whole and bright, as the reel's hero does.
describe('a hero in the text world is one of the living', () => {
  it('marked plain while the place is text, and not at all anywhere else', () => {
    const added: Array<{ root: unknown; amount: () => number; mark?: string }> = [];
    const mask = { add: (root: unknown, o: { amount: () => number; mark?: string }) => { added.push({ root, ...o }); return () => { added.length = 0; }; } };
    let text = false;
    const root = {};
    const off = livingMark(mask as never, root as never, () => text);
    expect(added.length).toBe(1);
    expect(added[0].root).toBe(root);
    expect(added[0].mark).toBe('plain');
    expect(added[0].amount()).toBe(0);
    text = true;
    expect(added[0].amount()).toBe(1);
    off();
    expect(added.length).toBe(0);
  });
});
