/**
 * How peers talk. Two channels per link: 'r' (reliable, ordered: events) and 'u' (unreliable, unordered: snapshots
 * that are stale the moment a newer one exists). The host listens; guests connect to it (a star; the host relays).
 *
 * PeerTransport (WebRTC through PeerJS) is the real one; LoopbackHub links any number of peers inside one process for
 * the tests and the in-page bot guests, with a latency and a loss rate on 'u', advanced by hand (no timers).
 */
export type Chan = 'r' | 'u';

export interface Transport {
  /** This end's id on the transport. */
  readonly self: string;
  send(to: string, chan: Chan, msg: unknown): void;
  onMessage(fn: (from: string, chan: Chan, msg: unknown) => void): void;
  /** A link is up (the host: a guest arrived; a guest: the host answered). */
  onOpen(fn: (peer: string) => void): void;
  onClose(fn: (peer: string) => void): void;
  /** Could not get going: 'not-found' (no such room), 'taken' (code in use), 'network', 'unavailable'. */
  onError(fn: (why: string) => void): void;
  /** Drops one link (the host kicking a guest). */
  drop(peer: string): void;
  close(): void;
  /** The end is registered (a host holds its room id): `fn` now, or as soon as it is. */
  onReady(fn: () => void): void;
}

type Fn<A extends unknown[]> = (...a: A) => void;

/** Shared listener plumbing. */
export class Ends {
  readonly msg: Array<Fn<[string, Chan, unknown]>> = [];
  readonly open: Array<Fn<[string]>> = [];
  readonly closed: Array<Fn<[string]>> = [];
  readonly error: Array<Fn<[string]>> = [];
  readonly ready: Array<Fn<[]>> = [];
  isReady = false;
  /** Registers `fn` for ready (run now when already ready). */
  whenReady(fn: () => void): void { if (this.isReady) fn(); else this.ready.push(fn); }
  /** Marks the end ready and runs whoever waited. */
  markReady(): void { if (this.isReady) return; this.isReady = true; for (const f of this.ready.splice(0)) f(); }
}

interface Pending { at: number; run: () => void }

export class LoopbackHub {
  now = 0;
  private queue: Pending[] = [];
  private readonly ends = new Map<string, LoopbackTransport>();
  private seed = 12345;
  constructor(readonly opts: { latency?: number; loss?: number } = {}) {}

  get latency(): number { return this.opts.latency ?? 0; }

  rnd(): number { return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647; }

  listen(id: string): LoopbackTransport {
    const t = new LoopbackTransport(this, id, null);
    this.ends.set(id, t);
    this.later(0, () => { if (!t.closed) t.ready(); });
    return t;
  }

  connect(id: string, host: string): LoopbackTransport {
    const t = new LoopbackTransport(this, id, host);
    this.ends.set(id, t);
    this.later(0, () => {
      const h = this.ends.get(host);
      if (!h || h.hostOf !== null || h.closed) { t.fire('error', 'not-found'); return; }
      h.links.add(id);
      t.links.add(host);
      h.fire('open', id);
      t.fire('open', host);
    });
    return t;
  }

  end(id: string): LoopbackTransport | undefined { return this.ends.get(id); }

  later(delay: number, run: () => void): void {
    this.queue.push({ at: this.now + delay, run });
  }

  /** Moves time on by `ms` and delivers everything due, in order. */
  advance(ms: number): void {
    this.now += ms;
    for (;;) {
      this.queue.sort((a, b) => a.at - b.at);
      const next = this.queue[0];
      if (!next || next.at > this.now) break;
      this.queue.shift();
      next.run();
    }
  }
}

export class LoopbackTransport implements Transport {
  private readonly l = new Ends();
  readonly links = new Set<string>();
  closed = false;
  constructor(private readonly hub: LoopbackHub, readonly self: string, readonly hostOf: string | null) {}

  fire(kind: 'open' | 'close' | 'error', arg: string): void {
    const list = kind === 'open' ? this.l.open : kind === 'close' ? this.l.closed : this.l.error;
    for (const f of list) f(arg);
  }

  deliver(from: string, chan: Chan, msg: unknown): void {
    if (this.closed || !this.links.has(from)) return;
    for (const f of this.l.msg) f(from, chan, msg);
  }

  send(to: string, chan: Chan, msg: unknown): void {
    if (this.closed || !this.links.has(to)) return;
    if (chan === 'u' && this.hub.rnd() < (this.hub.opts.loss ?? 0)) return;
    const copy = JSON.parse(JSON.stringify(msg)) as unknown;
    this.hub.later(this.hub.latency, () => this.hub.end(to)?.deliver(this.self, chan, copy));
  }

  onMessage(fn: (from: string, chan: Chan, msg: unknown) => void): void { this.l.msg.push(fn); }
  onOpen(fn: (peer: string) => void): void { this.l.open.push(fn); }
  onClose(fn: (peer: string) => void): void { this.l.closed.push(fn); }
  onError(fn: (why: string) => void): void { this.l.error.push(fn); }
  onReady(fn: () => void): void { this.l.whenReady(fn); }
  /** (The hub: this end is registered.) */
  ready(): void { this.l.markReady(); }

  drop(peer: string): void {
    if (!this.links.delete(peer)) return;
    this.fire('close', peer);
    this.hub.later(this.hub.latency, () => {
      const o = this.hub.end(peer);
      if (o && o.links.delete(this.self)) o.fire('close', this.self);
    });
  }

  /** Gone without a word, as a killed tab is to WebRTC: nothing more in or out, and no close reported anywhere. */
  vanish(): void {
    this.closed = true;
  }

  close(): void {
    if (this.closed) return;
    for (const p of [...this.links]) {
      this.links.delete(p);
      this.hub.later(this.hub.latency, () => {
        const o = this.hub.end(p);
        if (o && o.links.delete(this.self)) o.fire('close', this.self);
      });
    }
    this.closed = true;
    this.hub.later(0, () => this.fire('close', this.hostOf ?? this.self));
  }
}
