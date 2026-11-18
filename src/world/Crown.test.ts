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
