import { slowMoScale } from '../combat/Juice';

export interface System {
  /** Fixed-step update, dt in seconds (always FIXED_DT). */
  update?(dt: number): void;
  /** Per-frame, alpha = interpolation factor into the next fixed step. */
  render?(alpha: number, dt: number): void;
}

export const FIXED_DT = 1 / 60;
const MAX_FRAME = 0.1;
/** A repeating error is logged again after this long (ms). */
const LOG_AGAIN = 10_000;
/** Kinds of error told on screen at most (then only the count of repeats grows). */
const MAX_KINDS = 12;

/** What an error is called: its name and message; a thrown object by its contents. */
export function errorKey(e: unknown): string {
  if (e instanceof Error) return `${e.name}: ${e.message}`;
  if (e && typeof e === 'object') { try { return JSON.stringify(e); } catch { /* circular */ } }
  return String(e);
}

/**
 * How many fixed steps the accumulator holds, and what is left. A hair of tolerance, so a frame of exactly 1/60 s
 * (or 1/30 s) never takes 0 steps then 2 from floating-point drift: a recorded trailer stays perfectly even.
 */
export function drainSteps(acc: number): { steps: number; rest: number } {
  let steps = 0;
  while (acc >= FIXED_DT - 1e-9) { acc -= FIXED_DT; steps++; }
  return { steps, rest: acc };
}

/** Fixed-timestep loop with variable-rate rendering. Pauses when the tab is hidden. */
export class Game {
  private readonly systems: System[] = [];
  private accumulator = 0;
  private last = 0;
  private running = false;
  paused = false;
  /** Smoothed frames per second, for the debug readout. */
  fps = 0;
  /** Seconds of simulation freeze remaining (hit-stop). */
  hitStop = 0;
  /** Seconds (real) of slow motion remaining: a boss's death (Juice.slowMoScale sets the speed). */
  slowMo = 0;
  /**
   * In a multiplayer session: the world is shared, so it never stops or slows for one player (a menu, a hit-stop and
   * slow motion are only how this screen draws it), and a hidden tab keeps it going on a background timer.
   */
  online = false;
  /**
   * Told of an error a system threw (once per kind of error): the loop carries on past it. One throw used to end the
   * loop for good, a black title screen and an empty lobby on a friend's laptop (2026-11-23).
   */
  onError: ((e: unknown) => void) | null = null;
  /** True once a system's update has thrown: the world may be half-updated, so main.ts stops autosaving it. */
  faulted = false;
  /** Each kind of error: when it was last logged (it is logged again every LOG_AGAIN ms while it repeats). */
  private readonly told = new Map<string, number>();
  private ticker: Worker | null = null;

  add(system: System): this {
    this.systems.push(system);
    return this;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.last = 0;
    });
    requestAnimationFrame(this.frame);
  }

  /** Synchronously runs fixed updates for `seconds` of simulated time (tests and scripted checks). */
  advance(seconds: number): void {
    const steps = Math.round(seconds / FIXED_DT);
    for (let i = 0; i < steps; i++) for (const s of this.systems) try { s.update?.(FIXED_DT); } catch (e) { this.faulted = true; this.report(e); }
  }

  /** Runs `seconds` of the world without drawing it (a hidden host tab): at most a second at once. */
  tick(seconds: number): void {
    this.accumulator += Math.min(1, Math.max(0, seconds));
    while (this.accumulator >= FIXED_DT - 1e-9) {
      for (const s of this.systems) try { s.update?.(FIXED_DT); } catch (e) { this.faulted = true; this.report(e); }
      this.accumulator -= FIXED_DT;
    }
  }

  /**
   * While online and hidden, a Worker's timer (not throttled like the page's) keeps the world running at ~30 Hz: the
   * host's mobs, the match clock and the messages don't stop when its player looks at another tab.
   */
  background(on: boolean): void {
    if (!on) { this.ticker?.terminate(); this.ticker = null; return; }
    if (this.ticker || typeof Worker === 'undefined') return;
    const src = 'setInterval(() => postMessage(0), 33);';
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    this.ticker = new Worker(url);
    // (The worker has its script once made: the URL goes at once, or each session start kept one alive. 2026-11-22)
    URL.revokeObjectURL(url);
    let last = performance.now();
    this.ticker.onmessage = () => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      if (document.hidden && this.online) { this.tick(dt); this.last = 0; }
    };
  }

  private report(e: unknown): void {
    const key = errorKey(e);
    const now = performance.now();
    const last = this.told.get(key);
    if (last !== undefined) {
      // (Still happening: said again now and then, so a check started later still sees it.)
      if (now - last >= LOG_AGAIN) { this.told.set(key, now); console.error(e); }
      return;
    }
    // (An error whose text changes each time, an index, an id: told up to a point, then only logged.)
    if (this.told.size >= MAX_KINDS) return;
    this.told.set(key, now);
    console.error(e);
    this.onError?.(e);
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    if (this.last === 0) this.last = now;
    const frameDt = Math.min(MAX_FRAME, (now - this.last) / 1000);
    this.last = now;
    if (frameDt > 0) this.fps += (1 / frameDt - this.fps) * 0.05;
    // (Slow motion slows the world and its animation alike; it runs out in real time.)
    const scale = slowMoScale(this.slowMo);
    if (this.slowMo > 0) this.slowMo -= frameDt;
    const dt = this.online ? frameDt : frameDt * scale;
    if (this.hitStop > 0 && !this.online) {
      this.hitStop -= frameDt;
    } else if (!this.paused || this.online) {
      if (this.hitStop > 0) this.hitStop -= frameDt;
      this.accumulator += dt;
      const { steps, rest } = drainSteps(this.accumulator);
      this.accumulator = rest;
      for (let i = 0; i < steps; i++) for (const s of this.systems) try { s.update?.(FIXED_DT); } catch (e) { this.faulted = true; this.report(e); }
    }
    const alpha = Math.max(0, this.accumulator) / FIXED_DT;
    for (const s of this.systems) try { s.render?.(alpha, dt); } catch (e) { this.report(e); }
    requestAnimationFrame(this.frame);
  };
}
