import { describe, expect, it } from 'vitest';
import { FALL_RECOVER, needsRecover } from './FallRecover';

const ABYSS = -30;

describe('needsRecover: the fog sets you back only over the void (the playtest of 2026-11-21)', () => {
  it('a long drop off a mountain onto the land below is a fall, not a recovery', () => {
    expect(needsRecover({ y: 40, mode: 'air', under: 2, safeY: 90, abyss: ABYSS })).toBe(false);
    expect(needsRecover({ y: 3, mode: 'air', under: 2, safeY: 90, abyss: ABYSS })).toBe(false);
  });
  it('falling into the void past the drop sets you back', () => {
    expect(needsRecover({ y: 10 - FALL_RECOVER - 1, mode: 'air', under: -200, safeY: 10, abyss: ABYSS })).toBe(true);
  });
  it('not before the drop is long enough (a hop over a gap)', () => {
    expect(needsRecover({ y: 10 - FALL_RECOVER + 1, mode: 'air', under: -200, safeY: 10, abyss: ABYSS })).toBe(false);
  });
  it('never while flying over the void', () => {
    expect(needsRecover({ y: -10, mode: 'fly', under: -200, safeY: 30, abyss: ABYSS })).toBe(false);
  });
  it('always once under the abyss line, flying or not', () => {
    expect(needsRecover({ y: ABYSS - 1, mode: 'fly', under: -200, safeY: ABYSS + 5, abyss: ABYSS })).toBe(true);
  });
});
