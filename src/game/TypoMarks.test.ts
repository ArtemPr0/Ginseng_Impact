import { describe, expect, it } from 'vitest';
import { Group } from 'three';
import { PlainMask } from '../render/PlainMask';
import { TypoMarks } from './TypoMarks';

// The playtest of 2026-12-26, the third: "this zombie scene isn't very clear that they are zombies". In the text
// world a typo was whatever its glyphs made of the night's dim light on it. Each is marked in the mask now, and the
// pass draws a marked body's glyphs in the infected's green, bright.
const mob = (kind: string) => ({ def: { kind, flammable: true }, alive: true, object: new Group(), aura: null as { element: string } | null });

describe('the typos are marked in the text world', () => {
  it('every living typo is in the mask as a typo, once; nothing else is', () => {
    const mask = new PlainMask(), marks = new TypoMarks(mask);
    const a = mob('typo'), b = mob('typo-red'), c = mob('beast');
    marks.sync([a, b, c]);
    expect(mask.entries.map((e) => e.root)).toEqual([a.object, b.object]);
    expect(mask.entries.every((e) => e.mark === 'typo')).toBe(true);
    // (And says how many are about: while any is, the text world stays drained. main.ts)
    expect(marks.sync([a, b, c])).toBe(2);
    expect(mask.entries.length).toBe(2);
    a.alive = false; b.alive = false;
    expect(marks.sync([a, b, c])).toBe(0);
  });
  it('one that has died or is gone is taken off; one alight is its fire\'s colour, not green', () => {
    const mask = new PlainMask(), marks = new TypoMarks(mask);
    const a = mob('typo'), b = mob('typo-teal'), c = mob('typo-gold');
    marks.sync([a, b, c]);
    a.alive = false;
    marks.sync([a, c]);
    expect(mask.entries.map((e) => e.root)).toEqual([c.object]);
    expect(mask.entries[0].amount()).toBe(1);
    c.aura = { element: 'blood' };
    expect(mask.entries[0].amount()).toBe(0);
    marks.sync([]);
    expect(mask.entries.length).toBe(0);
  });
});
