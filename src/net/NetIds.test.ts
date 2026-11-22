import { describe, expect, it } from 'vitest';
import { onlineIds } from './NetIds';

describe('mob ids when a session starts (review 2026-11-22: solo summons collided with the host\'s)', () => {
  it('a guest keeps the static spawns\' ids and makes its own leftover spawns local-only', () => {
    const r = onlineIds([0, 1, 2, 500, 501, -1], 'guest', 500, 502);
    expect(r.ids).toEqual([0, 1, 2, -1, -1, -1]);
  });
  it('a host, new or taking over, numbers on past every id in use', () => {
    expect(onlineIds([0, 1, 700], 'host', 500, 510).next).toBe(701);
    expect(onlineIds([0, 1, 2], 'host', 500, 510).next).toBe(510);
    expect(onlineIds([0, 1, 700], 'host', 500, 510).ids).toEqual([0, 1, 700]);
  });
});
