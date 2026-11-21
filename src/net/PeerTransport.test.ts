import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A stand-in for PeerJS's Peer: events by hand, reconnect() counted. A failed reconnect makes the real one emit
// 'error' and then 'disconnected' again (its _abort → disconnect), which this one does on request.
const peers: FakePeer[] = [];
class FakePeer {
  destroyed = false;
  disconnected = false;
  reconnects = 0;
  private fns = new Map<string, Array<(...a: unknown[]) => void>>();
  constructor() { peers.push(this); }
  on(ev: string, fn: (...a: unknown[]) => void) { (this.fns.get(ev) ?? this.fns.set(ev, []).get(ev)!).push(fn); return this; }
  emit(ev: string, ...a: unknown[]) { for (const f of this.fns.get(ev) ?? []) f(...a); }
  reconnect() { this.reconnects++; }
  connect() { return { on() {}, peer: 'x', label: 'r' }; }
  destroy() { this.destroyed = true; }
}
vi.mock('peerjs', () => ({ Peer: FakePeer, default: FakePeer }));

const { PeerTransport } = await import('./PeerTransport');

describe('the link to the signalling server (the review of 2026-11-21)', () => {
  beforeEach(() => { vi.useFakeTimers(); peers.length = 0; });
  afterEach(() => vi.useRealTimers());

  it('backs off between tries even when every failed try is reported as a new disconnect', () => {
    const t = new PeerTransport({ listenAs: 'room' });
    const p = peers[0];
    p.emit('open', 'room');
    p.disconnected = true;
    p.emit('disconnected');
    // Each failed reconnect: an error, then 'disconnected' once more, at once.
    for (let i = 0; i < 20; i++) { p.emit('error', { type: 'network' }); p.emit('disconnected'); }
    expect(p.reconnects).toBeLessThanOrEqual(1);
    vi.advanceTimersByTime(3500);
    expect(p.reconnects).toBeLessThanOrEqual(3);
    t.close();
  });

  it('a host already in its room is not ended by the server dropping it (friends talk to it directly)', () => {
    const t = new PeerTransport({ listenAs: 'room' });
    const errs: string[] = [];
    t.onError((w) => errs.push(w));
    const p = peers[0];
    p.emit('open', 'room');
    p.disconnected = true;
    p.emit('disconnected');
    p.emit('error', { type: 'network' });
    expect(errs).toEqual([]);
    t.close();
  });
});
