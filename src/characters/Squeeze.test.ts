import { describe, expect, it } from 'vitest';
import { squeezeTurns } from './Squeeze';

// The playtest of 2026-11-28: held in Big Gerald's coil the hero struggles (it was the plain air pose, hanging still).
describe('squeezeTurns: the hero wound in the coil', () => {
  it('eases in over the first moments of the hold', () => {
    const a = squeezeTurns(0), b = squeezeTurns(0.6);
    expect(Math.abs(a.lLeg) + Math.abs(a.rLeg) + Math.abs(a.rArm)).toBeLessThan(0.05);
    expect(Math.abs(b.spine)).toBeGreaterThan(0.1);
  });

  it('kicks: the legs swing against each other, and keep moving', () => {
    const samples = Array.from({ length: 40 }, (_, i) => squeezeTurns(1 + i * 0.03));
    for (const s of samples) expect(Math.sign(s.lLeg) * Math.sign(s.rLeg)).toBeLessThanOrEqual(0);
    const ls = samples.map((s) => s.lLeg);
    expect(Math.max(...ls) - Math.min(...ls)).toBeGreaterThan(0.5);
  });

  it('the free arm flails up and the other pushes down on the coil', () => {
    const samples = Array.from({ length: 40 }, (_, i) => squeezeTurns(1 + i * 0.03));
    const r = samples.map((s) => s.rArm);
    expect(Math.max(...r) - Math.min(...r)).toBeGreaterThan(0.4);
    for (const s of samples) expect(s.lArm).toBeLessThan(0);
  });
});
