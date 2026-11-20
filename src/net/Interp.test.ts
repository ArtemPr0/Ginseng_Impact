import { describe, expect, it } from 'vitest';
import { INTERP_DELAY, MAX_EXTRAPOLATE, SnapBuffer, lerpAngle } from './Interp';

describe('snapshot interpolation', () => {
  it('renders a little in the past, between the two snapshots around that moment', () => {
    const b = new SnapBuffer<{ tag: string }>();
    b.push(1000, { x: 0, y: 0, z: 0, yaw: 0, data: { tag: 'a' } });
    b.push(1050, { x: 1, y: 0, z: 0, yaw: 0, data: { tag: 'b' } });
    const s = b.sample(1025 + INTERP_DELAY)!;
    expect(s.x).toBeCloseTo(0.5, 6);
    // Discrete data comes from the newer of the two.
    expect(s.data.tag).toBe('b');
  });

  it('extrapolates a short way past the last snapshot, then holds', () => {
    const b = new SnapBuffer<null>();
    b.push(0, { x: 0, y: 0, z: 0, yaw: 0, data: null });
    b.push(100, { x: 1, y: 0, z: 0, yaw: 0, data: null });
    expect(b.sample(150 + INTERP_DELAY)!.x).toBeCloseTo(1.5, 6);
    const far = b.sample(100 + MAX_EXTRAPOLATE + 5000 + INTERP_DELAY)!.x;
    expect(far).toBeCloseTo(1 + MAX_EXTRAPOLATE / 100, 6);
  });

  it('turns the short way round', () => {
    expect(lerpAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5)).toBeCloseTo(Math.PI, 6);
    const b = new SnapBuffer<null>();
    b.push(0, { x: 0, y: 0, z: 0, yaw: 3.0, data: null });
    b.push(100, { x: 0, y: 0, z: 0, yaw: -3.0, data: null });
    const y = b.sample(50 + INTERP_DELAY)!.yaw;
    expect(Math.abs(Math.abs(y) - Math.PI)).toBeLessThan(0.01);
  });

  it('ignores snapshots that arrive out of order and keeps a short history', () => {
    const b = new SnapBuffer<null>();
    for (let i = 0; i < 100; i++) b.push(i * 50, { x: i, y: 0, z: 0, yaw: 0, data: null });
    b.push(10, { x: -99, y: 0, z: 0, yaw: 0, data: null });
    expect(b.size).toBeLessThanOrEqual(32);
    expect(b.latest!.x).toBe(99);
  });

  it('teleports instead of sliding across a big jump (portals)', () => {
    const b = new SnapBuffer<null>();
    b.push(0, { x: 0, y: 0, z: 0, yaw: 0, data: null });
    b.push(50, { x: 1000, y: 0, z: 0, yaw: 0, data: null });
    expect(b.sample(10 + INTERP_DELAY)!.x).toBe(1000);
  });
});
