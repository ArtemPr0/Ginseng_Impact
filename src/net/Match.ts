/**
 * The rules of a PvP match, run by the host (guests get its state whole, `s`, and draw from it).
 *
 * Free-for-all: 3-2-1 FIGHT, a kill is a point (dying to the world costs one), the dead respawn after RESPAWN behind a
 * SHIELD, first to the kill goal or the most points when time runs out.
 * 2v2 Rounds: everyone fights once per round; a downed player bleeds out unless their teammate revives them; the last
 * team standing takes the round; first to the round goal wins. Teammates can never hurt each other.
 *
 * It also keeps the ledger the podium's awards are read from (damage, fire damage, houses thrown, longest throw...).
 */
import { underdog } from './Streaks';

export const COUNTDOWN = 3.2;
export const RESPAWN = 4;
export const SHIELD = 2;
export const BLEED_OUT = 8;
export const ROUND_BREAK = 4;
export const ROUND_TIME = 150;
const ASSIST_WINDOW = 8;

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
  /** Who hurt them lately (slot → match clock). */
  hurtBy: Record<number, number>;
  lastKiller: number;
}

export interface MatchCfg {
  mode: 'ffa' | 'duo';
  slots: number[];
  teams: Record<number, 0 | 1>;
  killGoal?: number;
  timeLimit?: number;
  roundsToWin?: number;
}

export interface MatchState {
  mode: 'ffa' | 'duo';
  killGoal: number;
  timeLimit: number;
  roundsToWin: number;
  phase: MatchPhase;
  t: number;
  clock: number;
  round: number;
  roundWins: [number, number];
  lastRound: 0 | 1 | -1 | null;
  winner: number[] | null;
  p: Record<number, PlayerState>;
}

export interface Award { id: string; slot: number; title: string; line: string }

type Stat = 'houses' | 'longestThrow' | 'closeCall' | 'revives';

const fresh = (team: 0 | 1): PlayerState => ({
  team, alive: true, down: false, spectator: false, present: true, respawnIn: 0, bleed: 0, shield: 0,
  score: 0, kills: 0, deaths: 0, assists: 0, damage: 0, fireDamage: 0, houses: 0, longestThrow: 0, hitsTaken: 0,
  revives: 0, closeCall: 0, hurtBy: {}, lastKiller: -1,
});

export class Match {
  s: MatchState;
  /** A player is back in the fight (respawned, or a new round): put them at a spawn with full health. */
  onRespawn?: (slot: number) => void;
  /** A round or the match ended. */
  onRound?: (winnerTeam: 0 | 1 | -1) => void;
  onOver?: (winners: number[]) => void;

  constructor(cfg: MatchCfg) {
    const p: Record<number, PlayerState> = {};
    for (const slot of cfg.slots) p[slot] = fresh(cfg.teams[slot] ?? 0);
    this.s = {
      mode: cfg.mode, killGoal: cfg.killGoal ?? 15, timeLimit: cfg.timeLimit ?? 360, roundsToWin: cfg.roundsToWin ?? 4,
      phase: 'countdown', t: 0, clock: 0, round: 1, roundWins: [0, 0], lastRound: null, winner: null, p,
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

  addScore(slot: number, n: number): void {
    const p = this.s.p[slot];
    if (p) { p.score += n; this.checkGoal(); }
  }

  /** `victim` was killed by `by` (-1: the world, the storm, a fall). */
  kill(victim: number, by: number, _spell: string): void {
    const v = this.s.p[victim];
    if (!v || !v.alive || this.s.phase !== 'live') return;
    v.alive = false;
    v.deaths++;
    v.lastKiller = by;
    const killer = by >= 0 && by !== victim ? this.s.p[by] : undefined;
    if (killer) { killer.kills++; killer.score++; }
    else if (this.s.mode === 'ffa') v.score--;
    for (const [k, t] of Object.entries(v.hurtBy)) {
      const s = Number(k);
      if (s !== by && s !== victim && this.s.clock - t <= ASSIST_WINDOW && this.s.p[s]) this.s.p[s].assists++;
    }
    v.hurtBy = {};
    if (this.s.mode === 'ffa') {
      const dog = underdog(Object.fromEntries(this.players.map(([s, p]) => [s, p.score])));
      v.respawnIn = RESPAWN * (dog === victim ? 0.85 : 1);
      this.checkGoal();
    } else {
      v.down = true;
      v.bleed = BLEED_OUT;
      this.checkRound();
    }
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
    if (this.s.mode === 'duo' && this.s.phase !== 'countdown') { p.spectator = true; p.alive = false; }
    else { p.spectator = false; p.alive = true; p.shield = SHIELD; }
  }

  leave(slot: number): void {
    const p = this.s.p[slot];
    if (!p) return;
    p.present = false;
    p.alive = false;
    p.down = false;
    if (this.s.mode === 'duo') this.checkRound();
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
      if (s.t >= COUNTDOWN) { s.phase = 'live'; s.t = 0; }
      return;
    }
    if (s.phase === 'round-over') {
      if (s.t >= ROUND_BREAK) this.newRound();
      return;
    }
    s.clock += dt;
    for (const [slot, p] of this.players) {
      if (p.shield > 0) p.shield = Math.max(0, p.shield - dt);
      if (s.mode === 'ffa' && !p.alive && !p.spectator) {
        p.respawnIn -= dt;
        if (p.respawnIn <= 0) { p.alive = true; p.shield = SHIELD; this.onRespawn?.(slot); }
      }
      if (p.down) {
        p.bleed -= dt;
        if (p.bleed <= 0) { p.down = false; p.bleed = 0; }
      }
    }
    if (s.mode === 'ffa' && s.clock >= s.timeLimit) {
      const top = Math.max(...this.players.map(([, p]) => p.score));
      this.finish(this.players.filter(([, p]) => p.score === top).map(([k]) => k));
    }
    if (s.mode === 'duo' && s.clock >= ROUND_TIME * s.round) {
      const up = (team: 0 | 1) => this.players.filter(([, p]) => p.team === team && p.alive).length;
      this.endRound(up(0) > up(1) ? 0 : up(1) > up(0) ? 1 : -1);
    }
  }

  podium(): { order: number[]; awards: Award[] } {
    const ps = this.players;
    const win = new Set(this.s.winner ?? []);
    const order = ps.slice().sort(([a, pa], [b, pb]) =>
      (Number(win.has(b)) - Number(win.has(a))) || (pb.score - pa.score) || (pb.kills - pa.kills) || (pa.deaths - pb.deaths) || (pb.damage - pa.damage)).map(([k]) => k);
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

  private checkGoal(): void {
    if (this.s.mode !== 'ffa' || this.s.phase !== 'live') return;
    const done = this.players.filter(([, p]) => p.score >= this.s.killGoal);
    if (done.length) this.finish(done.map(([k]) => k));
  }

  private checkRound(): void {
    if (this.s.mode !== 'duo' || this.s.phase !== 'live') return;
    const standing = (team: 0 | 1) => this.players.some(([, p]) => p.team === team && p.alive && !p.spectator);
    const a = standing(0), b = standing(1);
    if (a && b) return;
    this.endRound(a ? 0 : b ? 1 : -1);
  }

  private endRound(team: 0 | 1 | -1): void {
    const s = this.s;
    s.lastRound = team;
    if (team !== -1) s.roundWins[team]++;
    this.onRound?.(team);
    if (team !== -1 && s.roundWins[team] >= s.roundsToWin) {
      this.finish(this.players.filter(([, p]) => p.team === team).map(([k]) => k));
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
