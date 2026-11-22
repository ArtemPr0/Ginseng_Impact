import { describe, expect, it } from 'vitest';
import { turnOrder } from './MobTurns';

describe('mob snapshots take turns (review 2026-11-22: past 70 moving mobs, the rest were never sent)', () => {
  it('starts each message where the last one stopped, so every mob is sent within a few messages', () => {
    const seen = new Set<number>();
    let cursor = 0;
    for (let msg = 0; msg < 3; msg++) {
      const order = turnOrder(159, cursor);
      expect(order).toHaveLength(159);
      const sent = order.slice(0, 70);
      for (const i of sent) seen.add(i);
      cursor = (sent[sent.length - 1] + 1) % 159;
    }
    expect(seen.size).toBe(159);
  });
  it('is the plain order from 0 on a cursor of 0, and copes with no mobs', () => {
    expect(turnOrder(4, 0)).toEqual([0, 1, 2, 3]);
    expect(turnOrder(4, 3)).toEqual([3, 0, 1, 2]);
    expect(turnOrder(0, 5)).toEqual([]);
  });
});
