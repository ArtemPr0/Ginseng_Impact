import { describe, it, expect } from 'vitest';
import { LOOKS, frameLook } from './Renderer';

describe('frameLook: the grade of this frame, a spell or Cleave over the place', () => {
  it('is the place own look when nothing is cast', () => {
    expect(frameLook(LOOKS.island, null)).toBe(LOOKS.island);
    expect(frameLook(LOOKS.ascii, null)).toBe(LOOKS.ascii);
  });

  it('is the spell look, as it is, in a place that is not text', () => {
    expect(frameLook(LOOKS.island, LOOKS.violet)).toBe(LOOKS.violet);
    expect(frameLook(LOOKS.island, LOOKS.cleave)).toBe(LOOKS.cleave);
  });

  it('keeps the Glyph Gorge written while a spell grades it (Convergence there drew the world plainly for a second)', () => {
    for (const spell of [LOOKS.violet, LOOKS.crimson, LOOKS.cleave]) {
      const l = frameLook(LOOKS.ascii, spell);
      expect(l.ascii).toBe(1);
      // The rest is the spell's: its tint, its bloom, its rate.
      expect(l.tint).toEqual(spell.tint);
      expect(l.bloom).toBe(spell.bloom);
      expect(l.saturation).toBe(spell.saturation);
      expect(l.rate).toBe(spell.rate);
    }
  });

  it('hands back the same object frame after frame (the loop asks every frame)', () => {
    expect(frameLook(LOOKS.ascii, LOOKS.violet)).toBe(frameLook(LOOKS.ascii, LOOKS.violet));
    // ...and never changes the spell's own look.
    expect(LOOKS.violet.ascii).toBeUndefined();
  });
});
