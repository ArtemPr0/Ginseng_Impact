/**
 * "The typo wave" in the running game (round 11): the knock on the drowned church's door, the warning, the waves down
 * the church street, the tracker row, the win's ring of fire and purse, the loss. The schedule is TypoWave's; the
 * typos come through the fight's capped spawner (CombatSystem.waveStep, the Alley of Graves' own code). Alone or as
 * the host this runs the wave; a guest asks the host with its knock and follows the host's word ('typos' world
 * events), as a guest's challenge to Yung Lune does.
 */
import { runnerOf } from '../combat/Typos';
import { ENEMY_DEFS, type EnemyDef, type TypoKind } from '../data/enemies';
import { ASCII } from '../data/world';
import { COOLDOWN, HUNT, liveCap, REWARD, RING, SPAWNS, spawnEvery, TypoWave, waveKind, WAVES } from './TypoWave';

/** The prompt at the church door. */
export const KNOCK = 'Knock on the church door';
/** The tracker row's title. */
const TITLE = 'The typo wave';
/** How often, at most, the host tells its friends how many are left (s). */
const TELL_EVERY = 0.4;

const NONE: Array<{ title: string; objective: string }> = [];
type Place = { x: number; z: number };
const inRealm = (p: Place): boolean => Math.hypot(p.x - ASCII.x, p.z - ASCII.z) < ASCII.radius;

export interface TypoWaveDeps {
  /** The fight's side of it (CombatSystem): the wave's pack, the typos called up, the ring of fire. */
  combat: {
    onWaveCancel: (() => void) | null;
    beginWave(ground: { x: number; z: number; r: number }): void;
    waveStep(dt: number, cap: number, every: () => number, make: (() => unknown) | null): unknown;
    readonly waveAlive: number;
    endWave(): void;
    cancelWave(): void;
    callUp(def: EnemyDef, x: number, z: number, hunt: number): unknown;
    fireRing(x: number, z: number, r: number, count: number): void;
  };
  hud: { announce(text: string, opts?: { seconds?: number; priority?: number }): void };
  /** Whether a typo of this shirt can be spawned (its body's file is there). */
  has(kind: TypoKind): boolean;
  /** Every player: this hero first, then the co-op friends; `down`: fallen and waiting to be got up. */
  players(): ReadonlyArray<{ x: number; z: number; down: boolean }>;
  quality(): 'high' | 'low';
  /** In a co-op session with friends; a guest in one (the host runs the wave); in a PvP match (no wave). */
  coop(): boolean;
  guest(): boolean;
  versus(): boolean;
  /** Tells the others in the session (the 'typos' world event). */
  send(st: string, at?: number[]): void;
  /** Into the purse and the bag. */
  pay(coins: number): void;
  give(item: string): void;
  sound?(what: 'knock' | 'wave' | 'won' | 'lost'): void;
  rnd?: () => number;
}

export class TypoWaveEvent {
  /** The wave this machine runs (alone, or as the host). */
  readonly wave = new TypoWave();
  /** A guest's view of the host's wave (null: none running that this screen was told of). */
  private seen: { phase: 'warning' | 'wave'; wave: number; left: number } | null = null;
  /** A guest: seconds the host's door is still quiet, as far as this screen knows. */
  private quiet = 0;
  /** How many have come this event (their shirts and their places go round by it). */
  private count = 0;
  /** What the host last told its friends, and how long ago. */
  private told = '';
  private toldFor = 0;
  private readonly rnd: () => number;
  private readonly every = (): number => spawnEvery(this.rnd);
  private readonly next = (): unknown => this.callNext();

  constructor(private readonly d: TypoWaveDeps) {
    this.rnd = d.rnd ?? Math.random;
    d.combat.onWaveCancel = () => this.cancelled();
  }

  /** True when the typos have a body to wear (no file, no typo, no wave). */
  private canRun(): boolean {
    return waveKind(0, this.d.has) !== null;
  }

  /** The prompt at the church door, or null when a knock would do nothing. */
  label(): string | null {
    const d = this.d;
    if (d.versus() || !this.canRun()) return null;
    if (d.guest()) return this.seen || this.quiet > 0 ? null : KNOCK;
    return this.wave.ready ? KNOCK : null;
  }

  /** F at the door: the wave starts; a guest asks the host for it. */
  knock(): void {
    const d = this.d;
    if (d.versus() || !this.canRun()) return;
    if (d.guest()) { d.sound?.('knock'); d.send('challenge'); return; }
    this.begin();
  }

  /**
   * True while this screen's hero is in the wave's realm: its banners and its sounds are for there (a guest's knock
   * can run it while the host is elsewhere).
   */
  private here(): boolean {
    const me = this.d.players()[0];
    return !!me && inRealm(me);
  }

  private begin(): boolean {
    const d = this.d;
    if (d.versus() || !this.canRun() || !this.wave.start()) return false;
    this.count = 0;
    this.told = '';
    d.combat.beginWave({ x: ASCII.x, z: ASCII.z, r: ASCII.radius });
    if (this.here()) {
      d.sound?.('knock');
      d.hud.announce('Something stirs behind the church door', { seconds: 3 });
    }
    d.send('warn');
    return true;
  }

  /** Per step. */
  update(dt: number): void {
    const d = this.d;
    this.quiet = Math.max(0, this.quiet - dt);
    if (d.guest()) return;
    // (Alone again after a session: the old host's wave is not this screen's any more.)
    this.seen = null;
    const w = this.wave;
    if (w.phase === 'idle') return;
    let here = 0, standing = 0;
    for (const p of d.players()) if (inRealm(p)) { here++; if (!p.down) standing++; }
    const news = w.update(dt, { alive: w.active ? d.combat.waveAlive : 0, present: here > 0, wiped: here > 0 && standing === 0 });
    if (news === 'failed') { this.lost(); return; }
    if (news === 'won') { this.won(); return; }
    if (news === 'wave') {
      if (this.here()) {
        d.sound?.('wave');
        d.hud.announce(`The typos · wave ${w.wave + 1} of ${WAVES.length}`);
      }
      this.tell(0, true);
    }
    if (w.phase !== 'wave' && w.phase !== 'rest') return;
    // The fight's capped spawner lets them through, one at a time, up to what this machine (and the session) can draw.
    d.combat.waveStep(dt, liveCap(d.quality(), d.coop()), this.every, w.toCome > 0 ? this.next : null);
    this.tell(dt, false);
  }

  /** The next typo of the wave: its shirt and its place by its number, a runner when its turn says so. */
  private callNext(): unknown {
    const d = this.d, w = this.wave;
    const kind = waveKind(this.count, d.has);
    if (!kind) return null;
    const at = SPAWNS[this.count % SPAWNS.length];
    const def = w.nextRuns ? runnerOf(ENEMY_DEFS[kind]) : ENEMY_DEFS[kind];
    const e = d.combat.callUp(def, at.x + (this.rnd() - 0.5) * 1.6, at.z + (this.rnd() - 0.5) * 1.6, HUNT);
    if (e) { w.spawned(); this.count++; }
    return e ?? null;
  }

  /** The host's word to its friends on the wave and how many are left of it: as a wave starts, and when the count moves. */
  private tell(dt: number, now: boolean): void {
    const w = this.wave;
    if (w.phase !== 'wave') return;
    this.toldFor += dt;
    const left = w.remaining(this.d.combat.waveAlive);
    const key = `${w.wave}:${left}`;
    if (key === this.told || (!now && this.toldFor < TELL_EVERY)) return;
    this.told = key;
    this.toldFor = 0;
    this.d.send('wave', [w.wave + 1, left]);
  }

  private won(): void {
    const d = this.d;
    // (Its dead burn away where they lie.)
    d.combat.endWave();
    d.send('won');
    this.reward();
  }

  /** The win on this screen: a ring of fire round the hero and the purse, for whoever is in the realm for it. */
  private reward(): void {
    const d = this.d;
    const me = d.players()[0];
    if (!me || !inRealm(me)) return;
    d.sound?.('won');
    d.hud.announce('The typos burn');
    d.combat.fireRing(me.x, me.z, RING.r, RING.count);
    d.pay(REWARD.coins);
    d.give(REWARD.item);
  }

  private lost(): void {
    // (The pack is taken out of the world; the fight tells cancelled(), which finds the wave already lost.)
    this.d.combat.cancelWave();
    this.sayLost();
  }

  /** The fight cancelled the wave itself: nobody left in its realm after a portal or the fog, a PvP match. */
  private cancelled(): void {
    if (this.wave.fail()) this.sayLost();
  }

  private sayLost(): void {
    const d = this.d;
    d.send('failed');
    // (With friends, a host away from the realm hears nothing of it, as a guest there does not. Alone the wave was
    // this hero's own, and walking out of the realm is what lost it: they are told where they come out.)
    if (d.coop() && !this.here()) return;
    d.sound?.('lost');
    d.hud.announce('The typos go back under the church', { seconds: 2.5 });
  }

  /**
   * A 'typos' world event from the session. On the host: a guest's knock ('challenge': the wave starts, or the guest is
   * told how long the door stays quiet). On a guest: the host's wave as it goes ('warn', 'wave' [which, how many
   * left], 'won', 'failed', 'quiet' [seconds]). A win or a loss this screen saw no wave of (a kept word replayed to a
   * late joiner) is nothing: no purse for a fight they missed.
   */
  worldEvent(st: string, at?: number[]): void {
    const d = this.d;
    if (!d.guest()) {
      if (st !== 'challenge') return;
      if (this.wave.ready) this.begin();
      else if (this.wave.phase === 'cooldown') d.send('quiet', [Math.ceil(this.wave.left)]);
      return;
    }
    const me = d.players()[0];
    const near = !!me && inRealm(me);
    switch (st) {
      case 'warn':
        this.seen = { phase: 'warning', wave: 0, left: 0 };
        this.quiet = 0;
        if (near) d.hud.announce('Something stirs behind the church door', { seconds: 3 });
        break;
      case 'wave': {
        const n = at?.[0], left = at?.[1];
        if (n === undefined || left === undefined || !Number.isInteger(n) || n < 1 || n > WAVES.length || !Number.isFinite(left) || left < 0) return;
        if (near && (this.seen?.phase !== 'wave' || this.seen.wave !== n)) { d.sound?.('wave'); d.hud.announce(`The typos · wave ${n} of ${WAVES.length}`); }
        this.seen = { phase: 'wave', wave: n, left: Math.round(left) };
        this.quiet = 0;
        break;
      }
      case 'won':
        if (!this.seen) return;
        this.seen = null;
        this.quiet = COOLDOWN.won;
        this.reward();
        break;
      case 'failed':
        if (!this.seen) return;
        this.seen = null;
        this.quiet = COOLDOWN.failed;
        if (near) d.hud.announce('The typos go back under the church', { seconds: 2.5 });
        break;
      case 'quiet': {
        const s = at?.[0];
        if (s === undefined || !Number.isFinite(s) || s <= 0) return;
        this.quiet = Math.min(COOLDOWN.won, s);
        if (near) d.hud.announce('The church door is still', { seconds: 1.5 });
        break;
      }
      default: break;
    }
  }

  /** Whether a wave is on: the host's own (its warning and rests too), or the one the host has told a guest of. */
  get on(): boolean {
    return this.wave.active || this.seen !== null;
  }

  /** The wave's row on the quest tracker, for a hero in its realm (none when no wave runs). */
  tracker(): Array<{ title: string; objective: string }> {
    const d = this.d;
    const guest = d.guest();
    // (Asked every step: nothing is made while no wave runs.)
    if (guest ? !this.seen : !this.wave.active) return NONE;
    const me = d.players()[0];
    if (!me || !inRealm(me)) return NONE;
    const row = (objective: string) => [{ title: TITLE, objective }];
    const N = WAVES.length;
    if (guest) {
      const s = this.seen!;
      return row(s.phase === 'warning' ? 'They are coming' : `Wave ${s.wave} of ${N} · ${s.left} left`);
    }
    const w = this.wave;
    switch (w.phase) {
      case 'warning': return row(`They are coming · ${Math.max(1, Math.ceil(w.left - 1e-6))}`);
      case 'wave': return row(`Wave ${w.wave + 1} of ${N} · ${w.remaining(d.combat.waveAlive)} left`);
      case 'rest': return row(`Wave ${w.wave + 2} of ${N} is coming`);
      default: return NONE;
    }
  }
}
