import { slowMoScale } from '../combat/Juice';

export interface System {
  /** Fixed-step update, dt in seconds (always FIXED_DT). */
  update?(dt: number): void;
  /** Per-frame, alpha = interpolation factor into the next fixed step. */
  render?(alpha: number, dt: number): void;
}

export const FIXED_DT = 1 / 60;
const MAX_FRAME = 0.1;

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
  private readonly told = new Set<string>();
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
    for (let i = 0; i < steps; i++) for (const s of this.systems) s.update?.(FIXED_DT);
  }

  /** Runs `seconds` of the world without drawing it (a hidden host tab): at most a second at once. */
  tick(seconds: number): void {
    this.accumulator += Math.min(1, Math.max(0, seconds));
    while (this.accumulator >= FIXED_DT - 1e-9) {
      for (const s of this.systems) s.update?.(FIXED_DT);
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
    const key = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    if (this.told.has(key)) return;
    this.told.add(key);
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
      while (this.accumulator >= FIXED_DT) {
        for (const s of this.systems) try { s.update?.(FIXED_DT); } catch (e) { this.report(e); }
        this.accumulator -= FIXED_DT;
      }
    }
    const alpha = this.accumulator / FIXED_DT;
    for (const s of this.systems) try { s.render?.(alpha, dt); } catch (e) { this.report(e); }
    requestAnimationFrame(this.frame);
  };
}
