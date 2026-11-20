import { describe, expect, it } from 'vitest';
import { Clock } from './Clock';

describe('the host clock estimate', () => {
  it('finds the offset from ping/pong samples, trusting the quickest round trips', () => {
    const clock = new Clock();
    const offset = 5000; // host time = local + 5000
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 20; i++) {
      const sent = i * 1000;
      const up = 20 + rnd() * 60, down = 20 + rnd() * 60;
      const hostTime = sent + up + offset;
      clock.sample(sent, hostTime, sent + up + down);
    }
    expect(Math.abs(clock.offset - offset)).toBeLessThan(35);
    expect(clock.rtt).toBeGreaterThan(40);
    expect(clock.rtt).toBeLessThan(160);
    expect(clock.hostNow(100)).toBeCloseTo(100 + clock.offset, 6);
  });

  it('is exact before any sample (the host itself)', () => {
    const c = new Clock();
    expect(c.offset).toBe(0);
    expect(c.hostNow(42)).toBe(42);
  });
});
