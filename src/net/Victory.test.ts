import { describe, expect, it } from 'vitest';
import { Victory, VICTORY_LEN } from './Victory';

describe('the victory cinematic (playtest 2026-11-20)', () => {
  it('runs its phases in order: the swoop in, the cheer, the dance, then the podium', () => {
    const v = new Victory({ x: 10, y: 2, z: -4 }, 0.5, 'knight');
    expect(v.phase).toBe('swoop');
    expect(v.emote).toBe(null);
    v.update(1.2);
    expect(v.emote).toBe('cheer');
    v.update(2.4);
    expect(v.emote).toBe('dance');
    expect(v.done).toBe(false);
    v.update(VICTORY_LEN);
    expect(v.done).toBe(true);
  });

  it('circles the winner at a steady distance, looking at their chest', () => {
    const at = { x: 10, y: 2, z: -4 };
    const v = new Victory(at, 0, 'archer');
    v.update(0.9);
    const dists: number[] = [];
    for (let i = 0; i < 20; i++) {
      v.update(0.2);
      const c = v.camera();
      dists.push(Math.hypot(c.pos.x - at.x, c.pos.z - at.z));
      expect(c.look.y).toBeCloseTo(at.y + 1.3, 1);
      expect(c.pos.y).toBeGreaterThan(at.y);
    }
    expect(Math.max(...dists) - Math.min(...dists)).toBeLessThan(0.05);
  });

  it('Orlan has no clips: he rises and floats instead of an emote', () => {
    const v = new Victory({ x: 0, y: 0, z: 0 }, 0, 'wizard');
    v.update(2);
    expect(v.emote).toBe(null);
    expect(v.lift).toBeGreaterThan(0.3);
  });
});
