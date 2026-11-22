/**
 * The leaderboard (the playtest of 2026-11-20: "ranks and leaderboard in the game for every player that ever played"):
 * no server, so it is this player and everyone they have played with, and everyone those players had met. Each player
 * has a lasting id; on joining a session everyone sends their own line and the best of what they know (`board`
 * messages), and lines merge by id, the newest winning. Kept in localStorage (`ginseng.board.v1`).
 */
export const BOARD_KEY = 'ginseng.board.v1';
export const BOARD_MAX = 500;
/** How many lines a player sends when they meet others. */
export const BOARD_SHARE = 50;

export interface BoardEntry {
  id: string;
  name: string;
  rank: number;
  tier: string;
  wins: number;
  rounds: number;
  kills: number;
  matches: number;
  /** When this line was last written by its own player (ms). */
  seen: number;
}

interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void }

const num = (v: unknown, min = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.floor(v)) : min);

function clean(e: unknown): BoardEntry | null {
  if (!e || typeof e !== 'object') return null;
  const o = e as Record<string, unknown>;
  if (typeof o.id !== 'string' || !o.id || o.id.length > 40) return null;
  return {
    id: o.id,
    name: String(o.name ?? 'Player').slice(0, 16) || 'Player',
    rank: num(o.rank, 1), tier: String(o.tier ?? '').slice(0, 20),
    wins: num(o.wins), rounds: num(o.rounds), kills: num(o.kills), matches: num(o.matches), seen: num(o.seen),
  };
}

function newId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export class Board {
  private readonly lines = new Map<string, BoardEntry>();
  private readonly myId: string;

  constructor(private readonly store: StorageLike | null) {
    let saved: { me?: string; lines?: unknown[] } = {};
    try { saved = JSON.parse(store?.getItem(BOARD_KEY) ?? '{}') ?? {}; } catch { saved = {}; }
    this.myId = typeof saved.me === 'string' && saved.me ? saved.me : newId();
    for (const l of saved.lines ?? []) { const e = clean(l); if (e) this.lines.set(e.id, e); }
    if (!this.lines.has(this.myId)) this.lines.set(this.myId, { id: this.myId, name: 'You', rank: 1, tier: '', wins: 0, rounds: 0, kills: 0, matches: 0, seen: 0 });
    this.save();
  }

  get me(): BoardEntry { return this.lines.get(this.myId)!; }
  get size(): number { return this.lines.size; }
  get(id: string): BoardEntry | undefined { return this.lines.get(id); }

  /** This player's name and rank now (before a session: what the others will see). */
  touch(name: string, rank: number, tier: string, now = Date.now()): void {
    Object.assign(this.me, { name: name.slice(0, 16), rank, tier, seen: now });
    this.save();
  }

  /** A match this player finished. */
  recordMatch(r: { name: string; rank: number; tier: string; won: boolean; rounds: number; kills: number }, now = Date.now()): void {
    const m = this.me;
    m.name = r.name.slice(0, 16); m.rank = r.rank; m.tier = r.tier;
    m.matches++; m.wins += r.won ? 1 : 0; m.rounds += Math.max(0, r.rounds | 0); m.kills += Math.max(0, r.kills | 0);
    m.seen = now;
    this.save();
  }

  /** Ids whose line this player heard from its own player (the first line of their `board`): see merge. */
  private readonly direct = new Set<string>();

  /**
   * Lines another player brought (their own first, share()): newest per id wins; this player's own line is theirs
   * alone. With no server nothing can be signed, so two guards (the review of 2026-11-22: a forged line with a far
   * future `seen` stuck for good): a line dated past now counts as now, so its owner's next update beats it; and a
   * line heard from its own player is never replaced by someone else relaying that id.
   */
  merge(list: unknown[], now = Date.now()): void {
    const all = Array.isArray(list) ? list : [];
    all.forEach((raw, i) => {
      const e = clean(raw);
      if (!e || e.id === this.myId) return;
      e.seen = Math.min(e.seen, now);
      if (i === 0) this.direct.add(e.id);
      else if (this.direct.has(e.id)) return;
      const had = this.lines.get(e.id);
      if (!had || e.seen >= had.seen) this.lines.set(e.id, e);
    });
    this.trim();
    this.save();
  }

  /** The best `n` lines, by rank, then wins, then kills. */
  top(n = 20): BoardEntry[] {
    return [...this.lines.values()].sort((a, b) => b.rank - a.rank || b.wins - a.wins || b.kills - a.kills || a.name.localeCompare(b.name)).slice(0, n);
  }

  /** What this player sends on meeting others: their own line first, then the best they know. */
  share(): BoardEntry[] {
    return [this.me, ...this.top(BOARD_SHARE).filter((e) => e.id !== this.myId)].slice(0, BOARD_SHARE);
  }

  private trim(): void {
    if (this.lines.size <= BOARD_MAX) return;
    const old = [...this.lines.values()].filter((e) => e.id !== this.myId).sort((a, b) => a.seen - b.seen);
    for (const e of old.slice(0, this.lines.size - BOARD_MAX)) this.lines.delete(e.id);
  }

  private save(): void {
    try { this.store?.setItem(BOARD_KEY, JSON.stringify({ me: this.myId, lines: [...this.lines.values()] })); } catch { /* full or blocked */ }
  }
}
