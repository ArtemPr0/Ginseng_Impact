import { afterEach, describe, expect, it, vi } from 'vitest';
import { FIXED_DT, Game } from './Game';

/** A game whose frames are driven by hand: `step(ms)` runs one frame that many milliseconds after the last. */
function harness() {
  let queued: ((now: number) => void) | null = null;
  let now = 1000;
  vi.stubGlobal('requestAnimationFrame', (cb: (now: number) => void) => { queued = cb; return 1; });
  vi.stubGlobal('document', { addEventListener() {}, hidden: false });
  vi.spyOn(performance, 'now').mockReturnValue(now);
  const game = new Game();
  let updates = 0;
  let rendered = 0;
  game.add({ update: () => { updates++; }, render: (_a, dt) => { rendered += dt; } });
  game.start();
  return {
    game,
    step(ms: number) { now += ms; queued!(now); },
    get updates() { return updates; },
    get rendered() { return rendered; },
  };
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Game slow motion', () => {
  it('runs the world at full speed normally', () => {
    const h = harness();
    for (let i = 0; i < 6; i++) h.step(50);
    expect(h.updates).toBe(18);
  });

  it('slows the simulation and the animation while slow motion lasts, then comes back', () => {
    const h = harness();
    h.game.slowMo = 1.2;
    for (let i = 0; i < 6; i++) h.step(50);
    // A third of the speed or less: 18 steps at full speed.
    expect(h.updates).toBeLessThanOrEqual(6);
    expect(h.rendered).toBeLessThan(0.3 * 0.5);
    for (let i = 0; i < 40; i++) h.step(50);
    expect(h.game.slowMo).toBeLessThanOrEqual(0);
    const before = h.updates;
    for (let i = 0; i < 6; i++) h.step(50);
    expect(h.updates - before).toBe(18);
  });
});

describe('Game online (a shared world)', () => {
  it('keeps the world at full speed through slow motion and hit-stop, which stay visual', () => {
    const h = harness();
    h.game.online = true;
    h.game.slowMo = 1.2;
    h.game.hitStop = 0.2;
    for (let i = 0; i < 6; i++) h.step(50);
    expect(h.updates).toBe(18);
  });

  it('keeps simulating while paused (a menu over a running world)', () => {
    const h = harness();
    h.game.online = true;
    h.game.paused = true;
    for (let i = 0; i < 6; i++) h.step(50);
    expect(h.updates).toBe(18);
  });

  it('catches up by real time on a background tick (a hidden tab), at most a second at once', () => {
    const h = harness();
    h.game.online = true;
    h.game.tick(0.5);
    expect(h.updates).toBe(30);
    h.game.tick(5);
    expect(h.updates).toBe(90);
  });
});

describe('the background ticker (review 2026-11-22: a Blob URL leaked per session)', () => {
  it('releases the script URL it made for the worker, every time it starts', () => {
    const made: string[] = [], revoked: string[] = [];
    let n = 0;
    vi.stubGlobal('Worker', class { onmessage: unknown = null; terminate() {} });
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => { const u = `blob:${n++}`; made.push(u); return u; });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u: string) => { revoked.push(u); });
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('document', { addEventListener() {}, hidden: false });
    const g = new Game();
    for (let i = 0; i < 3; i++) { g.background(true); g.background(false); }
    expect(made.length).toBe(3);
    expect(revoked).toEqual(made);
    vi.unstubAllGlobals();
  });
});

describe('a frame that throws (2026-11-23: a friend\'s laptop sat on a black title screen, the lobby an empty box)', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  const loop = () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { frames.push(f); return frames.length; });
    vi.stubGlobal('document', { addEventListener: () => undefined, hidden: false });
    vi.spyOn(performance, 'now').mockReturnValue(0);
    const g = new Game();
    const errors: unknown[] = [];
    g.onError = (e) => errors.push(e);
    return { g, frames, errors };
  };

  it('keeps the loop going, runs the other systems (update and render), and reports the error once', () => {
    const { g, frames, errors } = loop();
    let rendered = 0, updated = 0;
    g.add({ update: () => { throw new Error('boom up'); }, render: () => { throw new Error('boom'); } });
    g.add({ update: () => { updated++; }, render: () => { rendered++; } });
    g.start();
    for (let i = 1; i <= 3; i++) frames.at(-1)!(i * 20);
    expect(frames.length).toBe(4);
    expect(rendered).toBe(3);
    expect(updated).toBeGreaterThanOrEqual(2); // (the first frame only sets the clock)
    expect(errors).toHaveLength(2);
    expect(g.faulted).toBe(true);
  });

  it('a drawing error leaves the world sound (autosave goes on); an update error does not', () => {
    const { g, frames } = loop();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    g.add({ render: () => { throw new Error('draw'); } });
    g.start();
    frames.at(-1)!(20);
    expect(g.faulted).toBe(false);
  });

  it('a hidden host tab ticks on past a throw, and drains its time', () => {
    const { g } = loop();
    let after = 0;
    g.add({ update: () => { throw new Error('boom'); } });
    g.add({ update: () => { after++; } });
    g.tick(0.5);
    expect(after).toBe(30);
    g.advance(0.5);
    expect(after).toBe(60);
  });

  it('logs a repeating error again now and then, and stops telling new kinds after many', () => {
    const { g, errors } = loop();
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let n = 0;
    g.add({ update: () => { throw new Error('same'); } });
    g.tick(1);
    expect(log).toHaveBeenCalledTimes(1);
    vi.mocked(performance.now).mockReturnValue(11_000);
    g.tick(0.1);
    expect(log).toHaveBeenCalledTimes(2);
    expect(errors).toHaveLength(1);
    const h = new Game(); const told: unknown[] = []; h.onError = (e) => told.push(e);
    h.add({ update: () => { throw new RangeError('index ' + n++); } });
    h.tick(1); h.tick(1); h.tick(1);
    expect(told.length).toBeLessThanOrEqual(20);
    log.mockRestore();
  });

  it('names thrown objects by their contents, not [object Object]', () => {
    const { g, errors } = loop();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    g.add({ update: () => { throw { code: 'x' }; } });
    g.add({ update: () => { throw { type: 'y' }; } });
    g.tick(FIXED_DT);
    expect(errors).toHaveLength(2);
  });
});

describe('drainSteps (fixed steps from the accumulator)', () => {
  it('takes exactly one step per 1/60 s frame for minutes of frames, never 0 then 2', async () => {
    const { drainSteps, FIXED_DT: DT } = await import('./Game');
    let acc = 0;
    const counts = new Set<number>();
    for (let i = 0; i < 20000; i++) {
      acc += 1000 / 60 / 1000;
      const r = drainSteps(acc);
      counts.add(r.steps);
      acc = r.rest;
    }
    expect([...counts]).toEqual([1]);
    expect(DT).toBeCloseTo(1 / 60);
  });

  it('takes exactly two steps per 1/30 s frame (a 30 fps capture)', async () => {
    const { drainSteps } = await import('./Game');
    let acc = 0;
    const counts = new Set<number>();
    for (let i = 0; i < 20000; i++) {
      acc += (1000 / 30) / 1000;
      const r = drainSteps(acc);
      counts.add(r.steps);
      acc = r.rest;
    }
    expect([...counts]).toEqual([2]);
  });
});
