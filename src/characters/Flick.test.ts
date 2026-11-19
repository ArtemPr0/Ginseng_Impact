import { describe, expect, it } from 'vitest';
import { FLICK, flickSpill, flickWeight } from './Flick';

describe('Sir Aldric\'s cup-hand flick when he throws his wall (playtest 2026-11-19)', () => {
  it('starts and ends at rest', () => {
    expect(flickWeight(0)).toBe(0);
    expect(flickWeight(FLICK.seconds)).toBe(0);
    expect(flickWeight(FLICK.seconds + 1)).toBe(0);
    expect(flickWeight(-0.1)).toBe(0);
  });
  it('reaches its full reach and holds it a moment', () => {
    expect(flickWeight(FLICK.out)).toBeCloseTo(1, 5);
    expect(flickWeight((FLICK.out + FLICK.hold) / 2)).toBeCloseTo(1, 5);
  });
  it('is smooth: no jump between frames at 60 fps', () => {
    let last = 0;
    for (let t = 0; t <= FLICK.seconds; t += 1 / 60) {
      const w = flickWeight(t);
      expect(Math.abs(w - last)).toBeLessThan(0.12);
      expect(w).toBeGreaterThanOrEqual(0);
      expect(w).toBeLessThanOrEqual(1);
      last = w;
    }
  });
  it('is a small, quick gesture: out in under a third of a second, back within a second', () => {
    expect(FLICK.out).toBeLessThanOrEqual(0.35);
    expect(FLICK.seconds).toBeLessThanOrEqual(1.1);
    // A hand's breadth or two toward the throw (metres the hand travels), lifted a touch: not a punch, not a twitch.
    expect(FLICK.reach).toBeGreaterThanOrEqual(0.15);
    expect(FLICK.reach).toBeLessThanOrEqual(0.3);
    expect(FLICK.lift).toBeGreaterThanOrEqual(0);
    expect(FLICK.lift).toBeLessThanOrEqual(0.1);
  });
  it('spills a little: a few drops as the hand snaps out, none at rest', () => {
    let drops = 0;
    for (let t = 0; t <= FLICK.seconds; t += 1 / 60) drops += flickSpill(t, t + 1 / 60);
    expect(drops).toBeGreaterThanOrEqual(4);
    expect(drops).toBeLessThanOrEqual(12);
    expect(flickSpill(FLICK.seconds, FLICK.seconds + 0.5)).toBe(0);
    expect(flickSpill(-1, 0)).toBe(0);
  });
});
