/**
 * Your arena rank: XP from every PvP match (more for winning, kills, assists and awards; double for the first win of
 * the day), ranks 1..50 in five tiers, cosmetic unlocks along the way (weapon glow colours, name-tag titles). Kept in
 * its own localStorage key, apart from the adventure's save; any storage trouble just means starting fresh.
 */
export const MAX_RANK = 50;
const KEY = 'ginseng.arena.v1';
const TIERS = ['Moth', 'Lantern', 'Cobalt', 'Comet', 'Moon'] as const;

/** Total XP to reach rank `r`. */
export const xpForRank = (r: number): number => (r <= 1 ? 0 : Math.round(180 * Math.pow(r - 1, 1.45)));

export function rankOf(xp: number): number {
  let r = 1;
  while (r < MAX_RANK && xp >= xpForRank(r + 1)) r++;
  return r;
}

export const tierOf = (rank: number): (typeof TIERS)[number] => TIERS[Math.min(TIERS.length - 1, Math.floor((rank - 1) / 10))];

export interface Unlock { kind: 'glow' | 'title'; id: string; name: string; color?: number }

const GLOWS: Array<[number, string, number]> = [
  [2, 'Ember', 0xff7a3a], [4, 'Frost', 0x9fe8ff], [6, 'Moonsap', 0xb070ff], [9, 'Gold Grill', 0xffd060],
  [12, 'Aurora', 0x6affc8], [16, 'Blood Moon', 0xff2a4a], [20, 'Eye of the Vortex', 0xff6af0], [28, 'Starfall', 0xfff2b0],
  [36, 'Black Hole', 0x6a3aff], [44, 'Comet Tail', 0x4affff], [50, 'The Moon Itself', 0xf4f8ff],
];
const TITLES: Array<[number, string]> = [
  [3, 'Mushroom Botherer'], [5, 'House Thrower'], [8, 'Menace of the Plaza'], [10, 'Lantern Bearer'],
  [14, 'Professional Yeeter'], [18, 'Bane of Knights'], [22, 'Cobalt Duelist'], [26, 'Black Hole Enjoyer'],
  [30, 'Comet'], [35, 'Throne Taker'], [40, 'Moon Touched'], [45, 'Unbothered'], [50, 'The Moon'],
];

export function unlocksAt(rank: number): Unlock[] {
  const out: Unlock[] = [];
  for (const [r, name, color] of GLOWS) if (r === rank) out.push({ kind: 'glow', id: `glow-${r}`, name, color });
  for (const [r, name] of TITLES) if (r === rank) out.push({ kind: 'title', id: `title-${r}`, name });
  return out;
}

export function unlocksUpTo(rank: number): Unlock[] {
  const out: Unlock[] = [];
  for (let r = 1; r <= rank; r++) out.push(...unlocksAt(r));
  return out;
}

export interface MatchResult { won: boolean; kills: number; assists: number; awards: number; firstWinToday: boolean }

export function matchXp(m: MatchResult): number {
  const xp = 60 + (m.won ? 150 : 0) + m.kills * 25 + m.assists * 10 + m.awards * 35;
  return m.won && m.firstWinToday ? xp * 2 : xp;
}

interface Stored { xp: number; lastWinDay: string; history: Array<{ at: string; mode: string; won: boolean; kills: number; xp: number }>; glow: string | null; title: string | null }

export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void }

export class ArenaRank {
  private d: Stored = { xp: 0, lastWinDay: '', history: [], glow: null, title: null };

  constructor(private readonly store: StorageLike | null, private readonly now: () => Date = () => new Date()) {
    try {
      const raw = store?.getItem(KEY);
      if (raw) {
        const v = JSON.parse(raw) as Partial<Stored>;
        if (typeof v.xp === 'number' && v.xp >= 0) this.d = { ...this.d, ...v, history: Array.isArray(v.history) ? v.history.slice(-30) : [] };
      }
    } catch { /* fresh */ }
  }

  get xp(): number { return this.d.xp; }
  get rank(): number { return rankOf(this.d.xp); }
  get tier(): string { return tierOf(this.rank); }
  get history() { return this.d.history; }
  get glow(): string | null { return this.d.glow; }
  get title(): string | null { return this.d.title; }
  /** Progress to the next rank, 0..1. */
  get toNext(): number {
    const r = this.rank;
    if (r >= MAX_RANK) return 1;
    const a = xpForRank(r), b = xpForRank(r + 1);
    return (this.d.xp - a) / Math.max(1, b - a);
  }

  private get today(): string { return this.now().toISOString().slice(0, 10); }
  get firstWinToday(): boolean { return this.d.lastWinDay !== this.today; }

  /** Chosen cosmetics (must be unlocked). */
  wear(kind: 'glow' | 'title', id: string | null): void {
    if (id && !unlocksUpTo(this.rank).some((u) => u.id === id)) return;
    if (kind === 'glow') this.d.glow = id; else this.d.title = id;
    this.save();
  }

  record(r: { won: boolean; kills: number; assists: number; awards: number; mode: string }): { xp: number; rankBefore: number; rankAfter: number; unlocked: Unlock[] } {
    const before = this.rank;
    const xp = matchXp({ ...r, firstWinToday: this.firstWinToday });
    this.d.xp += xp;
    if (r.won) this.d.lastWinDay = this.today;
    this.d.history.push({ at: this.now().toISOString(), mode: r.mode, won: r.won, kills: r.kills, xp });
    if (this.d.history.length > 30) this.d.history.shift();
    this.save();
    const after = this.rank;
    const unlocked: Unlock[] = [];
    for (let k = before + 1; k <= after; k++) unlocked.push(...unlocksAt(k));
    return { xp, rankBefore: before, rankAfter: after, unlocked };
  }

  private save(): void {
    try { this.store?.setItem(KEY, JSON.stringify(this.d)); } catch { /* the rank lives for this session only */ }
  }
}
