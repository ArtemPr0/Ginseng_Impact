import { Matrix4, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Spray } from './Spray';

describe('Spray (review R4, round 10)', () => {
  it('a drop is stretched along its flight, not always upright', () => {
    const sp = new Spray(() => -100);
    // (Thrown sideways along +x, fast: its long axis lies near x.)
    sp.spurt(new Vector3(0, 5, 0), new Vector3(1, 0, 0), 1, 30);
    sp.update(1 / 60);
    const grit = (sp as unknown as { grit: { getMatrixAt(i: number, m: Matrix4): void } }).grit;
    const m = new Matrix4();
    grit.getMatrixAt(0, m);
    const q = new Quaternion();
    m.decompose(new Vector3(), q, new Vector3());
    const long = new Vector3(0, 1, 0).applyQuaternion(q);
    expect(Math.abs(long.x)).toBeGreaterThan(0.7);
  });
});
