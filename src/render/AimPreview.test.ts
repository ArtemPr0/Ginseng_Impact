import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { AimPreview } from './AimPreview';
import { aimShape } from '../combat/Aim';

const view = (id: string, extra = {}) => ({
  shape: aimShape(id, 4), from: new Vector3(0, 1.5, 0), to: new Vector3(0, 0, 15), dir: { x: 0, z: 1 }, color: 0xff7a1a, far: false, ...extra,
});

describe('AimPreview draws every shape it is given', () => {
  for (const id of ['fireball', 'starfall', 'fire-tornado', 'gale-shot', 'wrecking-charge', 'stone-wall', 'black-hole']) {
    it(id, () => {
      const p = new AimPreview(() => 0);
      p.show(view(id), 0.016);
      expect(p.group.visible).toBe(true);
      expect(p.count).toBeGreaterThan(12);
    });
  }
  it('the arc rises over the middle of the flight', () => {
    const p = new AimPreview(() => 0);
    p.show(view('fireball'), 0.016);
    const pos = (p.group.children[0] as unknown as { geometry: { attributes: { position: { array: Float32Array } } } }).geometry.attributes.position.array;
    let top = 0;
    for (let i = 1; i < p.count * 3; i += 3) top = Math.max(top, pos[i]);
    expect(top).toBeGreaterThan(2.5);
  });
  it('nothing for a spell with no aim (Blood Moon)', () => {
    const p = new AimPreview(() => 0);
    p.show(view('blood-moon'), 0.016);
    expect(p.group.visible).toBe(false);
  });
});

describe('AimPreview: the second page', () => {
  it('a ring round the hero is drawn round him, not at the crosshair', () => {
    const p = new AimPreview(() => 0);
    p.show(view('stone-ring', { shape: aimShape('stone-ring', 4.5) }), 0.016);
    const pos = (p.group.children[0] as unknown as { geometry: { attributes: { position: { array: Float32Array } } } }).geometry.attributes.position.array;
    let far = 0;
    for (let i = 0; i < p.count * 3; i += 3) far = Math.max(far, Math.hypot(pos[i], pos[i + 2]));
    expect(far).toBeLessThan(5);
  });
  it('a wall before him stands ahead of him', () => {
    const p = new AimPreview(() => 0);
    p.show(view('earth-wall', { shape: aimShape('earth-wall') }), 0.016);
    const pos = (p.group.children[0] as unknown as { geometry: { attributes: { position: { array: Float32Array } } } }).geometry.attributes.position.array;
    let z = 0;
    for (let i = 0; i < p.count * 3; i += 3) z = Math.max(z, pos[i + 2]);
    expect(z).toBeLessThan(4);
    expect(z).toBeGreaterThan(1.5);
  });
});

describe('AimPreview: a lane of fixed length (round 11)', () => {
  /** The farthest the drawing reaches along +z. */
  const reach = (p: AimPreview) => {
    const pos = (p.group.children[0] as unknown as { geometry: { attributes: { position: { array: Float32Array } } } }).geometry.attributes.position.array;
    let z = 0;
    for (let i = 0; i < p.count * 3; i += 3) z = Math.max(z, pos[i + 2]);
    return z;
  };
  it('a spell that always runs its whole lane is drawn to its end, however near it is aimed', () => {
    for (const [id, r, len] of [['worldbreak', 6, 26], ['convergence', 4, 60]] as const) {
      const p = new AimPreview(() => 0);
      p.show(view(id, { shape: aimShape(id, r), to: new Vector3(0, 0, 5) }), 0.016);
      expect(reach(p)).toBeGreaterThan(len - 0.5);
      expect(reach(p)).toBeLessThan(len + 0.5);
    }
  });
  it('any other lane still stops at the crosshair', () => {
    const p = new AimPreview(() => 0);
    p.show(view('hollow', { shape: aimShape('hollow', 1.7), to: new Vector3(0, 0, 5) }), 0.016);
    expect(reach(p)).toBeLessThan(6);
  });
  it('and it is never dimmed as out of range: aimed at the horizon it still runs its lane', () => {
    const red = (id: string, r: number, far: boolean) => {
      const p = new AimPreview(() => 0);
      p.show(view(id, { shape: aimShape(id, r), far }), 0.016);
      return (p.group.children[0] as unknown as { material: { color: { r: number } } }).material.color.r;
    };
    expect(red('worldbreak', 6, true)).toBeCloseTo(red('worldbreak', 6, false), 6);
    expect(red('hollow', 1.7, true)).toBeLessThan(red('hollow', 1.7, false) * 0.6);
  });
  it('and its long sides lie on the ground between their ends: over a rise in the middle, not through it', () => {
    // A bank 3 m high across the lane from 20 m to 30 m out; level ground at both ends of every side.
    const bank = (_x: number, z: number) => (z > 20 && z < 30 ? 3 : 0);
    const top = (id: string, r: number) => {
      const p = new AimPreview(bank);
      p.show(view(id, { shape: aimShape(id, r), to: new Vector3(0, 0, 5) }), 0.016);
      const pos = (p.group.children[0] as unknown as { geometry: { attributes: { position: { array: Float32Array } } } }).geometry.attributes.position.array;
      // (Its sides only, out at the lane's half width: not the arrows that run up its middle.)
      let y = 0;
      for (let i = 0; i < p.count * 3; i += 3) if (Math.abs(pos[i]) > r - 0.5) y = Math.max(y, pos[i + 1]);
      expect(p.count).toBeLessThan(2000);
      return y;
    };
    expect(top('convergence', 4)).toBeGreaterThan(2.9);
    // (An older lane is drawn as it was: one straight strip a side.)
    const p = new AimPreview(() => 0);
    p.show(view('hollow', { shape: aimShape('hollow', 1.7), to: new Vector3(0, 0, 38) }), 0.016);
    expect(p.count).toBe(3 * 6 + 4 * 12);
  });
});
