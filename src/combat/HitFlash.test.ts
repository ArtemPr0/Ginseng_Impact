import { describe, expect, it } from 'vitest';
import { hitFlash } from './Enemy';

describe('hitFlash: a hit flashes a body, but a pale one (bone) never blooms to a white blot (playtest 2026-11-18)', () => {
  it('a dark body flashes fully', () => {
    expect(hitFlash({ r: 0.1, g: 0.1, b: 0.12 })).toBeCloseTo(1.4, 5);
  });
  it('bone white flashes softly, under a third of that', () => {
    expect(hitFlash({ r: 0.85, g: 0.8, b: 0.7 })).toBeLessThan(0.45);
  });
  it('in between, it eases', () => {
    const mid = hitFlash({ r: 0.4, g: 0.4, b: 0.4 });
    expect(mid).toBeLessThan(1.4);
    expect(mid).toBeGreaterThan(0.4);
  });
});
