/**
 * A multiplayer session: the lobby (who is here, their heroes, ready ticks, the mode, map votes, teams), the start,
 * and the plumbing every running game message goes through. The host is slot 0 and the hub of a star: guests talk
 * only to it, it relays, stamping who said what. Pure over a Transport (tests run it on a LoopbackHub).
 */
import { Clock } from './Clock';
import { MAX_PLAYERS, SLOT_COLORS, type ArenaId, type GameMode, type GameMsg } from './Protocol';
import type { Chan, Transport } from './Transport';

export interface Member {
  slot: number;
  name: string;
  hero: number;
  ready: boolean;
  team: 0 | 1;
  color: number;
  vote: ArenaId | null;
  ping: number;
  rank: number;
}

export type Phase = 'connecting' | 'lobby' | 'playing' | 'ended';
export type EndReason = 'host-left' | 'full' | 'version' | 'not-found' | 'network' | 'kicked' | 'left' | 'taken' | 'unavailable';

export interface StartInfo { mode: GameMode; arena: ArenaId; seed: number; late: boolean }

export interface SessionOpts {
  transport: Transport;
  role: 'host' | 'guest';
  /** The host's transport id (guests). */
  host?: string;
  ver: string;
  /** `id`: this browser's own (Board's), so a reconnect under a new link takes back its slot instead of a second one. */
  me: { name: string; hero: number; rank: number; id?: string };
  /** Milliseconds, any monotonic clock. */
  now: () => number;
}

type Wire =
  | { t: 'hello'; ver: string; name: string; hero: number; rank: number; id?: string }
  | { t: 'welcome'; slot: number }
  | { t: 'deny'; why: EndReason }
  | { t: 'roster'; members: Member[]; mode: GameMode; arena?: ArenaId }
  | { t: 'prefs'; hero?: number; ready?: boolean; vote?: ArenaId; name?: string }
  | { t: 'start'; info: StartInfo }
  | { t: 'lobby' }
  /** A guest leaving on purpose: gone at once, its slot not kept for a refresh. */
  | { t: 'bye' }
  | { t: 'ping'; s: number }
  | { t: 'pong'; s: number; h: number }
  | { t: 'png'; slot: number; ms: number }
  | { t: 'g'; m: GameMsg; to?: number; f?: number };

const PING_EVERY = 1000;
/**
 * Silence this long (ms) is a peer gone (the playtest of 2026-11-21: a closed tab never reported its WebRTC link closed,
 * so a guest waited on a host who was not there and the room was never carried on). Guests ping every second and the
 * host answers; a hidden tab keeps ticking on its worker (Game.background), so only a gone peer is this quiet.
 */
export const SILENT_FOR = 10_000;
const ARENAS: ArenaId[] = ['pit', 'plaza', 'throne', 'bridge'];

/** How long a slot whose link closed mid-game waits for the same tab (ms). */
export const AWAY_FOR = 20000;

export class Session {
  readonly role: 'host' | 'guest';
  readonly clock = new Clock();
  slot = -1;
  members: Member[] = [];
  mode: GameMode = 'coop';
  /** The arena the host picked (PvP). */
  arenaPick: ArenaId = ARENAS[0];
  phase: Phase = 'connecting';
  endReason: EndReason | null = null;
  started: StartInfo | null = null;
  private readonly t: Transport;
  private readonly peerOf = new Map<number, string>();
  private readonly slotOf = new Map<string, number>();
  /** Host: each slot's browser id (never shared in the roster). */
  private readonly idOf = new Map<number, string>();
  private readonly fns = { game: [] as Array<(from: number, m: GameMsg, chan: Chan) => void>, change: [] as Array<() => void>, start: [] as Array<(s: StartInfo) => void>, end: [] as Array<(r: EndReason) => void>, leave: [] as Array<(slot: number, again: boolean) => void>, join: [] as Array<(slot: number, again: boolean) => void> };
  private pingAt = 0;
  /** Guest: when the host was last heard. Host: when each slot was last heard. */
  private heardAt = 0;
  private readonly heard = new Map<number, number>();
  private seed = 0;

  constructor(private readonly o: SessionOpts) {
    this.role = o.role;
    this.t = o.transport;
    this.t.onMessage((from, chan, msg) => this.receive(from, chan, msg as Wire));
    this.t.onError((why) => this.end((why as EndReason) || 'network'));
    if (o.role === 'host') {
      this.slot = 0;
      this.members = [{ slot: 0, name: o.me.name, hero: o.me.hero, ready: true, team: 0, color: SLOT_COLORS[0], vote: null, ping: 0, rank: o.me.rank }];
      this.phase = 'lobby';
      this.t.onClose((peer) => this.closed(peer));
    } else {
      // (A link that opens again after the session ended, a signalling reconnect, says nothing: no second slot.)
      this.t.onOpen((peer) => { if (this.phase !== 'ended') this.t.send(peer, 'r', { t: 'hello', ver: o.ver, name: o.me.name, hero: o.me.hero, rank: o.me.rank, ...(o.me.id ? { id: o.me.id } : {}) } satisfies Wire); });
      this.t.onClose(() => { if (this.phase !== 'ended') this.end('host-left'); });
    }
  }

  get isHost(): boolean { return this.role === 'host'; }
  get me(): Member | undefined { return this.members.find((m) => m.slot === this.slot); }
  /** The host starts when they like (playtest 2026-11-20: the host picks everything; no ready ticks to wait on). */
  get canStart(): boolean { return this.isHost && this.phase === 'lobby'; }
  member(slot: number): Member | undefined { return this.members.find((m) => m.slot === slot); }

  onGame(fn: (from: number, m: GameMsg, chan: Chan) => void): void { this.fns.game.push(fn); }
  onChange(fn: () => void): void { this.fns.change.push(fn); }
  onStart(fn: (s: StartInfo) => void): void { this.fns.start.push(fn); }
  onEnd(fn: (r: EndReason) => void): void { this.fns.end.push(fn); }
  /** A member went (`again`: the same tab back under a new link, a refresh: it is still in the room). */
  onLeave(fn: (slot: number, again: boolean) => void): void { this.fns.leave.push(fn); }
  onJoin(fn: (slot: number, again: boolean) => void): void { this.fns.join.push(fn); }

  // ---- lobby ----
  setHero(hero: number): void { this.prefs({ hero }); }
  setReady(ready: boolean): void { this.prefs({ ready }); }
  vote(vote: ArenaId): void { this.prefs({ vote }); }
  setName(name: string): void { this.prefs({ name: name.slice(0, 16) }); }

  setMode(mode: GameMode): void {
    if (!this.isHost || this.phase !== 'lobby') return;
    this.mode = mode;
    if (mode === 'duo') this.balance();
    this.shareRoster();
  }

  /** The host picks the arena (no votes). */
  setArena(a: ArenaId): void {
    if (!this.isHost || this.phase !== 'lobby' || !ARENAS.includes(a)) return;
    this.arenaPick = a;
    this.shareRoster();
  }

  setTeam(slot: number, team: 0 | 1): void {
    if (!this.isHost) return;
    const m = this.member(slot);
    if (m) { m.team = team; this.shareRoster(); }
  }

  kick(slot: number): void {
    if (!this.isHost || slot === 0) return;
    const peer = this.peerOf.get(slot);
    if (!peer) return;
    this.t.send(peer, 'r', { t: 'deny', why: 'kicked' } satisfies Wire);
    this.t.drop(peer);
    this.dropPeer(peer);
  }

  /** The arena the match is in: the host's pick. */
  arena(): ArenaId {
    return this.arenaPick;
  }

  start(): void {
    if (!this.isHost || this.phase !== 'lobby') return;
    this.seed = Math.floor(Math.random() * 1e9);
    const info: StartInfo = { mode: this.mode, arena: this.arena(), seed: this.seed, late: false };
    this.phase = 'playing';
    this.started = info;
    for (const peer of this.peerOf.values()) this.t.send(peer, 'r', { t: 'start', info } satisfies Wire);
    for (const f of this.fns.start) f(info);
  }

  /** Back to the lobby after a match (the host); everyone keeps their slot. */
  toLobby(): void {
    if (!this.isHost) return;
    this.phase = 'lobby';
    this.started = null;
    for (const m of this.members) m.ready = m.slot === 0;
    for (const peer of this.peerOf.values()) this.t.send(peer, 'r', { t: 'lobby' } satisfies Wire);
    this.shareRoster();
  }

  leave(): void {
    if (this.phase === 'ended') return;
    if (this.role === 'guest' && this.o.host) this.t.send(this.o.host, 'r', { t: 'bye' } satisfies Wire);
    this.t.close();
    this.end('left');
  }

  // ---- game messages ----
  /** To everyone else in the session. */
  send(m: GameMsg, chan: Chan = 'r'): void {
    if (this.phase === 'ended') return;
    if (this.isHost) for (const peer of this.peerOf.values()) this.t.send(peer, chan, { t: 'g', m, f: 0 } satisfies Wire);
    else if (this.o.host) this.t.send(this.o.host, chan, { t: 'g', m } satisfies Wire);
  }

  /** To one player (slot). */
  sendTo(slot: number, m: GameMsg, chan: Chan = 'r'): void {
    if (this.phase === 'ended' || slot === this.slot) return;
    if (this.isHost) {
      const peer = this.peerOf.get(slot);
      if (peer) this.t.send(peer, chan, { t: 'g', m, f: 0 } satisfies Wire);
    } else if (this.o.host) this.t.send(this.o.host, chan, { t: 'g', m, to: slot } satisfies Wire);
  }

  tick(): void {
    const now = this.o.now();
    if (this.role === 'guest' && (this.phase === 'lobby' || this.phase === 'playing') && now - this.heardAt > SILENT_FOR) { this.end('host-left'); return; }
    if (this.role === 'host' && this.phase !== 'ended') {
      for (const [slot, until] of this.away) if (now >= until) this.gone(slot);
      for (const [slot, at] of this.heard) {
        if (now - at <= SILENT_FOR) continue;
        this.heard.delete(slot);
        const peer = this.peerOf.get(slot);
        if (peer !== undefined) { this.dropPeer(peer); this.t.drop(peer); }
      }
    }
    if (this.role === 'guest' && this.o.host && this.phase !== 'ended' && this.phase !== 'connecting' && now - this.pingAt >= PING_EVERY) {
      this.pingAt = now;
      this.t.send(this.o.host, 'r', { t: 'ping', s: now } satisfies Wire);
    }
  }

  // ---- internals ----
  private prefs(p: { hero?: number; ready?: boolean; vote?: ArenaId; name?: string }): void {
    if (this.isHost) { this.applyPrefs(0, p); this.shareRoster(); }
    else if (this.o.host) this.t.send(this.o.host, 'r', { t: 'prefs', ...p } satisfies Wire);
  }

  private applyPrefs(slot: number, p: { hero?: number; ready?: boolean; vote?: ArenaId; name?: string }): void {
    const m = this.member(slot);
    if (!m) return;
    if (p.hero !== undefined && p.hero >= 0 && p.hero <= 2) m.hero = p.hero;
    if (p.ready !== undefined) m.ready = p.ready;
    if (p.vote !== undefined && ARENAS.includes(p.vote)) m.vote = p.vote;
    if (p.name) m.name = p.name.slice(0, 16);
  }

  private balance(): void {
    this.members.forEach((m, i) => { m.team = (i % 2) as 0 | 1; });
  }

  private shareRoster(): void {
    const msg: Wire = { t: 'roster', members: this.members, mode: this.mode, arena: this.arenaPick };
    for (const peer of this.peerOf.values()) this.t.send(peer, 'r', msg);
    for (const f of this.fns.change) f();
  }

  private end(why: EndReason): void {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.endReason = why;
    // (However it ended, the link goes too: a stale peer would keep its room code claimed, or reopen and say hello.)
    this.t.close();
    for (const f of this.fns.end) f(why);
  }

  /** Slots whose link closed mid-game, kept until (ms) for the same tab to come back (a refresh). */
  private readonly away = new Map<number, number>();

  /**
   * A link closed. Mid-game its slot waits AWAY_FOR for the same tab (a refresh closes the old link before the new one
   * says hello: the review of 2026-11-22, a 1v1 ended on every F5); in the lobby it goes at once.
   */
  private closed(peer: string): void {
    const slot = this.slotOf.get(peer);
    if (slot === undefined || !this.isHost || this.phase !== 'playing' || !this.idOf.has(slot)) { this.dropPeer(peer); return; }
    this.slotOf.delete(peer);
    this.peerOf.delete(slot);
    this.heard.delete(slot);
    this.away.set(slot, this.o.now() + AWAY_FOR);
  }

  /** Never came back: gone for good. */
  private gone(slot: number): void {
    this.away.delete(slot);
    this.idOf.delete(slot);
    for (const f of this.fns.leave) f(slot, false);
    this.members = this.members.filter((m) => m.slot !== slot);
    this.shareRoster();
  }

  private dropPeer(peer: string): void {
    const slot = this.slotOf.get(peer);
    if (slot === undefined) return;
    this.slotOf.delete(peer);
    this.peerOf.delete(slot);
    this.idOf.delete(slot);
    this.heard.delete(slot);
    // (Told before the member goes, so the toast can still say who.)
    for (const f of this.fns.leave) f(slot, false);
    this.members = this.members.filter((m) => m.slot !== slot);
    this.shareRoster();
  }

  private freeSlot(): number {
    for (let s = 1; s < MAX_PLAYERS; s++) if (!this.member(s)) return s;
    return -1;
  }

  private receive(from: string, chan: Chan, w: Wire): void {
    if (!w || typeof w !== 'object' || typeof (w as { t?: unknown }).t !== 'string') return;
    if (this.isHost) this.hostReceive(from, chan, w);
    else this.guestReceive(chan, w);
  }

  private hostReceive(from: string, chan: Chan, w: Wire): void {
    const slot = this.slotOf.get(from);
    if (slot !== undefined) this.heard.set(slot, this.o.now());
    if (w.t === 'hello') {
      if (slot !== undefined) return;
      const deny = (why: EndReason) => { this.t.send(from, 'r', { t: 'deny', why } satisfies Wire); this.t.drop(from); };
      if (w.ver !== this.o.ver) return deny('version');
      const id = typeof w.id === 'string' ? w.id.slice(0, 64) : '';
      // The same browser again under a new link (a reconnect, a refresh): its old slot, not a second one (2026-11-21).
      const again = id ? [...this.idOf].find(([, v]) => v === id)?.[0] : undefined;
      if (again !== undefined && this.member(again)) {
        this.away.delete(again);
        const old = this.peerOf.get(again);
        if (old !== undefined) { this.slotOf.delete(old); this.t.drop(old); }
        this.slotOf.set(from, again);
        this.peerOf.set(again, from);
        this.heard.set(again, this.o.now());
        const m = this.member(again)!;
        m.name = String(w.name).slice(0, 16) || m.name;
        // (Mid-game the hero picked in the lobby stays: a refreshed tab says hello with its default one.)
        if (this.phase !== 'playing') m.hero = Math.max(0, Math.min(2, w.hero | 0));
        m.rank = w.rank | 0;
        this.t.send(from, 'r', { t: 'welcome', slot: again } satisfies Wire);
        this.shareRoster();
        if (this.phase === 'playing' && this.started) this.t.send(from, 'r', { t: 'start', info: { ...this.started, late: true } } satisfies Wire);
        // Seen to leave and come back: the host lets go of what the old tab held (a crown) and catches the new one up
        // (broken houses, world events, the board), as for any late joiner (the review of 2026-11-21).
        for (const f of this.fns.leave) f(again, true);
        for (const f of this.fns.join) f(again, true);
        return;
      }
      const s = this.freeSlot();
      if (s < 0) return deny('full');
      this.slotOf.set(from, s);
      this.peerOf.set(s, from);
      if (id) this.idOf.set(s, id);
      this.heard.set(s, this.o.now());
      const team = (this.members.filter((m) => m.team === 0).length <= this.members.filter((m) => m.team === 1).length ? 0 : 1) as 0 | 1;
      this.members.push({ slot: s, name: String(w.name).slice(0, 16) || `Player ${s + 1}`, hero: Math.max(0, Math.min(2, w.hero | 0)), ready: false, team, color: SLOT_COLORS[s], vote: null, ping: 0, rank: w.rank | 0 });
      this.members.sort((a, b) => a.slot - b.slot);
      this.t.send(from, 'r', { t: 'welcome', slot: s } satisfies Wire);
      this.shareRoster();
      if (this.phase === 'playing' && this.started) this.t.send(from, 'r', { t: 'start', info: { ...this.started, late: true } } satisfies Wire);
      for (const f of this.fns.join) f(s, false);
      return;
    }
    if (slot === undefined) return;
    switch (w.t) {
      case 'bye': this.dropPeer(from); this.t.drop(from); break;
      case 'prefs': this.applyPrefs(slot, w); this.shareRoster(); break;
      case 'ping': this.t.send(from, 'r', { t: 'pong', s: w.s, h: this.o.now() } satisfies Wire); break;
      case 'png': { const m = this.member(slot); if (m) m.ping = Math.round(w.ms); break; }
      case 'g': {
        const env: Wire = { t: 'g', m: w.m, f: slot };
        if (w.to === undefined) {
          for (const [s, peer] of this.peerOf) if (s !== slot) this.t.send(peer, chan, env);
          for (const f of this.fns.game) f(slot, w.m, chan);
        } else if (w.to === 0) for (const f of this.fns.game) f(slot, w.m, chan);
        else { const peer = this.peerOf.get(w.to); if (peer) this.t.send(peer, chan, env); }
        break;
      }
    }
  }

  private guestReceive(chan: Chan, w: Wire): void {
    this.heardAt = this.o.now();
    switch (w.t) {
      case 'welcome': this.slot = w.slot; if (this.phase === 'connecting') this.phase = 'lobby'; break;
      case 'deny': this.t.close(); this.end(w.why); break;
      case 'roster': {
        // Guests hear of the others coming and going from the roster (the host only sees its own links).
        const was = new Set(this.members.map((m) => m.slot));
        const now = new Set(w.members.map((m) => m.slot));
        const first = this.members.length === 0;
        for (const slot of was) if (!now.has(slot) && slot !== this.slot) for (const f of this.fns.leave) f(slot, false);
        this.members = w.members;
        this.mode = w.mode;
        if (w.arena && ARENAS.includes(w.arena)) this.arenaPick = w.arena;
        if (!first) for (const slot of now) if (!was.has(slot) && slot !== this.slot) for (const f of this.fns.join) f(slot, false);
        for (const f of this.fns.change) f();
        break;
      }
      case 'start':
        this.phase = 'playing';
        this.started = w.info;
        this.mode = w.info.mode;
        for (const f of this.fns.start) f(w.info);
        break;
      case 'lobby': this.phase = 'lobby'; this.started = null; for (const f of this.fns.change) f(); break;
      case 'pong': {
        const now = this.o.now();
        this.clock.sample(w.s, w.h, now);
        if (this.o.host) this.t.send(this.o.host, 'r', { t: 'png', slot: this.slot, ms: now - w.s } satisfies Wire);
        break;
      }
      case 'g': for (const f of this.fns.game) f(w.f ?? 0, w.m, chan); break;
    }
  }
}
