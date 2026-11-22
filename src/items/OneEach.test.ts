import { describe, expect, it } from 'vitest';
import { ITEMS, leftForFriends } from './Items';

describe('one each (4-player playtest 2026-11-22: the host walked over two of the four crowns Sir Bonesworth dropped)', () => {
  it('in a session, a second crown is left on the floor for a friend; alone, or the first one, it is taken', () => {
    const crown = ITEMS['bonesworth-crown'];
    expect(leftForFriends(crown, 1, true)).toBe(true);
    expect(leftForFriends(crown, 0, true)).toBe(false);
    expect(leftForFriends(crown, 1, false)).toBe(false);
  });
  it('everyday loot is never left', () => {
    expect(leftForFriends(ITEMS['wood'], 40, true)).toBe(false);
  });
});

describe('one each, while asking (review 2026-11-22: a guest walking onto the pile asked for all four at once)', () => {
  it('counts the copies already asked for as held', async () => {
    const { askingFor } = await import('../combat/Loot');
    const pile = [
      { pending: 0.4, drop: { kind: 'item', itemId: 'bonesworth-crown', count: 1 } },
      { pending: 0, drop: { kind: 'item', itemId: 'bonesworth-crown', count: 1 } },
      { pending: 0.4, drop: { kind: 'item', itemId: 'wood', count: 1 } },
    ];
    expect(askingFor(pile as never, 'bonesworth-crown')).toBe(1);
  });
});
