import { describe, expect, it } from 'vitest';
import { LoopbackHub } from './Transport';

describe('the loopback transport (tests and in-page bots)', () => {
  it('connects guests to a host and delivers both ways after the latency', () => {
    const hub = new LoopbackHub({ latency: 80 });
    const host = hub.listen('H');
    const opened: string[] = [];
    host.onOpen((p) => opened.push(p));
    const got: Array<[string, string, unknown]> = [];
    host.onMessage((from, chan, msg) => got.push([from, chan, msg]));
    const g = hub.connect('G1', 'H');
    const back: unknown[] = [];
    g.onMessage((_f, _c, m) => back.push(m));
    let gOpen = false;
    g.onOpen(() => { gOpen = true; });
    hub.advance(0);
    expect(opened).toEqual(['G1']);
    expect(gOpen).toBe(true);
    g.send('H', 'r', { t: 'hi' });
    hub.advance(79);
    expect(got).toEqual([]);
    hub.advance(1);
    expect(got).toEqual([['G1', 'r', { t: 'hi' }]]);
    host.send('G1', 'u', { t: 'yo' });
    hub.advance(80);
    expect(back).toEqual([{ t: 'yo' }]);
  });

  it('copies messages, as a real wire would', () => {
    const hub = new LoopbackHub({ latency: 0 });
    const host = hub.listen('H');
    let seen: { n: number[] } | null = null;
    host.onMessage((_f, _c, m) => { seen = m as { n: number[] }; });
    const g = hub.connect('G', 'H');
    hub.advance(0);
    const msg = { n: [1] };
    g.send('H', 'r', msg);
    msg.n.push(2);
    hub.advance(0);
    expect(seen).toEqual({ n: [1] });
  });

  it('loses only unreliable messages', () => {
    const hub = new LoopbackHub({ latency: 0, loss: 1 });
    const host = hub.listen('H');
    const got: string[] = [];
    host.onMessage((_f, chan) => got.push(chan));
    const g = hub.connect('G', 'H');
    hub.advance(0);
    g.send('H', 'u', {});
    g.send('H', 'r', {});
    hub.advance(0);
    expect(got).toEqual(['r']);
  });

  it('tells both ends when a peer leaves, and refuses an unknown host', () => {
    const hub = new LoopbackHub({ latency: 0 });
    const host = hub.listen('H');
    const left: string[] = [];
    host.onClose((p) => left.push(p));
    const g = hub.connect('G', 'H');
    let gClosed = false;
    g.onClose(() => { gClosed = true; });
    hub.advance(0);
    g.close();
    hub.advance(0);
    expect(left).toEqual(['G']);
    expect(gClosed).toBe(true);
    const lost = hub.connect('X', 'NOPE');
    let err = '';
    lost.onError((e) => { err = e; });
    hub.advance(0);
    expect(err).toBe('not-found');
  });
});

describe('ready: the host end has its id and takes links (a migrated room starts only then)', () => {
  it('a listening loopback end says so once, and late listeners hear it at once', async () => {
    const { LoopbackHub } = await import('./Transport');
    const hub = new LoopbackHub();
    const t = hub.listen('ROOM');
    let n = 0;
    t.onReady(() => n++);
    expect(n).toBe(0);
    hub.advance(1);
    expect(n).toBe(1);
    t.onReady(() => n++);
    expect(n).toBe(2);
  });
});
