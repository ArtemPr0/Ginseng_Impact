import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { turnBack } from './Deflect';

const shot = (x: number, z: number, vx: number, vz: number, owner: 'enemy' | 'player' = 'enemy') =>
  ({ pos: new Vector3(x, 1, z), vel: new Vector3(vx, 0, vz), owner, hit: new Set<number>([7]) });

describe("Wren's whirlwind turns shots back (DfqmKWQt6sl: it deflects the fireballs)", () => {
  it('an enemy shot inside the wind is thrown back out the way it came, at its own speed, now his', () => {
    const s = shot(0, -2, 0, 9);
    expect(turnBack([s], { x: 0, y: 1, z: 0 }, 3)).toBe(1);
    expect(s.owner).toBe('player');
    expect(s.vel.z).toBeLessThan(0);
    expect(s.vel.length()).toBeCloseTo(9, 5);
    // (A fresh shot: what it met before counts for nothing now.)
    expect(s.hit.size).toBe(0);
  });
  it('leaves his own shots, and enemy shots outside the wind, alone', () => {
    const mine = shot(0, -1, 0, 9, 'player'), out = shot(0, -6, 0, 9);
    expect(turnBack([mine, out], { x: 0, y: 1, z: 0 }, 3)).toBe(0);
    expect(mine.vel.z).toBe(9);
    expect(out.owner).toBe('enemy');
  });
  it('a shot falling on him from above is thrown up and away, never down into him', () => {
    const s = { pos: new Vector3(0.2, 3, 0), vel: new Vector3(0, -12, 0), owner: 'enemy' as const, hit: new Set<number>() };
    turnBack([s], { x: 0, y: 1, z: 0 }, 3);
    expect(s.vel.y).toBeGreaterThan(0);
  });
});
