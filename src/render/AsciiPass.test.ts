import { describe, expect, it } from 'vitest';
import { ASCII_RAMP, matrixState, rampIndex, tearOffset } from './AsciiPass';

describe('the glyph ramp', () => {
  it('dark is a space, the brightest the densest glyph, and the ramp only gets denser', () => {
    expect(ASCII_RAMP[0]).toBe(' ');
    expect(rampIndex(0)).toBe(0);
    expect(rampIndex(1)).toBe(ASCII_RAMP.length - 1);
    let last = 0;
    for (let l = 0; l <= 1.0001; l += 0.01) { const i = rampIndex(l); expect(i).toBeGreaterThanOrEqual(last); last = i; }
  });

  it('a night scene still reads: a dim surface (luminance 0.08) is a glyph, not blank', () => {
    expect(rampIndex(0.08)).toBeGreaterThan(0);
  });

  it('out-of-range light is clamped', () => {
    expect(rampIndex(-1)).toBe(0);
    expect(rampIndex(7)).toBe(ASCII_RAMP.length - 1);
  });
});

describe('the glitch tear', () => {
  it('is nothing at rest and shifts whole rows sideways while tearing', () => {
    expect(tearOffset(0.3, 1.2, 0)).toBe(0);
    const rows = Array.from({ length: 40 }, (_, i) => tearOffset(i / 40, 1.2, 1));
    expect(rows.some((r) => Math.abs(r) > 0.01)).toBe(true);
    // A band shifts together: neighbouring rows inside a band share the offset.
    expect(tearOffset(0.5001, 1.2, 1)).toBeCloseTo(tearOffset(0.5002, 1.2, 1), 6);
  });
});

describe('Matrix vision (DgDis3ozpku)', () => {
  it('tears in, holds green, tears out, then is gone', () => {
    const at = (t: number) => matrixState(t, 10, 13);
    expect(at(9.9)).toEqual({ green: 0, tear: 0, ascii: 0 });
    // The first moments: the tear, the world turning to text and green.
    expect(at(10.1).tear).toBeGreaterThan(0.5);
    // The middle: all green text, no tear.
    expect(at(11.5)).toEqual({ green: 1, tear: 0, ascii: 1 });
    // The end: it tears back out.
    expect(at(12.9).tear).toBeGreaterThan(0.5);
    expect(at(13.2)).toEqual({ green: 0, tear: 0, ascii: 0 });
  });
});
