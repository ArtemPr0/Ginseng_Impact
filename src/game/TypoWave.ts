/**
 * "The typo wave" (round 11; ztryfu's "typos wave test", DhGcxAGzOlX): knock on the drowned church's door in the Glyph
 * Gorge and the typos come down the church street at you, about 5, then 15, then a packed horde of 40, some of them
 * running. Pure schedule and state: what comes when, how many may stand at once, when it is won or lost. The driver
 * (TypoWaveEvent) spawns, announces and pays; the fight's capped spawner (CombatSystem.waveStep, Typos.spawnGate) lets
 * them through.
 */
import type { TypoKind } from '../data/enemies';
import { ASCII } from '../data/world';

/** The waves: how many come, and the share of them that run (bent forward, arms out: Typos.runnerOf). */
export const WAVES = [{ count: 5, runners: 0 }, { count: 15, runners: 0.25 }, { count: 40, runners: 0.4 }] as const;
/**
 * The most that stand at once (each is its own skinned body: no instancing for rigged mobs), refilled as they fall:
 * by the machine's quality, and in co-op (the host's mob snapshots: NetGame MOBS_PER_MSG). Measured in the Gorge
 * (scripts/perf/play/typo-horde.js, 2026-12-25): 48 typos in view cost +1.7 ms a frame on High, +1.3 ms on Low.
 */
export const TYPO_CAP = { high: 36, low: 18, coop: 20 } as const;
/** Seconds between the knock and the first of them. */
export const WARNING = 5;
/** One comes every so many seconds (between the two). */
export const SPAWN_EVERY = [0.35, 0.6] as const;
/** A breath between a wave's last body falling and the next wave (s). */
export const REST = 2.5;
/** Seconds before the door answers again, after a win and after a loss. */
export const COOLDOWN = { won: 300, failed: 45 } as const;
export const REWARD = { coins: 120, item: 'moon-dew' } as const;
/** The win's ring of fire round each hero: its radius (m) and its tongues. */
export const RING = { r: 6, count: 28 } as const;
/** The church door (the knock: F within `range`), and where they come out: beside both its corners and at the door. */
export const DOOR = { x: ASCII.x, z: ASCII.z + 47.2, range: 3 } as const;
export const SPAWNS: ReadonlyArray<{ x: number; z: number }> = [{ x: ASCII.x - 10, z: ASCII.z + 48 }, { x: ASCII.x + 10, z: ASCII.z + 48 }, { x: ASCII.x, z: ASCII.z + 47.5 }];
/** How far off a wave's typo is after you (m): the whole of the ground its leash lets it walk. */
export const HUNT = 90;
/** The shirts the horde wears, in the order they come (the reel: striped most of all, teal, yellow, red, blue). */
const SHIRTS: readonly TypoKind[] = ['typo', 'typo-teal', 'typo', 'typo-gold', 'typo-red', 'typo', 'typo-teal', 'typo-blue', 'typo', 'typo-gold'];

/** The most typos alive at once: the machine's own cap, and no more than co-op's when friends are in. */
export function liveCap(quality: 'high' | 'low', coop: boolean): number {
  return coop ? Math.min(TYPO_CAP.coop, TYPO_CAP[quality]) : TYPO_CAP[quality];
}

/** Seconds to the next one. */
export function spawnEvery(rnd: () => number = Math.random): number {
  return SPAWN_EVERY[0] + rnd() * (SPAWN_EVERY[1] - SPAWN_EVERY[0]);
}

/** Whether the `i`th (from 0) to come of wave `wave` runs: its share of runners, spread evenly through the wave. */
export function isRunner(wave: number, i: number): boolean {
  const share = WAVES[wave]?.runners ?? 0;
  return Math.round((i + 1) * share) > Math.round(i * share);
}

/** How many of wave `wave` run. */
export function runnersIn(wave: number): number {
  const w = WAVES[wave];
  return w ? Math.round(w.count * w.runners) : 0;
}

/** The shirt of the `i`th typo of the event: the next in the order that `has` a body made (null: none has). */
export function waveKind(i: number, has: (kind: TypoKind) => boolean): TypoKind | null {
  for (let k = 0; k < SHIRTS.length; k++) {
    const kind = SHIRTS[(i + k) % SHIRTS.length];
    if (has(kind)) return kind;
  }
  return null;
}

export type WavePhase = 'idle' | 'warning' | 'wave' | 'rest' | 'cooldown';
/** What a step brought: a wave begins, the event is won, it is lost. */
export type WaveNews = 'wave' | 'won' | 'failed' | null;

export class TypoWave {
  phase: WavePhase = 'idle';
  /** The wave running or about to (from 0), and how many of it have come. */
  wave = 0;
  came = 0;
  /** Seconds left of the warning, the breath between waves, or the cooldown. */
  left = 0;

  /** From the knock to the win or the loss. */
  get active(): boolean {
    return this.phase === 'warning' || this.phase === 'wave' || this.phase === 'rest';
  }

  /** The door answers a knock. */
  get ready(): boolean {
    return this.phase === 'idle';
  }

  /** How many this wave still sends. */
  get toCome(): number {
    return this.phase === 'wave' ? WAVES[this.wave].count - this.came : 0;
  }

  /** Whether the next to come runs. */
  get nextRuns(): boolean {
    return isRunner(this.wave, this.came);
  }

  /** How many of this wave are left to kill, with `alive` of them standing. */
  remaining(alive: number): number {
    return this.phase === 'wave' ? this.toCome + alive : 0;
  }

  /** The knock: the warning starts. False while one runs or the door is quiet. */
  start(): boolean {
    if (!this.ready) return false;
    this.phase = 'warning';
    this.wave = 0;
    this.came = 0;
    this.left = WARNING;
    return true;
  }

  /** One more of this wave has come. */
  spawned(): void {
    this.came++;
  }

  /** Lost (nobody left in the realm, a wipe, a cancel): the short cooldown. False when none was running. */
  fail(): boolean {
    if (!this.active) return false;
    this.phase = 'cooldown';
    this.left = COOLDOWN.failed;
    return true;
  }

  /**
   * One step, with `alive` of the pack standing, whether any player is `present` in the realm and whether the party
   * is `wiped`. Returns what it brought.
   */
  update(dt: number, s: { alive: number; present: boolean; wiped: boolean }): WaveNews {
    if (this.phase === 'idle') return null;
    if (this.phase === 'cooldown') {
      this.left -= dt;
      if (this.left <= 0) { this.left = 0; this.phase = 'idle'; }
      return null;
    }
    if (!s.present || s.wiped) { this.fail(); return 'failed'; }
    if (this.phase === 'wave') {
      if (this.came < WAVES[this.wave].count || s.alive > 0) return null;
      if (this.wave >= WAVES.length - 1) { this.phase = 'cooldown'; this.left = COOLDOWN.won; return 'won'; }
      this.phase = 'rest';
      this.left = REST;
      return null;
    }
    this.left -= dt;
    if (this.left > 0) return null;
    if (this.phase === 'rest') this.wave++;
    this.phase = 'wave';
    this.came = 0;
    this.left = 0;
    return 'wave';
  }
}
