import { describe, expect, it } from 'vitest';
import { edgeArrow } from './edgeArrow';

describe('edgeArrow: where a friend off screen is pointed to (co-op pass 2026-11-20)', () => {
  it('on screen: right where they are, no arrow', () => {
    expect(edgeArrow(0.2, -0.1, false, 1000, 500, 40)).toMatchObject({ x: 600, y: 275, edge: false });
  });

  it('off the right side: held at the right edge, pointing right', () => {
    const a = edgeArrow(3, 0, false, 1000, 500, 40);
    expect(a.edge).toBe(true);
    expect(a.x).toBeCloseTo(960);
    expect(a.y).toBeCloseTo(250);
    expect(a.angle).toBeCloseTo(0);
  });

  it('behind the camera: flipped, so the arrow points the way to turn', () => {
    // (Projected behind, a point to the camera's left lands on the right: it must show on the left.)
    const a = edgeArrow(0.5, 0.2, true, 1000, 500, 40);
    expect(a.edge).toBe(true);
    expect(a.x).toBeLessThan(500);
    expect(a.y).toBeGreaterThan(250);
  });

  it('stays inside the margin at a corner', () => {
    const a = edgeArrow(-9, 9, false, 1000, 500, 40);
    expect(a.x).toBeGreaterThanOrEqual(40);
    expect(a.y).toBeGreaterThanOrEqual(40);
    expect(a.x).toBeLessThanOrEqual(960);
    expect(a.y).toBeLessThanOrEqual(460);
  });
});
