import { describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';

// The playtest of 2026-11-28: "the ink is not coming out of the octopus realistically ... it looks like it got cropped
// at the top as if it was an image". Ink comes out of his siphon, under the mantle on the side he aims, as many soft
// puffs along the jet, none spawned inside him or sunk into the floor (where the floor would cut them flat).
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, beginPath() {}, arc() {}, fill() {}, fillStyle: '', globalCompositeOperation: '' }) }) });

describe('Big Gerald\'s ink', () => {
  it('siphonAt: out of his body toward the target, low on the mantle', async () => {
    const { siphonAt } = await import('./OctoFx');
    const s = siphonAt({ x: 0, y: 10, z: 0 }, 3.9, 5, { x: 10, z: 0 });
    expect(s.x).toBeGreaterThan(2.5);
    expect(Math.abs(s.z)).toBeLessThan(1e-6);
    expect(s.y).toBeLessThan(10 + 3.9 * 0.4);
    expect(s.y).toBeGreaterThan(10);
  });

  it('jetTo: puffs along the way from the siphon to the target, near ones first, none under the floor', async () => {
    const { InkClouds } = await import('./OctoFx');
    const ink = new InkClouds();
    const from = new Vector3(0, 6, 0), to = new Vector3(10, 3, 0);
    ink.jetTo(from, to, 0.35, 0);
    const live = ink.live();
    expect(live.length).toBeGreaterThanOrEqual(30);
    for (const p of live) {
      expect(p.x).toBeGreaterThan(-0.5);
      expect(p.x).toBeLessThan(14);
      expect(p.y - p.size * 0.45).toBeGreaterThanOrEqual(-1e-6);
    }
    const near = live.filter((p) => p.x < 3), far = live.filter((p) => p.x > 7);
    expect(Math.max(...near.map((p) => p.delay))).toBeLessThan(Math.min(...far.map((p) => p.delay)) + 0.15);
    expect(Math.max(...near.map((p) => p.size))).toBeLessThan(Math.max(...far.map((p) => p.size)));
  });
});
