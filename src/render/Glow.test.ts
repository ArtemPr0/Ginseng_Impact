import { AdditiveBlending, type Mesh, type MeshBasicMaterial } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';

beforeAll(() => {
  // (A canvas that draws nothing: the tests run in node.)
  const ctx = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, fillStyle: '' };
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});

describe('groundGlow: a warm pool of light laid on a floor that point lights do not reach', () => {
  it('lies flat at the given height, additive, never writing depth, 2r across', async () => {
    const { groundGlow } = await import('./Glow');
    const g = groundGlow(0xff8a3a, 5, 0.4) as Mesh;
    g.position.set(3, 0.03, -2);
    expect(g.rotation.x).toBeCloseTo(-Math.PI / 2, 6);
    const m = g.material as MeshBasicMaterial;
    expect(m.blending).toBe(AdditiveBlending);
    expect(m.depthWrite).toBe(false);
    expect(m.transparent).toBe(true);
    expect(m.opacity).toBeCloseTo(0.4, 6);
    expect(m.color.getHex()).toBe(0xff8a3a);
    g.geometry.computeBoundingBox();
    const b = g.geometry.boundingBox!;
    expect(b.max.x - b.min.x).toBeCloseTo(10, 6);
  });
});
