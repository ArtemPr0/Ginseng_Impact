/**
 * The rules of a PvP match, run by the host (guests get its state whole, `s`, and draw from it).
 *
 * Both modes are rounds with one life each (the playtest of 2026-11-20): 3-2-1 FIGHT, the dead watch until the round
 * ends, the last one (free-for-all) or the last team (2v2) standing takes the round, first to ROUNDS wins. A round
 * runs ROUND_TIME at most: from STORM_CLOSE the storm closes in to STORM_MIN, and at the end the most health left wins.
 * In 2v2 a downed player bleeds out unless their teammate revives them; teammates can never hurt each other.
 *
 * It also keeps the ledger the podium's awards are read from (damage, fire damage, houses thrown, longest throw...).
 */

export const COUNTDOWN = 3.2;
export const SHIELD = 2;
export const BLEED_OUT = 8;
export const ROUND_BREAK = 4;
export const ROUND_TIME = 90;
export const ROUNDS = 3;
/** Seconds into a round the storm starts closing, and the ring it closes to (metres). */
export const STORM_CLOSE = 60;
export const STORM_MIN = 8;
const ASSIST_WINDOW = 8;

/** The storm ring's radius in match state `s` for an arena of radius `r` (Match.stormR). */
export function stormRadius(s: { phase: string; rt?: number }, r: number): number {
  const rt = s.rt ?? 0;
  if (s.phase !== 'live' || rt <= STORM_CLOSE) return r;
  const k = Math.min(1, (rt - STORM_CLOSE) / (ROUND_TIME - STORM_CLOSE - 2));
  return r + (Math.min(r, STORM_MIN) - r) * k;
}

export type MatchPhase = 'countdown' | 'live' | 'round-over' | 'over';

export interface PlayerState {
  team: 0 | 1;
  alive: boolean;
  down: boolean;
  spectator: boolean;
  present: boolean;
  respawnIn: number;
  bleed: number;
  shield: number;
  score: number;
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  fireDamage: number;
  houses: number;
  longestThrow: number;
  hitsTaken: number;
  revives: number;
  closeCall: number;
  /** Bonus points (a shutdown: ending a bounty, Streaks.bonus): ranked right after rounds won. */
  bonus: number;
  /** Who hurt them lately (slot → match clock). */
  hurtBy: Record<number, number>;
  lastKiller: number;
}

export interface MatchCfg {
  mode: 'ffa' | 'duo';
  slots: number[];
  teams: Record<number, 0 | 1>;
  roundsToWin?: number;
}

export interface MatchState {
  mode: 'ffa' | 'duo';
  roundsToWin: number;
  /** Seconds into the live round. */
  rt: number;
  phase: MatchPhase;
  t: number;
  clock: number;
  round: number;
  /** 2v2: rounds each team has won (free-for-all: each player's `score`). */
  roundWins: [number, number];
  /** Who took the last round: a team (2v2), a slot (free-for-all), -1 a draw. */
  lastRound: number | null;
  /** Health left per slot (0..1), the host's latest, for a round that runs out. */
  hp: Record<number, number>;
  winner: number[] | null;
  p: Record<number, PlayerState>;
}

export interface Award { id: string; slot: number; title: string; line: string }

type Stat = 'houses' | 'longestThrow' | 'closeCall' | 'revives' | 'bonus';

const fresh = (team: 0 | 1): PlayerState => ({
  team, alive: true, down: false, spectator: false, present: true, respawnIn: 0, bleed: 0, shield: 0,
  score: 0, kills: 0, deaths: 0, assists: 0, damage: 0, fireDamage: 0, houses: 0, longestThrow: 0, hitsTaken: 0,
  revives: 0, closeCall: 0, bonus: 0, hurtBy: {}, lastKiller: -1,
});

export class Match {
  s: MatchState;
  /** A player is back in the fight (respawned, or a new round): put them at a spawn with full health. */
  onRespawn?: (slot: number) => void;
  /** A round or the match ended. */
  onRound?: (side: number) => void;
  onOver?: (winners: number[]) => void;

  constructor(cfg: MatchCfg) {
    const p: Record<number, PlayerState> = {};
    for (const slot of cfg.slots) p[slot] = fresh(cfg.teams[slot] ?? 0);
    this.s = {
      mode: cfg.mode, roundsToWin: cfg.roundsToWin ?? ROUNDS, rt: 0,
      phase: 'countdown', t: 0, clock: 0, round: 1, roundWins: [0, 0], lastRound: null, hp: {}, winner: null, p,
    };
  }

  static from(s: MatchState): Match {
    const m = new Match({ mode: s.mode, slots: [], teams: {} });
    m.s = s;
    return m;
  }

  private get players(): Array<[number, PlayerState]> {
    return Object.entries(this.s.p).map(([k, v]) => [Number(k), v] as [number, PlayerState]).filter(([, v]) => v.present);
  }

  canHurt(by: number, victim: number): boolean {
    if (this.s.phase !== 'live' || by === victim) return false;
    const a = this.s.p[by], v = this.s.p[victim];
    if (!v || !v.alive || v.shield > 0 || v.spectator) return false;
    if (a && this.s.mode === 'duo' && a.team === v.team) return false;
    return true;
  }

  canRevive(by: number, victim: number): boolean {
    const a = this.s.p[by], v = this.s.p[victim];
    return !!a && !!v && this.s.mode === 'duo' && this.s.phase === 'live' && a.alive && v.down && a.team === v.team && by !== victim;
  }

  damage(by: number, victim: number, amount: number, o: { fire?: boolean } = {}): void {
    const a = this.s.p[by], v = this.s.p[victim];
    if (v) { v.hitsTaken++; if (by >= 0) v.hurtBy[by] = this.s.clock; }
    if (a && by !== victim) { a.damage += amount; if (o.fire) a.fireDamage += amount; }
  }

  stat(slot: number, what: Stat, value: number): void {
    const p = this.s.p[slot];
    if (!p) return;
    if (what === 'longestThrow') p.longestThrow = Math.max(p.longestThrow, value);
    else p[what] += value;
  }

  /** The host's latest health for `slot` (0..1). */
  setHp(slot: number, frac: number): void {
    this.s.hp[slot] = frac;
  }

  /** The storm ring's radius for an arena of radius `r`: closing from STORM_CLOSE to STORM_MIN by the round's end. */
  stormR(r: number): number {
    return stormRadius(this.s, r);
  }

  /** `victim` was killed by `by` (-1: the world, the storm, a fall). */
  kill(victim: number, by: number, _spell: string): void {
    const v = this.s.p[victim];
    if (!v || !v.alive || this.s.phase !== 'live') return;
    v.alive = false;
    v.deaths++;
    v.lastKiller = by;
    const killer = by >= 0 && by !== victim ? this.s.p[by] : undefined;
    if (killer) killer.kills++;
    for (const [k, t] of Object.entries(v.hurtBy)) {
      const s = Number(k);
      if (s !== by && s !== victim && this.s.clock - t <= ASSIST_WINDOW && this.s.p[s]) this.s.p[s].assists++;
    }
    v.hurtBy = {};
    if (this.s.mode === 'duo') { v.down = true; v.bleed = BLEED_OUT; }
    this.checkRound();
  }

  revive(victim: number, by: number): void {
    const v = this.s.p[victim];
    if (!v || !v.down) return;
    v.down = false;
    v.alive = true;
    v.bleed = 0;
    v.shield = 1;
    if (this.s.p[by]) this.s.p[by].revives++;
  }

  join(slot: number, team: 0 | 1 = 0): void {
    const p = this.s.p[slot] ?? fresh(team);
    p.present = true;
    p.team = team;
    this.s.p[slot] = p;
    if (this.s.phase !== 'countdown') { p.spectator = true; p.alive = false; }
    else { p.spectator = false; p.alive = true; p.shield = SHIELD; }
  }

  leave(slot: number): void {
    const p = this.s.p[slot];
    if (!p) return;
    p.present = false;
    p.alive = false;
    p.down = false;
    this.checkRound();
    if (this.players.length < 2 && this.s.phase !== 'over') this.finish(this.players.map(([s]) => s));
  }

  /** The spawn farthest from every living enemy of `slot` (teammates don't count). */
  spawnFor(slot: number, spawns: Array<{ x: number; z: number }>, at: Map<number, { x: number; z: number }>): { x: number; z: number } {
    const me = this.s.p[slot];
    let best = spawns[0], bestD = -1;
    for (const sp of spawns) {
      let d = Infinity;
      for (const [s, pos] of at) {
        if (s === slot) continue;
        const o = this.s.p[s];
        if (o && me && this.s.mode === 'duo' && o.team === me.team) continue;
        d = Math.min(d, Math.hypot(pos.x - sp.x, pos.z - sp.z));
      }
      if (d > bestD) { bestD = d; best = sp; }
    }
    return best;
  }

  update(dt: number): void {
    const s = this.s;
    s.t += dt;
    if (s.phase === 'over') return;
    if (s.phase === 'countdown') {
      // (Live: a side someone left during the countdown loses at once, not after the round's full time. 2026-11-22)
      if (s.t >= COUNTDOWN) { s.phase = 'live'; s.t = 0; this.checkRound(); }
      return;
    }
    if (s.phase === 'round-over') {
      if (s.t >= ROUND_BREAK) this.newRound();
      return;
    }
    s.clock += dt;
    s.rt += dt;
    for (const [, p] of this.players) {
      if (p.shield > 0) p.shield = Math.max(0, p.shield - dt);
      if (p.down) {
        p.bleed -= dt;
        if (p.bleed <= 0) { p.down = false; p.bleed = 0; }
      }
    }
    if (s.rt >= ROUND_TIME) {
      // Time: the most health left (2v2: the team's living members added up).
      const left = (slot: number, p: PlayerState) => (p.alive ? s.hp[slot] ?? 1 : 0);
      const sides = new Map<number, number>();
      for (const [slot, p] of this.players) {
        if (p.spectator) continue;
        const side = s.mode === 'duo' ? p.team : slot;
        sides.set(side, (sides.get(side) ?? 0) + left(slot, p));
      }
      const ranked = [...sides].sort((a, b) => b[1] - a[1]);
      this.endRound(ranked.length && (ranked.length < 2 || ranked[0][1] > ranked[1][1] + 1e-6) ? ranked[0][0] : -1);
    }
  }

  podium(): { order: number[]; awards: Award[] } {
    const ps = this.players;
    const win = new Set(this.s.winner ?? []);
    const order = ps.slice().sort(([a, pa], [b, pb]) =>
      (Number(win.has(b)) - Number(win.has(a))) || (pb.score - pa.score) || ((pb.bonus ?? 0) - (pa.bonus ?? 0)) || (pb.kills - pa.kills) || (pa.deaths - pb.deaths) || (pb.damage - pa.damage)).map(([k]) => k);
    const awards: Award[] = [];
    const most = (id: string, title: string, line: string, v: (p: PlayerState) => number, min = 1) => {
      let best = -1, bestV = min - 1e-9;
      for (const [k, p] of ps) if (v(p) > bestV) { best = k; bestV = v(p); }
      if (best >= 0) awards.push({ id, slot: best, title, line });
    };
    most('damage', 'Most Damage', 'Hit hardest, hit most.', (p) => p.damage);
    most('homewrecker', 'Homewrecker', 'Threw houses at people. Several.', (p) => p.houses);
    most('airmail', 'Air Mail', 'Sent a friend a very long way.', (p) => p.longestThrow, 10);
    most('pyro', 'Pyromaniac', 'Set more of the kingdom on fire than anyone.', (p) => p.fireDamage);
    most('medic', 'Guardian Angel', 'Picked their teammate up off the floor.', (p) => p.revives);
    most('closecall', 'Close Call', 'Won on a sliver of health.', (p) => p.closeCall);
    most('participation', 'Participation Trophy', 'Died the most. Had the most fun, probably.', (p) => p.deaths);
    if (ps.length > 1) {
      const fewest = Math.min(...ps.map(([, p]) => p.hitsTaken));
      const who = ps.filter(([, p]) => p.hitsTaken === fewest);
      if (who.length === 1) awards.push({ id: 'untouchable', slot: who[0][0], title: 'Untouchable', line: 'Barely got hit. Rude.' });
    }
    return { order, awards };
  }

  private checkRound(): void {
    if (this.s.phase !== 'live') return;
    if (this.s.mode === 'ffa') {
      const up = this.players.filter(([, p]) => p.alive && !p.spectator);
      if (up.length <= 1) this.endRound(up.length ? up[0][0] : -1);
      return;
    }
    const standing = (team: 0 | 1) => this.players.some(([, p]) => p.team === team && p.alive && !p.spectator);
    const a = standing(0), b = standing(1);
    if (a && b) return;
    this.endRound(a ? 0 : b ? 1 : -1);
  }

  /** `side` took the round: a team in 2v2, a slot in free-for-all, -1 nobody. */
  private endRound(side: number): void {
    const s = this.s;
    s.lastRound = side;
    if (s.mode === 'duo') {
      if (side === 0 || side === 1) s.roundWins[side]++;
    } else if (side >= 0 && s.p[side]) s.p[side].score++;
    this.onRound?.(side);
    const won = side < 0 ? false : s.mode === 'duo' ? s.roundWins[side as 0 | 1] >= s.roundsToWin : (s.p[side]?.score ?? 0) >= s.roundsToWin;
    if (won) {
      this.finish(s.mode === 'duo' ? this.players.filter(([, p]) => p.team === side).map(([k]) => k) : [side]);
      return;
    }
    s.phase = 'round-over';
    s.t = 0;
  }

  private newRound(): void {
    const s = this.s;
    s.round++;
    s.phase = 'countdown';
    s.t = 0;
    s.rt = 0;
    s.hp = {};
    for (const [slot, p] of this.players) {
      p.alive = true; p.down = false; p.bleed = 0; p.spectator = false; p.shield = 0; p.respawnIn = 0; p.hurtBy = {};
      this.onRespawn?.(slot);
    }
  }

  private finish(winners: number[]): void {
    this.s.phase = 'over';
    this.s.t = 0;
    this.s.winner = winners.sort((a, b) => a - b);
    this.onOver?.(this.s.winner);
  }
}
