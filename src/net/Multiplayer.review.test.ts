import { describe, expect, it } from 'vitest';
import { Multiplayer } from './Multiplayer';

const deep: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : deep), apply: () => deep });
function self<T extends object>(props: T): T & Record<string, any> {
  return new Proxy(props, { get: (t, k) => (k in t ? (t as any)[k] : deep), set: (t, k, v) => { (t as any)[k] = v; return true; } }) as T & Record<string, any>;
}

describe('Multiplayer.update (review N1, round 10)', () => {
  it('a step that ends the session (the host gone) ends the frame quietly: nothing reads the dead session', () => {
    const s: any = self({ bots: [], hub: null, session: { phase: 'live', slot: 0 }, stepVictory: () => {}, watchNext: () => {} });
    s.net = { update: () => { s.session = null; s.net = null; } };
    expect(() => (Multiplayer.prototype as any).update.call(s, 1 / 60, { locked: true, reviveHeld: false, tabHeld: false, enter: false, join: false })).not.toThrow();
  });
});
