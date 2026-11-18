import { describe, expect, it } from 'vitest';
import { ENEMY_DEFS } from './enemies';

/** Effective health: what it takes to kill it through its defence (Combat.computeDamage: × 100 / (100 + def)). */
const ehp = (id: keyof typeof ENEMY_DEFS) => ENEMY_DEFS[id].maxHp * (100 + ENEMY_DEFS[id].def) / 100;

describe('The Grave Cyclops can be beaten by a low-level party (playtest 2026-11-18: "this boss is invincible")', () => {
  it("its effective health is in line with the early bosses, not the Hollow King's", () => {
    expect(ehp('cyclops-lord')).toBeLessThanOrEqual(7000);
  });
});
