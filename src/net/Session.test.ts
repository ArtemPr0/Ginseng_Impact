import { describe, expect, it } from 'vitest';
import { LoopbackHub, type LoopbackTransport } from './Transport';
import { SILENT_FOR, Session, type SessionOpts } from './Session';

function rig(n: number, ver = 'v1') {
  const hub = new LoopbackHub({ latency: 40 });
  const now = () => hub.now;
  const host = new Session({ transport: hub.listen('H'), role: 'host', ver, me: { name: 'Host', hero: 0, rank: 3 }, now });
  const guests: Session[] = [];
  for (let i = 0; i < n; i++) {
    const o: SessionOpts = { transport: hub.connect(`G${i}`, 'H'), role: 'guest', host: 'H', ver, me: { name: `G${i}`, hero: i % 3, rank: 1 }, now };
    guests.push(new Session(o));
  }
  const run = (ms = 400) => { for (let t = 0; t < ms; t += 20) { hub.advance(20); host.tick(); for (const g of guests) g.tick(); } };
  return { hub, host, guests, run, now };
}

describe('a multiplayer session', () => {
  it('lets three friends into the host\'s lobby, each with a slot and a colour, everyone seeing the same roster', () => {
    const { host, guests, run } = rig(3);
    run();
    expect(host.phase).toBe('lobby');
    expect(host.members.map((m) => m.slot)).toEqual([0, 1, 2, 3]);
    for (const g of guests) {
      expect(g.phase).toBe('lobby');
      expect(g.members.map((m) => m.name)).toEqual(['Host', 'G0', 'G1', 'G2']);
    }
    expect(new Set(host.members.map((m) => m.color)).size).toBe(4);
    expect(guests[1].slot).toBe(2);
  });

  it('turns a fifth player away (room full), and a different build too', () => {
    const { hub, host, run, now } = rig(3);
    run();
    const fifth = new Session({ transport: hub.connect('G9', 'H'), role: 'guest', host: 'H', ver: 'v1', me: { name: 'Late', hero: 0, rank: 0 }, now });
    run();
    expect(fifth.phase).toBe('ended');
    expect(fifth.endReason).toBe('full');
    expect(host.members.length).toBe(4);

    const r = rig(0, 'v1');
    const odd = new Session({ transport: r.hub.connect('X', 'H'), role: 'guest', host: 'H', ver: 'v2', me: { name: 'Odd', hero: 0, rank: 0 }, now: r.now });
    r.run();
    expect(odd.endReason).toBe('version');
    expect(r.host.members.length).toBe(1);
  });

  it('reports a room that does not exist', () => {
    const hub = new LoopbackHub({ latency: 10 });
    const g = new Session({ transport: hub.connect('G', 'NOPE'), role: 'guest', host: 'NOPE', ver: 'v1', me: { name: 'G', hero: 0, rank: 0 }, now: () => hub.now });
    hub.advance(50);
    expect(g.phase).toBe('ended');
    expect(g.endReason).toBe('not-found');
  });

  it('the host picks everything (mode, arena) and starts when they like; each player picks their own hero (playtest 2026-11-20)', () => {
    const { host, guests, run } = rig(2);
    run();
    guests[0].setHero(2);
    guests[0].vote('throne');
    host.setMode('ffa');
    host.setArena('bridge');
    run();
    expect(host.members[1].hero).toBe(2);
    expect(guests[1].mode).toBe('ffa');
    expect(guests[1].arenaPick).toBe('bridge');
    // (No ready ticks to wait for.)
    expect(host.canStart).toBe(true);
    expect(guests[0].canStart).toBe(false);
    let started: unknown = null;
    guests[1].onStart((s) => { started = s; });
    host.start();
    run();
    expect(host.phase).toBe('playing');
    expect(guests[0].phase).toBe('playing');
    expect(started).toMatchObject({ mode: 'ffa', arena: 'bridge' });
  });

  it('a guest cannot pick the arena', () => {
    const { host, guests, run } = rig(1);
    run();
    guests[0].setArena('throne');
    run();
    expect(host.arenaPick).toBe('pit');
  });

  it('splits 2v2 teams evenly, and the host can move people across', () => {
    const { host, guests, run } = rig(3);
    run();
    host.setMode('duo');
    run();
    const teams = host.members.map((m) => m.team);
    expect(teams.filter((t) => t === 0).length).toBe(2);
    host.setTeam(1, host.members[1].team === 0 ? 1 : 0);
    run();
    expect(guests[2].members[1].team).toBe(host.members[1].team);
  });

  it('relays game messages with the true sender, to everyone or to one player', () => {
    const { host, guests, run } = rig(3);
    run();
    const seen: Array<[string, number, string]> = [];
    host.onGame((from, m) => seen.push(['H', from, m.t]));
    guests.forEach((g, i) => g.onGame((from, m) => seen.push([`G${i}`, from, m.t])));
    guests[0].send({ t: 'chat', text: 'hi' });
    run();
    expect(seen.filter((s) => s[2] === 'chat').sort()).toEqual([['G1', 1, 'chat'], ['G2', 1, 'chat'], ['H', 1, 'chat']]);
    seen.length = 0;
    host.sendTo(3, { t: 'ending' });
    guests[1].sendTo(0, { t: 'again', yes: 1 });
    run();
    expect(seen).toEqual(expect.arrayContaining([['G2', 0, 'ending'], ['H', 2, 'again']]));
    expect(seen.length).toBe(2);
  });

  it('lets someone join a co-op game already running (straight in), and ends everyone\'s game when the host leaves', () => {
    const { hub, host, guests, run, now } = rig(1);
    run();
    guests[0].setReady(true);
    run();
    host.start();
    run();
    const late = new Session({ transport: hub.connect('L', 'H'), role: 'guest', host: 'H', ver: 'v1', me: { name: 'Late', hero: 1, rank: 0 }, now });
    let lateStart: unknown = null;
    late.onStart((s) => { lateStart = s; });
    run();
    expect(late.phase).toBe('playing');
    expect(lateStart).toMatchObject({ mode: 'coop' });
    expect(host.members.length).toBe(3);
    host.leave();
    run();
    expect(guests[0].phase).toBe('ended');
    expect(guests[0].endReason).toBe('host-left');
  });

  it('drops a guest who leaves from everyone\'s roster, frees the slot, and lets the host kick', () => {
    const { host, guests, run } = rig(3);
    run();
    const gone: number[] = [];
    host.onLeave((slot) => gone.push(slot));
    guests[1].leave();
    run();
    expect(gone).toEqual([2]);
    expect(host.members.map((m) => m.slot)).toEqual([0, 1, 3]);
    expect(guests[0].members.map((m) => m.slot)).toEqual([0, 1, 3]);
    host.kick(3);
    run();
    expect(guests[2].phase).toBe('ended');
    expect(guests[2].endReason).toBe('kicked');
  });

  it('measures each guest\'s ping and syncs its clock to the host\'s', () => {
    const { host, guests, run } = rig(1);
    run(3000);
    expect(guests[0].clock.rtt).toBeGreaterThan(60);
    expect(guests[0].clock.rtt).toBeLessThan(140);
    expect(host.members[1].ping).toBeGreaterThan(60);
  });
});

describe('one join, one slot (the playtest of 2026-11-21: Musa showed up twice in the lobby)', () => {
  it('a second hello from the same browser (a reconnect under a new peer) replaces the old slot', () => {
    const { hub, host, run, now } = rig(0);
    const a = new Session({ transport: hub.connect('M1', 'H'), role: 'guest', host: 'H', ver: 'v1', me: { name: 'Musa', hero: 2, rank: 4, id: 'browser-musa' }, now });
    run();
    expect(host.members.map((m) => m.name)).toEqual(['Host', 'Musa']);
    const b = new Session({ transport: hub.connect('M2', 'H'), role: 'guest', host: 'H', ver: 'v1', me: { name: 'Musa', hero: 2, rank: 4, id: 'browser-musa' }, now });
    run();
    expect(host.members.map((m) => m.name)).toEqual(['Host', 'Musa']);
    expect(b.phase).toBe('lobby');
    void a;
  });
  it('a browser back in its old slot is seen to leave and join again: the host clears what it held and catches it up', () => {
    const { hub, host, run, now } = rig(0);
    new Session({ transport: hub.connect('M1', 'H'), role: 'guest', host: 'H', ver: 'v1', me: { name: 'Musa', hero: 2, rank: 4, id: 'browser-musa' }, now });
    run();
    const seen: string[] = [];
    host.onLeave((s) => seen.push(`leave ${s}`));
    host.onJoin((s) => seen.push(`join ${s}`));
    new Session({ transport: hub.connect('M2', 'H'), role: 'guest', host: 'H', ver: 'v1', me: { name: 'Musa', hero: 2, rank: 4, id: 'browser-musa' }, now });
    run();
    expect(seen).toEqual(['leave 1', 'join 1']);
  });
  it('two friends with the same name but different browsers both get in', () => {
    const { hub, host, run, now } = rig(0);
    new Session({ transport: hub.connect('M1', 'H'), role: 'guest', host: 'H', ver: 'v1', me: { name: 'Sam', hero: 0, rank: 1, id: 'one' }, now });
    new Session({ transport: hub.connect('M2', 'H'), role: 'guest', host: 'H', ver: 'v1', me: { name: 'Sam', hero: 1, rank: 1, id: 'two' }, now });
    run();
    expect(host.members.length).toBe(3);
  });
  it('a session that ended says no more hellos when its link opens again late', () => {
    const { hub, host, run, now } = rig(0);
    const t = hub.connect('M1', 'H');
    const s = new Session({ transport: t, role: 'guest', host: 'H', ver: 'v1', me: { name: 'Musa', hero: 2, rank: 4, id: 'x' }, now });
    s.leave();
    run();
    expect(host.members.map((m) => m.name)).toEqual(['Host']);
  });
});

describe('an ended session lets go of its link (no stale peer keeping a room code or reopening)', () => {
  it('a guest whose host left closes its own transport', () => {
    const { hub, host, run, now } = rig(0);
    const t = hub.connect('M1', 'H');
    const g = new Session({ transport: t, role: 'guest', host: 'H', ver: 'v1', me: { name: 'Musa', hero: 2, rank: 4 }, now });
    run();
    host.leave();
    run();
    expect(g.endReason).toBe('host-left');
    expect((t as unknown as { closed: boolean }).closed).toBe(true);
  });
});

describe('a peer that vanishes without a word (the playtest of 2026-11-21: a closed tab never reported its link closed)', () => {
  it('a guest whose host has gone silent ends the session as the host having left, so the room can be carried on', () => {
    const { hub, host, guests, run } = rig(1);
    run();
    host.start();
    run();
    const ended: string[] = [];
    guests[0].onEnd((w) => ended.push(w));
    (hub.end('H') as LoopbackTransport).vanish();
    run(SILENT_FOR - 2000);
    expect(ended).toEqual([]);
    run(4000);
    expect(ended).toEqual(['host-left']);
  });
  it('the host lets go of a guest gone silent, and its slot is free again', () => {
    const { hub, host, guests, run } = rig(2);
    run();
    const left: number[] = [];
    host.onLeave((s) => left.push(s));
    (hub.end('G0') as LoopbackTransport).vanish();
    run(SILENT_FOR + 2000);
    expect(left).toEqual([1]);
    expect(host.members.map((m) => m.slot)).toEqual([0, 2]);
    expect(guests[1].phase).toBe('lobby');
  });
  it('nobody is let go while the pings flow, however long the room stays quiet', () => {
    const { host, guests, run } = rig(1);
    run();
    const ended: string[] = [];
    guests[0].onEnd((w) => ended.push(w));
    run(SILENT_FOR * 4);
    expect(ended).toEqual([]);
    expect(host.members.length).toBe(2);
  });
});
