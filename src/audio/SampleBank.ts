/**
 * Recorded CC0 sound effects (quality pass of 2026-11-16; files in public/audio/sfx, credits in
 * docs/reference/sfx-credits.md, written by scripts/sfx-import.mjs). A category is several takes of one sound; each
 * play picks a different take than last time, a little higher or lower (±6 %) and louder or softer (±2 dB), so a
 * fight never repeats one sample. Files load on first use; the first play of a category only starts its loading.
 */
export type Manifest = Record<string, string[]>;

export function pickVariant(n: number, last: number): number {
  if (n <= 1) return 0;
  const v = Math.floor(Math.random() * (n - 1));
  return v >= last && last >= 0 ? v + 1 : v;
}

export function variation(): { rate: number; gain: number } {
  return { rate: 0.94 + Math.random() * 0.12, gain: 10 ** ((Math.random() * 4 - 2) / 20) };
}

/** A loop's level over `seconds` ([time, gain] points): in over a second, held at `gain`, out over the last 1.5 s. */
export function loopEnvelope(seconds: number, gain: number): Array<[number, number]> {
  const up = Math.min(1, seconds * 0.4), down = Math.min(1.5, seconds * 0.5);
  const pts: Array<[number, number]> = [[0, 0], [up, gain]];
  if (seconds - down > up) pts.push([seconds - down, gain]);
  pts.push([seconds, 0]);
  return pts;
}

export interface PlayOptions {
  gain?: number;
  /** Pitch on top of the random variation (0.8 = a lower, heavier take). */
  rate?: number;
  /** Seconds from now. */
  delay?: number;
  /** Where to send it (a panner for a sound in the world); the bank's output otherwise. */
  out?: AudioNode;
}

/** How long a sound that failed to load is left alone before it is asked for again (ms). */
export const RETRY_MS = 5000;

export class SampleBank {
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  /** When each sound last failed to load (ms): it is tried again after RETRY_MS. */
  private readonly failed = new Map<string, number>();
  private readonly ready = new Map<string, AudioBuffer>();
  private readonly last = new Map<string, number>();
  /** The take a bed waits on while it loads (so a later call does not start loading another). */
  private readonly bedTake = new Map<string, number>();

  constructor(private readonly ctx: AudioContext | null, private readonly manifest: Manifest, private readonly base = 'audio/sfx/', private readonly out?: AudioNode) {}

  urls(cat: string): string[] {
    return (this.manifest[cat] ?? []).map((f) => `${this.base}${cat}/${f}`);
  }

  /** Starts loading a category's takes (call ahead of the first fight to have them ready). */
  preload(cat: string): void {
    if (!this.ctx) return;
    for (const url of this.urls(cat)) this.load(url);
  }

  private load(url: string): Promise<AudioBuffer | null> {
    let p = this.buffers.get(url);
    // (A sound that would not load is asked for again, but not on every blow of a fight: once every RETRY_MS.)
    if (!p && Date.now() - (this.failed.get(url) ?? -Infinity) < RETRY_MS) return Promise.resolve(null);
    if (!p && this.ctx) {
      const ctx = this.ctx;
      p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => ctx.decodeAudioData(b))
        .then((buf) => { this.ready.set(url, buf); return buf; })
        .catch(() => { this.buffers.delete(url); this.failed.set(url, Date.now()); return null; });
      this.buffers.set(url, p);
    }
    return p ?? Promise.resolve(null);
  }

  /** Plays a take of `cat`; false when nothing could play yet (still loading, no audio, unknown category). */
  play(cat: string, o: PlayOptions = {}): boolean {
    const urls = this.urls(cat);
    const dest = o.out ?? this.out;
    if (!urls.length || !this.ctx || !dest) return false;
    const i = pickVariant(urls.length, this.last.get(cat) ?? -1);
    const buf = this.ready.get(urls[i]);
    if (!buf) { this.preload(cat); return false; }
    this.last.set(cat, i);
    const v = variation();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = v.rate * (o.rate ?? 1);
    const g = this.ctx.createGain();
    g.gain.value = v.gain * (o.gain ?? 1);
    src.connect(g).connect(dest);
    src.start(this.ctx.currentTime + (o.delay ?? 0));
    src.onended = () => g.disconnect();
    return true;
  }

  /**
   * Loops one take of `cat` without end (a place's recorded air), fading in over `fade` seconds; stop() fades it out.
   * Only that take is loaded (the beds are long); null while it still loads (call again) or with no audio or takes.
   */
  bed(cat: string, o: { gain?: number; fade?: number; out?: AudioNode } = {}): { stop(fade?: number): void } | null {
    const urls = this.urls(cat);
    const dest = o.out ?? this.out;
    if (!urls.length || !this.ctx || !dest) return null;
    let i = this.bedTake.get(cat);
    if (i === undefined) { i = pickVariant(urls.length, this.last.get(cat) ?? -1); this.bedTake.set(cat, i); }
    const buf = this.ready.get(urls[i]);
    if (!buf) { void this.load(urls[i]); return null; }
    this.last.set(cat, i);
    this.bedTake.delete(cat);
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(o.gain ?? 1, t0 + (o.fade ?? 2));
    src.connect(g).connect(dest);
    src.start(t0, Math.random() * buf.duration);
    return {
      stop: (fade = 2) => {
        const t = ctx.currentTime;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.linearRampToValueAtTime(0, t + fade);
        src.stop(t + fade + 0.05);
        src.onended = () => g.disconnect();
      },
    };
  }

  /** Forgets a category's decoded takes (a place's bed once the player has left it: they are long). */
  evict(cat: string): void {
    for (const url of this.urls(cat)) { this.ready.delete(url); this.buffers.delete(url); }
    this.bedTake.delete(cat);
  }

  /**
   * Loops a take of `cat` for `seconds` (a tornado's wind, a fire's crackle), from a random point in it, swelling in
   * and dying away (loopEnvelope); false when nothing could play yet.
   */
  loop(cat: string, seconds: number, o: PlayOptions = {}): boolean {
    const urls = this.urls(cat);
    const dest = o.out ?? this.out;
    if (!urls.length || !this.ctx || !dest) return false;
    const i = pickVariant(urls.length, this.last.get(cat) ?? -1);
    const buf = this.ready.get(urls[i]);
    if (!buf) { this.preload(cat); return false; }
    this.last.set(cat, i);
    const t0 = this.ctx.currentTime + (o.delay ?? 0);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = o.rate ?? 1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    for (const [t, v] of loopEnvelope(seconds, o.gain ?? 1)) g.gain.linearRampToValueAtTime(v, t0 + t);
    src.connect(g).connect(dest);
    src.start(t0, Math.random() * buf.duration);
    src.stop(t0 + seconds + 0.05);
    src.onended = () => g.disconnect();
    return true;
  }
}
