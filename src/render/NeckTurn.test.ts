import { MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { patchNeckTurn } from './Materials';

describe('patchNeckTurn (review R1, round 10)', () => {
  const opts = (pivot: [number, number]) => ({ pivot, z0: 0.2, z1: 0.6, yMin: 0.4, xCenter: 0, xHalf: 0.3, turn: { value: 0 } });
  it('two necks with different pivots never share a compiled program (the Vale and the Lean dragons)', () => {
    const a = new MeshStandardMaterial(), b = new MeshStandardMaterial();
    patchNeckTurn(a, opts([0, 0.5]));
    patchNeckTurn(b, opts([0, 1.2]));
    expect(a.customProgramCacheKey()).not.toBe(b.customProgramCacheKey());
  });
  it('the same neck twice does (one program for every copy of one dragon)', () => {
    const a = new MeshStandardMaterial(), b = new MeshStandardMaterial();
    patchNeckTurn(a, opts([0, 0.5]));
    patchNeckTurn(b, opts([0, 0.5]));
    expect(a.customProgramCacheKey()).toBe(b.customProgramCacheKey());
  });
});
