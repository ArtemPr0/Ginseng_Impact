import { describe, expect, it } from 'vitest';
import { claimsRoom, heirOf, MIGRATE_FOR, retryDelay } from './Migration';
import { LoopbackHub } from './Transport';
import { Session } from './Session';

describe('host migration (the playtest of 2026-11-21: the host left and nobody could get back in under the code)', () => {
  it('the friend with the lowest slot left takes over the room', () => {
    expect(heirOf([{ slot: 0 }, { slot: 2 }, { slot: 1 }, { slot: 3 }])).toBe(1);
    expect(heirOf([{ slot: 0 }, { slot: 3 }])).toBe(3);
    expect(heirOf([{ slot: 0 }])).toBe(-1);
  });
  it('retries back off and give up after a minute', () => {
    expect(retryDelay(0)).toBe(1000);
    expect(retryDelay(1)).toBe(2000);
    expect(retryDelay(5)).toBe(8000);
    expect(MIGRATE_FOR).toBe(60_000);
  });
  it('over the wire: the heir hosts under the same id, the others and the one who left all get back in', () => {
    const hub = new LoopbackHub({ latency: 40 });
    const now = () => hub.now;
    const me = (name: string, id: string) => ({ name, hero: 0, rank: 1, id });
    const host = new Session({ transport: hub.listen('ROOM'), role: 'host', ver: 'v', me: me('Host', 'h'), now });
    const a = new Session({ transport: hub.connect('A', 'ROOM'), role: 'guest', host: 'ROOM', ver: 'v', me: me('Musa', 'a'), now });
    const b = new Session({ transport: hub.connect('B', 'ROOM'), role: 'guest', host: 'ROOM', ver: 'v', me: me('Lee', 'b'), now });
    const all = [host, a, b];
    const run = (ms = 600) => { for (let t = 0; t < ms; t += 20) { hub.advance(20); for (const s of all) s.tick(); } };
    run();
    host.setMode('coop'); host.start(); run();
    const roster = a.members.map((m) => ({ slot: m.slot }));
    host.leave(); run();
    expect(a.endReason).toBe('host-left');
    expect(heirOf(roster)).toBe(a.slot);
    const a2 = new Session({ transport: hub.listen('ROOM'), role: 'host', ver: 'v', me: me('Musa', 'a'), now });
    const b2 = new Session({ transport: hub.connect('B2', 'ROOM'), role: 'guest', host: 'ROOM', ver: 'v', me: me('Lee', 'b'), now });
    all.push(a2, b2); run();
    a2.setMode('coop'); a2.start(); run();
    const back = new Session({ transport: hub.connect('H2', 'ROOM'), role: 'guest', host: 'ROOM', ver: 'v', me: me('Host', 'h'), now });
    all.push(back); run();
    expect(a2.members.map((m) => m.name)).toEqual(['Musa', 'Lee', 'Host']);
    expect(b2.phase).toBe('playing');
    expect(back.phase).toBe('playing');
  });
});

describe('the heir also dials (the review of 2026-11-21: a live host that dropped it kept the room id)', () => {
  it('claims the room first, then dials it, turn about: whichever answers decides', () => {
    expect([0, 1, 2, 3].map((n) => claimsRoom(true, n))).toEqual([true, false, true, false]);
    expect([0, 1, 2].map((n) => claimsRoom(false, n))).toEqual([false, false, false]);
  });
});
