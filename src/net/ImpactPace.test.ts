import { describe, expect, it } from 'vitest';
import { IMPACT_PACE, impactDue, type ImpactMark } from './ImpactPace';

// The second review of 2026-12-27: a thrown body strikes on every frame of its way through what it broke into, and
// online each strike was a message to every other player: some twenty through a house, a hundred and fifty boring
// through the crowned head, each one a strike and a sweep on the guest's side too.
describe('the strikes of a thrown body, as they are sent to the other players', () => {
  it('the first is sent; the next frame\'s, a hand\'s width on, is not; one a step further on is', () => {
    expect(impactDue(null, 5, 2, 0, 10)).toBe(true);
    const last: ImpactMark = { x: 5, y: 2, z: 0, at: 10 };
    expect(impactDue(last, 5.11, 2, 0, 10 + 1 / 60)).toBe(false);
    expect(impactDue(last, 5 + IMPACT_PACE.step, 2, 0, 10 + 5 / 60)).toBe(true);
    expect(impactDue(last, 5, 2 + IMPACT_PACE.step, 0, 10 + 5 / 60)).toBe(true);
  });
  it('another blow in the same place after a pause is sent: a second body thrown at the same wall', () => {
    const last: ImpactMark = { x: 5, y: 2, z: 0, at: 10 };
    expect(impactDue(last, 5, 2, 0, 10 + IMPACT_PACE.gap * 0.5)).toBe(false);
    expect(impactDue(last, 5, 2, 0, 10 + IMPACT_PACE.gap + 0.01)).toBe(true);
  });
  it('boring six metres of stone at 60 frames a second: a dozen messages, not a hundred, and no step of the way left out', () => {
    let last: ImpactMark | null = null, sent = 0, widest = 0, frames = 0;
    const speed = 6.5;
    for (let x = 0, t = 0; x <= 6; x += speed / 60, t += 1 / 60) {
      frames++;
      if (!impactDue(last, x, 2, 0, t)) continue;
      if (last) widest = Math.max(widest, x - last.x);
      last = { x, y: 2, z: 0, at: t };
      sent++;
    }
    expect(frames).toBeGreaterThan(50);
    expect(sent).toBeLessThanOrEqual(13);
    expect(sent).toBeGreaterThanOrEqual(10);
    // (The smallest hole a body makes is 0.9 m to its rim, CarrySystem.punch: holes this far apart run into one.)
    expect(widest).toBeLessThan(0.9);
  });
  it('through a house at speed, a frame\'s flight is already a step: every strike is sent, as before', () => {
    let last: ImpactMark | null = null, sent = 0, frames = 0;
    for (let x = 0, t = 0; x <= 6; x += 31 / 60, t += 1 / 60) {
      frames++;
      if (!impactDue(last, x, 2, 0, t)) continue;
      last = { x, y: 2, z: 0, at: t };
      sent++;
    }
    expect(sent).toBe(frames);
  });
});
