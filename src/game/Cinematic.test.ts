import { describe, expect, it } from 'vitest';
import { cinematicLength, sampleCinematic, type Cinematic } from './Cinematic';

const scene: Cinematic = {
  shots: [
    { seconds: 4, from: { pos: [0, 2, 10], look: [0, 1, 0] }, to: { pos: [0, 2, 6], look: [0, 1, 0] } },
    { seconds: 6, from: { pos: [5, 3, 5], look: [0, 1, 0] }, to: { pos: [-5, 3, 5], look: [0, 1, 0] } },
  ],
  lines: [
    { at: 0.5, seconds: 3, who: 'Aldric', text: 'One.' },
    { at: 5, seconds: 4, who: 'Wren', text: 'Two.' },
  ],
};

describe('a flashback timeline (v15, "Who We Were")', () => {
  it('lasts as long as its shots', () => {
    expect(cinematicLength(scene)).toBe(10);
  });

  it('eases each shot from its start to its end, then cuts to the next', () => {
    expect(sampleCinematic(scene, 0).pos).toEqual([0, 2, 10]);
    expect(sampleCinematic(scene, 4 - 1e-6).pos[2]).toBeCloseTo(6, 3);
    const mid = sampleCinematic(scene, 2).pos[2];
    expect(mid).toBeGreaterThan(6);
    expect(mid).toBeLessThan(10);
    expect(sampleCinematic(scene, 4).pos).toEqual([5, 3, 5]);
    expect(sampleCinematic(scene, 4).shot).toBe(1);
  });

  it('shows each line only for its time, and none between them', () => {
    expect(sampleCinematic(scene, 0.2).line).toBeNull();
    expect(sampleCinematic(scene, 1).line?.text).toBe('One.');
    expect(sampleCinematic(scene, 4).line).toBeNull();
    expect(sampleCinematic(scene, 6).line?.who).toBe('Wren');
  });

  it('closes the letterbox in at the start, opens it at the end, and says when it is over', () => {
    expect(sampleCinematic(scene, 0).bars).toBe(0);
    expect(sampleCinematic(scene, 5).bars).toBe(1);
    expect(sampleCinematic(scene, 10).bars).toBe(0);
    expect(sampleCinematic(scene, 9).done).toBe(false);
    expect(sampleCinematic(scene, 10).done).toBe(true);
  });
});
