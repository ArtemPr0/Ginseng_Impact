/**
 * The real Transport: WebRTC data channels through PeerJS. Signalling uses PeerJS's free public server (the only
 * thing it ever sees is the room's peer id and the connection offers); after that, peers talk directly. Two data
 * connections per link: 'r' ordered and reliable, 'u' unordered (snapshots). Public STUN only: a few strict networks
 * (some mobile hotspots, school and office networks) cannot connect without a TURN relay.
 *
 * Not unit-tested (it needs real browsers): the in-page loopback bots test everything above it, and a two-page run
 * tests it for real (see the verify notes in memory).
 */
import Peer, { type DataConnection } from 'peerjs';
import { Ends, type Chan, type Transport } from './Transport';

const ICE: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

interface Link { r?: DataConnection; u?: DataConnection; open: boolean }

export class PeerTransport implements Transport {
  private readonly l = new Ends();
  private readonly links = new Map<string, Link>();
  private readonly peer: Peer;
  private closed = false;
  private ready = false;
  self: string;

  /**
   * Host: `listenAs` is the room's peer id (fails with 'taken' if someone has it).
   * Guest: `connectTo` is the host's peer id (fails with 'not-found' if no such room).
   */
  constructor(o: { listenAs?: string; connectTo?: string }) {
    this.self = o.listenAs ?? '';
    this.peer = o.listenAs ? new Peer(o.listenAs, { config: { iceServers: ICE }, debug: 0 }) : new Peer({ config: { iceServers: ICE }, debug: 0 });
    this.peer.on('open', (id) => {
      this.self = id;
      this.ready = true;
      this.backoff = 0;
      this.l.markReady();
      if (o.connectTo) this.dial(o.connectTo);
    });
    this.peer.on('connection', (c) => this.adopt(c));
    this.peer.on('error', (e: { type?: string }) => {
      const why = e.type === 'unavailable-id' ? 'taken' : e.type === 'peer-unavailable' ? 'not-found'
        : e.type === 'browser-incompatible' ? 'unavailable' : 'network';
      // (A lost link to the signalling server once in the room does not matter: peers talk directly, and the server
      // is tried again below. A guest's own dial has its own time-out.)
      if (why === 'network' && this.ready) return;
      for (const f of this.l.error) f(why);
    });
    // Lost the signalling server (a Wi-Fi blip, a sleeping laptop): back on it, again and again with a backoff, so a
    // host keeps its room id and late friends can still find it (it used to try once).
    this.peer.on('disconnected', () => this.rejoin());
  }

  private backoff = 0;
  private retry: ReturnType<typeof setTimeout> | null = null;
  /** One try now and the next one waiting; a failed try's own 'disconnected' only waits its turn (PeerJS reports
   *  every failed reconnect as a new disconnect, which used to start a new chain at once each time). */
  private rejoin(): void {
    if (this.retry || this.closed || this.peer.destroyed || !this.peer.disconnected) return;
    try { this.peer.reconnect(); } catch { /* fine */ }
    const wait = Math.min(15000, 1000 * 2 ** this.backoff++);
    this.retry = setTimeout(() => { this.retry = null; this.rejoin(); }, wait);
  }

  onReady(fn: () => void): void { this.l.whenReady(fn); }

  private dial(host: string): void {
    const r = this.peer.connect(host, { label: 'r', reliable: true, serialization: 'json' });
    const u = this.peer.connect(host, { label: 'u', reliable: false, serialization: 'json' });
    this.adopt(r);
    this.adopt(u);
    // No answer at all (the host's browser vanished mid-handshake, a network that blocks WebRTC).
    setTimeout(() => {
      const link = this.links.get(host);
      if (!this.closed && (!link || !link.open)) for (const f of this.l.error) f('network');
    }, 15000);
  }

  private adopt(c: DataConnection): void {
    const id = c.peer;
    const chan: Chan = c.label === 'u' ? 'u' : 'r';
    let link = this.links.get(id);
    if (!link) this.links.set(id, (link = { open: false }));
    link[chan] = c;
    c.on('open', () => {
      const l = this.links.get(id);
      if (!l || l.open || !l.r?.open || !l.u?.open) return;
      l.open = true;
      for (const f of this.l.open) f(id);
    });
    c.on('data', (data) => {
      const l = this.links.get(id);
      if (l?.open) for (const f of this.l.msg) f(id, chan, data);
    });
    const gone = () => {
      const l = this.links.get(id);
      if (!l) return;
      this.links.delete(id);
      try { l.r?.close(); l.u?.close(); } catch { /* fine */ }
      if (l.open) for (const f of this.l.closed) f(id);
    };
    c.on('close', gone);
    c.on('error', gone);
  }

  send(to: string, chan: Chan, msg: unknown): void {
    const l = this.links.get(to);
    const c = l?.open ? l[chan] : undefined;
    if (!c?.open) return;
    try { void c.send(msg); } catch { /* a dying link */ }
  }

  onMessage(fn: (from: string, chan: Chan, msg: unknown) => void): void { this.l.msg.push(fn); }
  onOpen(fn: (peer: string) => void): void { this.l.open.push(fn); }
  onClose(fn: (peer: string) => void): void { this.l.closed.push(fn); }
  onError(fn: (why: string) => void): void { this.l.error.push(fn); }

  drop(peer: string): void {
    const l = this.links.get(peer);
    if (!l) return;
    // Let a last message (a 'deny') get out first.
    setTimeout(() => { try { l.r?.close(); l.u?.close(); } catch { /* fine */ } }, 300);
  }

  close(): void {
    if (this.retry) { clearTimeout(this.retry); this.retry = null; }
    if (this.closed) return;
    this.closed = true;
    for (const l of this.links.values()) try { l.r?.close(); l.u?.close(); } catch { /* fine */ }
    this.links.clear();
    try { this.peer.destroy(); } catch { /* fine */ }
  }
}
