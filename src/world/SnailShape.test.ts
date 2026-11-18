import { describe, expect, it } from 'vitest';
import { HeightWorld } from './Colliders';
import { placeSnail, snailSolid } from './SnailShape';

/**
 * The moon-shell snail's surface over its own frame (moon-shell-colossus.glb, head toward +z, measured 2026-11-18 as
 * the highest vertex in each 1 m cell, metres over its root): [x, z, top]. Off the shell nothing stands.
 */
const MEASURED: Array<[number, number, number]> = [
  [0, -1, 8.9], [0, 0, 8.8], [-1, -2, 8.8], [2, -1, 8.4], [-2, 1, 8.4], [3, -1, 7.3], [-3, 0, 6.9], [4, 0, 5.9],
  [-4, -2, 6.2], [0, 2, 7.8], [0, 3, 7.1], [0, -5, 7.8], [0, -6, 5.7], [2, -5, 7.1], [-3, 2, 4.7], [3, 3, 0.2],
  [-3, 3, 0.1], [-4, -4, 4], [3, -4, 6.7], [-1, 4, 4.9], [0, 6, 3.7], [-2, 6, 1.1], [2, 6, 1.1], [0, 8, 3.2],
  [2, 8, 4.8], [-1, -7, 0.6],
];
const EMPTY: Array<[number, number]> = [[4, 3.5], [-4, 3.5], [4, -6.5], [-4, -6.5], [5, -1], [-5, -1], [3.5, 7], [-3.5, 7]];

/** The snail at the origin facing +z (root y 0): what stands at (x, z) over the ground (-Infinity where nothing does). */
function snailTopAt(x: number, z: number, at = { x: 0, y: 0, z: 0, ry: 0 }): number {
  const w = new HeightWorld({ heightAt: () => -100 });
  const f = snailSolid()!;
  w.moving.push(f);
  placeSnail(f, at.x, at.y, at.z, at.ry);
  const s = Math.sin(at.ry), c = Math.cos(at.ry);
  const h = w.heightAt(at.x + x * c + z * s, at.z - x * s + z * c);
  return h <= -100 ? -Infinity : h - at.y;
}

describe('the moon-shell snail is solid in its own shape (playtest 2026-11-18, third round: wall blocks hung in the air by it)', () => {
  it('nowhere does its collision stand above its shell or head (a box over a dome left pieces resting on thin air)', () => {
    for (const [x, z, top] of MEASURED) expect(snailTopAt(x, z), `at ${x},${z}`).toBeLessThanOrEqual(top + 0.2);
    for (const [x, z] of EMPTY) expect(snailTopAt(x, z), `at ${x},${z}`).toBe(-Infinity);
  });
  it('still solid where it is: the dome is no more than a step under its shell, so the hero stands on it', () => {
    for (const [x, z, top] of MEASURED) if (top > 5.5 && Math.abs(x) <= 3 && z >= -5 && z <= 2) expect(snailTopAt(x, z), `at ${x},${z}`).toBeGreaterThan(top - 1.4);
  });
  it('the shape goes where it crawls, turned with it', () => {
    const at = { x: 88, y: 1.2, z: -110, ry: 1.1 };
    expect(snailTopAt(0, -1, at)).toBeGreaterThan(7.5);
    expect(snailTopAt(4, 3.5, at)).toBe(-Infinity);
    expect(snailTopAt(0, 8, at)).toBeLessThanOrEqual(3.25);
  });
});
