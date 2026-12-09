import { describe, expect, it } from 'vitest';
import { LEAN_QUARTER } from '../data/world';
import { BRANCH, branchSippers, branchTop } from './LeanBranch';

describe('the lean sippers on the giant branch (lastchnk, Df0UF94x5FU 3-9 s)', () => {
  it('a giant tree at the street\'s south end, its branch reaching out high over Bucket Street', () => {
    const [x0, x1, z0, z1] = LEAN_QUARTER.street;
    const tip = { x: BRANCH.tree.x, z: BRANCH.tree.z - BRANCH.length };
    expect(tip.x).toBeGreaterThan(x0); expect(tip.x).toBeLessThan(x1);
    expect(tip.z).toBeGreaterThan(z0); expect(tip.z).toBeLessThan(z1);
    expect(branchTop() - BRANCH.ground).toBeGreaterThan(7);
  });
  it('goblins in gold chains and skeletons sip along it, with the violet wireframe figure among them, all on the branch', () => {
    const s = branchSippers();
    expect(s.filter((p) => p.id === 'goblin').length).toBeGreaterThanOrEqual(3);
    expect(s.filter((p) => /^skeleton/.test(p.id)).length).toBeGreaterThanOrEqual(2);
    expect(s.filter((p) => p.wire).length).toBe(1);
    for (const p of s) {
      expect(Math.abs(p.x - BRANCH.tree.x)).toBeLessThan(BRANCH.half + 0.05);
      expect(p.z).toBeLessThan(BRANCH.tree.z - BRANCH.trunk);
      expect(p.z).toBeGreaterThan(BRANCH.tree.z - BRANCH.length + 1);
      // (On the bark: above the branch's underside, no higher than its crown.)
      expect(p.y).toBeGreaterThan(BRANCH.ground + BRANCH.under);
      expect(p.y).toBeLessThan(BRANCH.ground + BRANCH.under + BRANCH.thick + 0.2);
    }
    // (Nobody sits in anybody's lap.)
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) expect(Math.hypot(s[i].x - s[j].x, s[i].z - s[j].z)).toBeGreaterThan(0.9);
  });
});
