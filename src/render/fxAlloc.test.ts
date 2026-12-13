import { describe, expect, it, vi } from 'vitest';

// Counts every Color and Vector3 built (directly, or by clone()) while an effect updates.
const made = vi.hoisted(() => ({ n: 0 }));
vi.mock('three', async (importOriginal) => {
  const t = await importOriginal<typeof import('three')>();
  class Color extends t.Color { constructor(...a: ConstructorParameters<typeof t.Color>) { super(...a); made.n++; } }
  class Vector3 extends t.Vector3 { constructor(...a: ConstructorParameters<typeof t.Vector3>) { super(...a); made.n++; } }
  return { ...t, Color, Vector3 };
});

import { type BufferAttribute, Vector3 } from 'three';
import { WaterFx } from './WaterFx';
import { Spray } from './Spray';
import { BlackHoleFx } from './VortexFx';

const allocs = (fn: () => void): number => { const before = made.n; fn(); return made.n - before; };

describe('effects in a frame (review R7, R8)', () => {
  it('WaterFx: drawing ribbons builds no colours or vectors per frame', () => {
    const w = new WaterFx();
    w.ribbon([new Vector3(0, 0, 0), new Vector3(3, 0, 0), new Vector3(6, 1, 2)], { width: 1, life: 2 });
    w.ribbon([new Vector3(0, 0, 0), new Vector3(0, 0, 4)], { width: 1, life: 2, upright: true });
    w.update(1 / 60);
    expect(w.verts).toBeGreaterThan(0);
    expect(allocs(() => { for (let i = 0; i < 10; i++) w.update(1 / 60); })).toBe(0);
  });

  it('WaterFx: idle (nothing to draw, nothing drawn) uploads nothing', () => {
    const w = new WaterFx();
    w.update(1 / 60);
    const g = w.mesh.geometry;
    const pos = g.getAttribute('position') as BufferAttribute, col = g.getAttribute('color') as BufferAttribute;
    const v = [pos.version, col.version];
    for (let i = 0; i < 5; i++) w.update(1 / 60);
    expect([pos.version, col.version]).toEqual(v);
    // A ribbon draws again, and once it is gone the empty frame is uploaded once, then nothing.
    w.ribbon([new Vector3(0, 0, 0), new Vector3(3, 0, 0)], { width: 1, life: 0.1 });
    w.update(1 / 60);
    expect(pos.version).toBeGreaterThan(v[0]);
  });

  it('Spray: idle (no drops left) uploads nothing', () => {
    const sp = new Spray(() => -100);
    sp.update(1 / 60);
    const grit = (sp as unknown as { grit: { instanceMatrix: { version: number } } }).grit;
    const v = grit.instanceMatrix.version;
    for (let i = 0; i < 5; i++) sp.update(1 / 60);
    expect(grit.instanceMatrix.version).toBe(v);
    sp.spurt(new Vector3(0, 5, 0), new Vector3(1, 0, 0), 3);
    sp.update(1 / 60);
    expect(grit.instanceMatrix.version).toBeGreaterThan(v);
  });

  it('BlackHoleFx: a frame builds no colours', () => {
    const b = new BlackHoleFx(0x8a3cff, 6);
    b.update(0.1, 1 / 60);
    expect(allocs(() => { for (let i = 0; i < 10; i++) b.update(0.2 + i / 60, 1 / 60); })).toBe(0);
  });
});
