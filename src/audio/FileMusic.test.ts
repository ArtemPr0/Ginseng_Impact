import { describe, expect, it } from 'vitest';
import { FILE_MUSIC, FileMusic, type Take } from './FileMusic';

/** Just enough of Web Audio: params that remember their automation, sources that remember start and stop. */
class Param {
  events: { kind: string; v: number; t: number }[] = [];
  constructor(public value: number) {}
  setValueAtTime(v: number, t: number): void { this.value = v; this.events.push({ kind: 'set', v, t }); }
  linearRampToValueAtTime(v: number, t: number): void { this.events.push({ kind: 'lin', v, t }); }
  setTargetAtTime(v: number, t: number): void { this.events.push({ kind: 'target', v, t }); }
  setValueCurveAtTime(c: Float32Array, t: number): void { this.events.push({ kind: 'curve', v: c[c.length - 1], t }); }
  cancelScheduledValues(t: number): void { this.events.push({ kind: 'cancel', v: 0, t }); }
  /** The last value it was sent toward. */
  get last(): number { return this.events.filter((e) => e.kind !== 'cancel' && e.kind !== 'curve').at(-1)?.v ?? this.value; }
}
class Node {
  out: Node[] = [];
  disconnected = false;
  connect(n: Node): Node { this.out.push(n); return n; }
  disconnect(): void { this.disconnected = true; }
}
class Gain extends Node { gain = new Param(1); }
class Source extends Node {
  buffer: { name: string } | null = null;
  starts: { t: number; offset: number; dur: number }[] = [];
  stops: number[] = [];
  start(t = 0, offset = 0, dur = Infinity): void { this.starts.push({ t, offset, dur }); }
  stop(t = 0): void { this.stops.push(t); }
}
class Ctx {
  currentTime = 10;
  gains: Gain[] = [];
  sources: Source[] = [];
  createGain(): Gain { const g = new Gain(); this.gains.push(g); return g; }
  createBufferSource(): Source { const s = new Source(); this.sources.push(s); return s; }
}

const LEN = 60;
const take = (name: string): Take => ({ buf: { name } as unknown as AudioBuffer, start: 0.5, end: 0.5 + LEN });
const flush = async (): Promise<void> => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

function rig(files: Record<string, string[]>, broken: string[] = []) {
  const ctx = new Ctx();
  const out = new Node();
  const loads: string[] = [];
  const unloads: string[] = [];
  const m = new FileMusic(ctx as unknown as BaseAudioContext, out as unknown as AudioNode,
    (slot) => { loads.push(slot); return Promise.resolve(broken.includes(slot) ? null : take(slot)); },
    (song) => files[song] ?? [],
    (slot) => { unloads.push(slot); });
  const step = async (seconds: number, every = 0.5): Promise<void> => {
    for (let s = 0; s < seconds; s += every) { ctx.currentTime += every; m.tick(ctx.currentTime); await flush(); }
  };
  const played = () => ctx.sources.filter((s) => s.starts.length).map((s) => ({ name: s.buffer!.name, ...s.starts[0] }));
  return { ctx, out, m, loads, unloads, step, played };
}

describe('FileMusic: a place\'s licensed tracks (the sound overhaul of 2026-11-19)', () => {
  it('plays a song\'s first take once it has loaded, from its trimmed start', async () => {
    const r = rig({ island: ['island', 'island-2'] });
    r.m.play('island', 2);
    r.m.tick(); await flush(); r.m.tick();
    expect(r.loads).toContain('island');
    const p = r.played();
    expect(p).toHaveLength(1);
    expect(p[0].name).toBe('island');
    expect(p[0].offset).toBeCloseTo(0.5);
    expect(p[0].dur).toBeCloseTo(LEN);
  });

  it('crossfades into the next take before the last one ends, and comes round again', async () => {
    const r = rig({ island: ['island', 'island-2'] });
    r.m.play('island', 2);
    r.m.tick(); await flush(); r.m.tick();
    const t0 = r.played()[0].t;
    await r.step(LEN * 2);
    const p = r.played();
    expect(p.map((x) => x.name).slice(0, 3)).toEqual(['island', 'island-2', 'island']);
    // Each starts XF seconds before the one before it ends: they overlap, with no gap and no double.
    expect(p[1].t).toBeCloseTo(t0 + LEN - FILE_MUSIC.xf, 5);
    expect(p[2].t).toBeCloseTo(p[1].t + LEN - FILE_MUSIC.xf, 5);
  });

  it('a song of one take loops on itself the same way', async () => {
    const r = rig({ frost: ['frost'] });
    r.m.play('frost', 1);
    r.m.tick(); await flush(); r.m.tick();
    await r.step(LEN * 1.5);
    const p = r.played();
    expect(p.map((x) => x.name)).toEqual(['frost', 'frost']);
    expect(p[1].t - p[0].t).toBeCloseTo(LEN - FILE_MUSIC.xf, 5);
  });

  it('fades the old song out as the new one comes in, then stops it', async () => {
    const r = rig({ island: ['island'], sunken: ['sunken'] });
    r.m.play('island', 2);
    r.m.tick(); await flush(); r.m.tick();
    const old = r.ctx.sources[0];
    r.m.play('sunken', 3);
    await r.step(5);
    expect(r.played().map((x) => x.name)).toEqual(['island', 'sunken']);
    expect(old.stops.length).toBeGreaterThan(0);
    expect(r.m.current).toBe('sunken');
  });

  it('asking for the song already playing changes nothing', async () => {
    const r = rig({ island: ['island'] });
    r.m.play('island', 2);
    r.m.tick(); await flush(); r.m.tick();
    r.m.play('island', 2);
    await r.step(3);
    expect(r.played()).toHaveLength(1);
  });

  it('a fight ducks the place\'s song under the fight\'s track and lets it back up after', async () => {
    const r = rig({ island: ['island'], fight: ['fight'] });
    r.m.play('island', 2);
    r.m.tick(); await flush(); r.m.tick();
    const deck = r.ctx.gains[0];
    r.m.layer('fight', 1);
    await r.step(2);
    expect(r.played().map((x) => x.name)).toEqual(['island', 'fight']);
    expect(deck.gain.last).toBeCloseTo(FILE_MUSIC.duck, 5);
    r.m.layer(null, 3);
    await r.step(1);
    expect(deck.gain.last).toBeCloseTo(1, 5);
  });

  it('skips a take that will not load, and stays silent (no throw) when none will', async () => {
    const r = rig({ vale: ['vale', 'vale-2'], dream: ['dream'] }, ['vale', 'dream']);
    r.m.play('vale', 1);
    await r.step(2);
    expect(r.played().map((x) => x.name)).toEqual(['vale-2']);
    r.m.play('dream', 1);
    await r.step(3);
    expect(r.played().map((x) => x.name)).toEqual(['vale-2']);
  });

  it('a take that would not load is tried again the next time its song is wanted, not given up for the run (review G8, round 10)', async () => {
    const broken = ['dream'];
    const r = rig({ dream: ['dream'], island: ['island'] }, broken);
    r.m.play('dream', 1);
    await r.step(3);
    expect(r.played()).toEqual([]);
    // (No fetch every frame while it is down: one try per time the song is asked for.)
    expect(r.loads.filter((s) => s === 'dream')).toHaveLength(1);
    broken.length = 0;
    r.m.play('island', 1);
    await r.step(1);
    r.m.play('dream', 1);
    await r.step(2);
    expect(r.played().map((x) => x.name)).toEqual(['island', 'dream']);
  });

  it('is idle with nothing wanted once the last fade has ended', async () => {
    const r = rig({ island: ['island'] });
    expect(r.m.idle).toBe(true);
    r.m.play('island', 1);
    r.m.tick(); await flush(); r.m.tick();
    expect(r.m.idle).toBe(false);
    r.m.play(null, 1);
    await r.step(3);
    expect(r.m.idle).toBe(true);
    expect(r.ctx.sources[0].stops.length).toBeGreaterThan(0);
  });

  describe('memory: a decoded three-minute take is ~70 MB, so only what plays and what is next stay decoded', () => {
    it('loads the next take a while before it is due, not at once and not at the last moment', async () => {
      const r = rig({ island: ['island', 'island-2'] });
      r.m.play('island', 2);
      r.m.tick(); await flush(); r.m.tick();
      await r.step(2);
      expect(r.loads).not.toContain('island-2');
      await r.step(LEN - FILE_MUSIC.xf - FILE_MUSIC.lead);
      expect(r.loads).toContain('island-2');
    });

    it('lets a take go once it has played out', async () => {
      const r = rig({ island: ['island', 'island-2', 'island-3'] });
      r.m.play('island', 2);
      r.m.tick(); await flush(); r.m.tick();
      await r.step(LEN + 1);
      expect(r.played().map((x) => x.name)).toEqual(['island', 'island-2']);
      expect(r.unloads).toEqual(['island']);
    });

    it('keeps a song of one take decoded while it loops on itself', async () => {
      const r = rig({ frost: ['frost'] });
      r.m.play('frost', 1);
      r.m.tick(); await flush(); r.m.tick();
      await r.step(LEN * 2.5);
      expect(r.unloads).toEqual([]);
      expect(r.loads).toEqual(['frost']);
    });

    it('lets a song go once it has faded out for another', async () => {
      const r = rig({ island: ['island'], sunken: ['sunken'] });
      r.m.play('island', 2);
      r.m.tick(); await flush(); r.m.tick();
      r.m.play('sunken', 2);
      await r.step(4);
      expect(r.unloads).toEqual(['island']);
    });
  });
});
