import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Audio } from './Audio';

// The licensed music is git-ignored (a fresh checkout or worktree has none): a slot without its file still gets a URL
// here, so the loading tests run anywhere.
vi.mock('./music', async (importOriginal) => {
  const real = await importOriginal<typeof import('./music')>();
  return { ...real, musicUrl: (slot: string) => real.musicUrl(slot) ?? `/assets/music/licensed/${slot}.m4a` };
});

/** Just enough of Web Audio for the voice lines: params that remember their ramps, sources that remember stop(). */
interface FakeParam { value: number; ramps: Array<[number, number]>; setValueAtTime(v: number, t: number): void; linearRampToValueAtTime(v: number, t: number): void; exponentialRampToValueAtTime(v: number, t: number): void; setTargetAtTime(v: number, t: number, tau: number): void; cancelScheduledValues(t: number): void }
interface FakeGain { gain: FakeParam; connect(n: unknown): unknown; disconnect(): void }
interface FakeSource { buffer: unknown; playbackRate: FakeParam; onended: (() => void) | null; started: number[]; stopped: number[]; connect(n: unknown): unknown; start(t?: number): void; stop(t?: number): void }

const param = (value: number): FakeParam => ({
  value, ramps: [],
  setValueAtTime(v) { this.value = v; },
  linearRampToValueAtTime(v, t) { this.ramps.push([v, t]); },
  exponentialRampToValueAtTime(v, t) { this.ramps.push([v, t]); },
  setTargetAtTime(v, t) { this.ramps.push([v, t]); },
  cancelScheduledValues() {},
});

class FakeContext {
  static sources: FakeSource[] = [];
  static gains: FakeGain[] = [];
  static reset(): void { FakeContext.sources = []; FakeContext.gains = []; }
  currentTime = 10;
  state = 'running';
  sampleRate = 48000;
  destination = {};
  resume(): Promise<void> { return Promise.resolve(); }
  createGain(): FakeGain { const g: FakeGain = { gain: param(1), connect: (n) => n, disconnect: () => {} }; FakeContext.gains.push(g); return g; }
  createDynamicsCompressor() { return { threshold: param(0), ratio: param(1), connect: (n: unknown) => n }; }
  createBiquadFilter() { return { type: '', frequency: param(0), Q: param(0), connect: (n: unknown) => n }; }
  createBuffer(_channels: number, len: number, rate = 48000) { const data = new Float32Array(len); return { duration: len / rate, getChannelData: () => data }; }
  createBufferSource(): FakeSource {
    const s: FakeSource = { buffer: null, playbackRate: param(1), onended: null, started: [], stopped: [], connect: (n) => n, start(t = 0) { this.started.push(t); }, stop(t = 0) { this.stopped.push(t); } };
    FakeContext.sources.push(s);
    return s;
  }
  decodeAudioData(): Promise<{ duration: number }> { return Promise.resolve({ duration: 1.5 }); }
}

/** The sources and gains made by voice() so far (unlock() makes two gains of its own first). */
const lines = () => FakeContext.sources.map((src, i) => ({ src, gain: FakeContext.gains[i + 2] }));

describe('Audio.voice', () => {
  beforeEach(() => {
    FakeContext.reset();
    vi.stubGlobal('window', { AudioContext: FakeContext, setTimeout: globalThis.setTimeout.bind(globalThis) });
    vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) }));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  const unlocked = (): Audio => { const a = new Audio(); a.unlock(); return a; };

  it('a line whose download failed is tried again the next time it is said (review, round 11)', async () => {
    const audio = unlocked();
    let ok = false;
    vi.stubGlobal('fetch', async () => ({ ok, status: 503, arrayBuffer: async () => new ArrayBuffer(4) }));
    expect(await audio.voice('/audio/a.mp3', 1, 'npc')).toBe(0);
    ok = true;
    expect(await audio.voice('/audio/a.mp3', 1, 'npc')).toBeCloseTo(1.5);
  });

  it('plays a line and resolves to its length', async () => {
    const audio = unlocked();
    expect(await audio.voice('/audio/a.mp3', 1, 'npc')).toBeCloseTo(1.5);
    const [a] = lines();
    expect(a.src.started).toHaveLength(1);
    expect(a.src.stopped).toHaveLength(0);
    expect(a.src.playbackRate.value).toBe(1);
  });

  it('a new line on a channel fades the one still playing there out over ~60 ms and stops it', async () => {
    const audio = unlocked();
    await audio.voice('/audio/a.mp3', 1, 'npc');
    await audio.voice('/audio/b.mp3', 1, 'npc');
    const [a, b] = lines();
    expect(a.src.stopped).toHaveLength(1);
    expect(a.src.stopped[0]).toBeCloseTo(10.06, 2);
    expect(a.gain.gain.ramps).toContainEqual([0, expect.closeTo(10.06, 2)]);
    expect(b.src.stopped).toHaveLength(0);
    expect(b.gain.gain.ramps).toHaveLength(0);
  });

  it('says whether a voice would be heard, so a silent babble is never synthesised', () => {
    expect(new Audio().canSpeak(1)).toBe(false);
    const a = unlocked();
    expect(a.canSpeak(1)).toBe(true);
    expect(a.canSpeak(0.005)).toBe(false);
  });

  it("an NPC's babble speaks on the NPC channel, taking over from the line before it, and resolves to its length", async () => {
    const audio = unlocked();
    await audio.voice('/audio/a.mp3', 1, 'npc');
    const secs = audio.babble(new Float32Array(16000).fill(0.5), 16000, 1, 'npc');
    expect(secs).toBeCloseTo(1);
    const [a, b] = lines();
    expect(a.src.stopped).toHaveLength(1);
    expect(b.src.started).toHaveLength(1);
    expect((b.src.buffer as { getChannelData(i: number): Float32Array }).getChannelData(0)[100]).toBeCloseTo(0.5);
  });

  it('the NPCs are the default channel', async () => {
    const audio = unlocked();
    await audio.voice('/audio/a.mp3', 1);
    await audio.voice('/audio/b.mp3', 1, 'npc');
    const [a, b] = lines();
    expect(a.src.stopped).toHaveLength(1);
    expect(b.src.stopped).toHaveLength(0);
  });

  it('lines on different channels play over each other', async () => {
    const audio = unlocked();
    await audio.voice('/audio/a.mp3', 1, 'npc');
    await audio.voice('/audio/b.mp3', 1, 'mob');
    await audio.voice('/audio/c.mp3', 1, 'head');
    for (const l of lines()) expect(l.src.stopped).toHaveLength(0);
  });

  it('a line that has ended is left alone by the next one', async () => {
    const audio = unlocked();
    await audio.voice('/audio/a.mp3', 1, 'npc');
    const [a] = lines();
    a.src.onended?.();
    await audio.voice('/audio/b.mp3', 1, 'npc');
    expect(a.src.stopped).toHaveLength(0);
  });

  it('a line too far away to hear plays nothing and interrupts nothing', async () => {
    const audio = unlocked();
    await audio.voice('/audio/a.mp3', 1, 'npc');
    expect(await audio.voice('/audio/b.mp3', 0, 'npc')).toBe(0);
    const [a] = lines();
    expect(lines()).toHaveLength(1);
    expect(a.src.stopped).toHaveLength(0);
  });

  it('a line still loading when a newer one takes its channel never plays: the newest wins', async () => {
    const audio = unlocked();
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    vi.stubGlobal('fetch', async (url: string) => { if (url.endsWith('slow.mp3')) await gate; return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) }; });
    const slow = audio.voice('/audio/slow.mp3', 1, 'npc');
    await audio.voice('/audio/b.mp3', 1, 'npc');
    release();
    expect(await slow).toBe(0);
    expect(lines()).toHaveLength(1);
    expect(lines()[0].src.stopped).toHaveLength(0);
  });
});

describe('Audio.absorb', () => {
  it('rings higher and with more shimmer the rarer the item taken', () => {
    const notes = (rarity: number) => {
      const a = new Audio();
      const tone = vi.spyOn(a as unknown as { tone: (...args: unknown[]) => void }, 'tone').mockImplementation(() => {});
      a.absorb(rarity);
      return tone.mock.calls.map((c) => c[1] as number);
    };
    const common = notes(1), mythic = notes(4);
    expect(mythic.length).toBeGreaterThan(common.length);
    expect(Math.max(...mythic)).toBeGreaterThan(Math.max(...common));
  });
});

describe('Audio memory (decoded audio is big: a minute of mono is ~11 MB)', () => {
  const fetched: string[] = [];
  beforeEach(() => {
    FakeContext.reset();
    fetched.length = 0;
    vi.stubGlobal('window', { AudioContext: FakeContext, setTimeout: globalThis.setTimeout.bind(globalThis) });
    vi.stubGlobal('fetch', async (url: string) => { fetched.push(url); return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) }; });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('unlock preloads the short sounds, never the long place loops (they load when the player gets there)', () => {
    new Audio().unlock();
    expect(fetched.some((u) => u.includes('/hit-flesh/'))).toBe(true);
    expect(fetched.some((u) => u.includes('/loop-tornado/'))).toBe(true);
    expect(fetched.filter((u) => /\/(amb-[a-z-]+|loop-(fountain|river|torch))\//.test(u))).toEqual([]);
  });

  it('a music take let go is forgotten, and loads afresh when wanted again', async () => {
    const a = new Audio();
    a.unlock();
    const n = () => fetched.filter((u) => u.endsWith('/island.m4a')).length;
    await a.loadTake('island');
    a.loadTake('island');
    expect(n()).toBe(1);
    a.unloadTake('island');
    await a.loadTake('island');
    expect(n()).toBe(2);
  });

  it('a music take whose fetch failed is not given up on: the next ask fetches it again (review G8, round 10)', async () => {
    let fail = true;
    vi.stubGlobal('fetch', async (url: string) => {
      fetched.push(url);
      return fail && url.endsWith('/island.m4a') ? { ok: false, status: 503 } : { ok: true, arrayBuffer: async () => new ArrayBuffer(4) };
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const a = new Audio();
    a.unlock();
    const n = () => fetched.filter((u) => u.endsWith('/island.m4a')).length;
    expect(await a.loadTake('island')).toBeNull();
    fail = false;
    expect(await a.loadTake('island')).not.toBeNull();
    expect(n()).toBe(2);
    warn.mockRestore();
  });
});

describe('Audio.setListener on Firefox (2026-11-23: its listener has no positionX, and the game stopped on the title)', () => {
  afterEach(() => { vi.unstubAllGlobals(); FakeContext.reset(); });
  it('places the ears with setPosition / setOrientation when the listener has no AudioParams', () => {
    const calls: number[][] = [];
    class FirefoxContext extends FakeContext {
      listener = { setPosition: (...v: number[]) => calls.push(['p', ...v] as never), setOrientation: (...v: number[]) => calls.push(['o', ...v] as never) };
    }
    vi.stubGlobal('window', { AudioContext: FirefoxContext, setTimeout: globalThis.setTimeout.bind(globalThis) });
    const a = new Audio();
    a.unlock();
    expect(() => a.setListener(1, 2, 3, 0)).not.toThrow();
    expect(calls[0]).toEqual(['p', 1, 2, 3]);
    expect(calls[1].slice(1).map((v) => Math.round(v * 1000) / 1000)).toEqual([-0, 0, -1, 0, 1, 0]);
  });

  it('sets the AudioParams where the listener has them (Chrome, Safari), never setPosition', () => {
    const p = () => ({ value: 0 });
    const listener = { positionX: p(), positionY: p(), positionZ: p(), forwardX: p(), forwardY: p(), forwardZ: p(), upX: p(), upY: p(), upZ: p(), setPosition: vi.fn(), setOrientation: vi.fn() };
    class ChromeContext extends FakeContext { listener = listener; }
    vi.stubGlobal('window', { AudioContext: ChromeContext, setTimeout: globalThis.setTimeout.bind(globalThis) });
    const a = new Audio();
    a.unlock();
    a.setListener(4, 5, 6, Math.PI / 2);
    expect([listener.positionX.value, listener.positionY.value, listener.positionZ.value]).toEqual([4, 5, 6]);
    expect(Math.round(listener.forwardX.value)).toBe(-1);
    expect(listener.upY.value).toBe(1);
    expect(listener.setPosition).not.toHaveBeenCalled();
  });

  it('skips a frame whose camera is not a number (a glitch must not throw every frame)', () => {
    const listener = { setPosition: vi.fn((...v: number[]) => { if (!v.every(Number.isFinite)) throw new TypeError('non-finite'); }), setOrientation: vi.fn() };
    class FirefoxContext extends FakeContext { listener = listener; }
    vi.stubGlobal('window', { AudioContext: FirefoxContext, setTimeout: globalThis.setTimeout.bind(globalThis) });
    const a = new Audio();
    a.unlock();
    expect(() => a.setListener(Number.NaN, 0, 0, 0)).not.toThrow();
    expect(() => a.setListener(0, 0, 0, Infinity)).not.toThrow();
  });
});
