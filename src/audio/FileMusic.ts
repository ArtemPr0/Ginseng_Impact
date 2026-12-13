/**
 * The licensed music (the sound overhaul of 2026-11-19: "the background song of every world should match the theme
 * and be satisfying to listen to"): each place's song is one or more recorded takes (music.ts trackSlots), played in
 * turn for as long as the player stays, each take crossfading into the next a few seconds before it ends (so a short
 * track loops with no gap and no hard cut). A fight or a boss brings its own track in over the place's song and ducks
 * that song under it rather than stopping it, so it comes back up where it was. Songs change by crossfade too. A
 * decoded three-minute take is ~70 MB, so a take loads FILE_MUSIC.lead seconds before it is due and is let go
 * (`unload`) once it has played out: only what plays and what comes next stay decoded. Plain Web Audio, scheduled a
 * little ahead from tick() (Score drives it).
 */

/** A decoded take, and where its sound starts and ends (silence trimmed, music.ts trimSilence). */
export interface Take { buf: AudioBuffer; start: number; end: number }

export const FILE_MUSIC = {
  /** Seconds each take overlaps the next (equal-power crossfade). */
  xf: 4,
  /** How far ahead a take is scheduled (seconds). */
  ahead: 1.5,
  /** How long before it is due the next take starts loading (seconds): time to fetch and decode it. */
  lead: 20,
  /** The place's song under a fight's or a boss's track (of its level). */
  duck: 0.2,
} as const;

/** Equal-power fade curves (in and out), so a crossfade between two takes does not dip in the middle. */
const CURVE_IN = Float32Array.from({ length: 17 }, (_, i) => Math.sin((i / 16) * Math.PI / 2));
const CURVE_OUT = Float32Array.from({ length: 17 }, (_, i) => Math.cos((i / 16) * Math.PI / 2));

interface Deck {
  song: string;
  takes: string[];
  /** The take to play next (index into takes). */
  next: number;
  gain: GainNode;
  /** When the next take starts (context time); null before the first. */
  at: number | null;
  playing: { src: AudioBufferSourceNode; end: number; slot: string }[];
  /** When its fade-out has ended and it is stopped; null while it plays. */
  releaseAt: number | null;
  /** None of its takes will load. */
  dead: boolean;
}

type Slot = Take | null | 'loading';

export class FileMusic {
  private main: Deck | null = null;
  private over: Deck | null = null;
  private readonly fading: Deck[] = [];
  private readonly cache = new Map<string, Slot>();

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly out: AudioNode,
    private readonly load: (slot: string) => Promise<Take | null>,
    private readonly takesOf: (song: string) => string[],
    /** A take let go (the loader may forget it too). */
    private readonly unload: (slot: string) => void = () => {},
  ) {}

  /** The place's song playing (or loading), if any. */
  get current(): string | null { return this.main?.song ?? null; }

  /** Nothing plays, fades or waits. */
  get idle(): boolean { return !this.main && !this.over && this.fading.length === 0; }

  /** Whether `song` has takes to play. */
  has(song: string): boolean { return this.takesOf(song).length > 0; }

  /** Crossfades the place's song to `song` (null: fades it out) over `fade` seconds. */
  play(song: string | null, fade = 2): void {
    if ((this.main?.song ?? null) === song) return;
    const t = this.ctx.currentTime;
    if (this.main) this.release(this.main, t, fade);
    this.main = song ? this.revive(song, t, fade, this.mainLevel) ?? this.deck(song, t, fade, this.mainLevel) : null;
  }

  /** Brings a fight's or a boss's track (`song`) in over the place's song and ducks that; null lets it back up. */
  layer(song: string | null, fade = 1): void {
    if ((this.over?.song ?? null) === song) return;
    const t = this.ctx.currentTime;
    if (this.over) this.release(this.over, t, fade);
    this.over = song ? this.revive(song, t, fade, 1) ?? this.deck(song, t, fade, 1) : null;
    if (this.main) this.ramp(this.main.gain.gain, t, this.mainLevel, fade);
  }

  /** Schedules takes up to FILE_MUSIC.ahead past `t` and stops what has faded out. Call it often (Score.tick). */
  tick(t = this.ctx.currentTime): void {
    for (const d of [this.main, this.over]) if (d) this.feed(d, t);
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const d = this.fading[i];
      if (d.releaseAt !== null && t >= d.releaseAt) { this.kill(d, t); this.fading.splice(i, 1); }
    }
    this.forget(t);
  }

  /** Lets every decoded take go that is neither playing nor next on a deck still playing. */
  private forget(t: number): void {
    const used = new Set<string>();
    for (const d of [this.main, this.over, ...this.fading]) {
      if (!d) continue;
      for (const p of d.playing) if (p.end > t) used.add(p.slot);
      if (d.releaseAt === null && !d.dead && d.takes.length) used.add(d.takes[d.next]);
    }
    for (const [slot, c] of this.cache) {
      if (c === null || c === 'loading' || used.has(slot)) continue;
      this.cache.delete(slot);
      this.unload(slot);
    }
  }

  /** Stops everything at once. */
  dispose(): void {
    const t = this.ctx.currentTime;
    for (const d of [this.main, this.over, ...this.fading]) if (d) this.kill(d, t);
    this.main = this.over = null;
    this.fading.length = 0;
  }

  private get mainLevel(): number { return this.over ? FILE_MUSIC.duck : 1; }

  private deck(song: string, t: number, fade: number, level: number): Deck {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + Math.max(0.01, fade));
    gain.connect(this.out);
    // (A take that would not load last time is tried again now: one failed fetch never silences a song for the whole
    // run. Once per time the song is asked for, never every frame; review G8.)
    for (const slot of this.takesOf(song)) if (this.cache.get(slot) === null) this.cache.delete(slot);
    const d: Deck = { song, takes: this.takesOf(song), next: 0, gain, at: null, playing: [], releaseAt: null, dead: false };
    this.feed(d, t);
    return d;
  }

  /** A song still fading out that is wanted again comes back up instead of starting over. */
  private revive(song: string, t: number, fade: number, level: number): Deck | null {
    // (Not a deck that gave up, none of its takes loading: a fresh one tries them again.)
    const i = this.fading.findIndex((d) => d.song === song && !d.dead);
    if (i < 0) return null;
    const [d] = this.fading.splice(i, 1);
    d.releaseAt = null;
    this.ramp(d.gain.gain, t, level, fade);
    return d;
  }

  private release(d: Deck, t: number, fade: number): void {
    this.ramp(d.gain.gain, t, 0, fade);
    d.releaseAt = t + Math.max(0.01, fade) + 0.05;
    this.fading.push(d);
  }

  private ramp(p: AudioParam, t: number, to: number, fade: number): void {
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(to, t + Math.max(0.01, fade));
  }

  /** Starts the deck's next take if it is due within `ahead` (loading it first when it has not loaded yet). */
  private feed(d: Deck, t: number): void {
    if (d.playing.length > 2) d.playing = d.playing.filter((p) => p.end > t);
    if (d.dead || d.releaseAt !== null || (d.at !== null && d.at - t > FILE_MUSIC.lead)) return;
    for (let tries = 0; tries < d.takes.length; tries++) {
      const slot = d.takes[d.next];
      const c = this.cache.get(slot);
      if (c === undefined) {
        this.cache.set(slot, 'loading');
        void this.load(slot).catch(() => null).then((take) => { if (this.cache.get(slot) === 'loading') this.cache.set(slot, take); });
        return;
      }
      if (c === 'loading') return;
      if (c !== null && d.at !== null && d.at - t > FILE_MUSIC.ahead) return;
      if (c === null) { d.next = (d.next + 1) % d.takes.length; continue; }
      this.start(d, c, t);
      d.next = (d.next + 1) % d.takes.length;
      return;
    }
    d.dead = true;
  }

  private start(d: Deck, take: Take, t: number): void {
    const xf = FILE_MUSIC.xf;
    const dur = take.end - take.start;
    const first = d.at === null;
    const at = Math.max(d.at ?? t + 0.05, t + 0.02);
    const src = this.ctx.createBufferSource();
    src.buffer = take.buf;
    const env = this.ctx.createGain();
    const g = env.gain;
    const fadeIn = first ? 0.05 : Math.min(xf, dur / 3);
    const fadeOut = Math.min(xf, dur / 3);
    g.setValueAtTime(0, at);
    g.setValueCurveAtTime(CURVE_IN, at, fadeIn);
    g.setValueCurveAtTime(CURVE_OUT, at + dur - fadeOut, fadeOut);
    src.connect(env).connect(d.gain);
    src.start(at, take.start, dur);
    d.playing.push({ src, end: at + dur, slot: d.takes[d.next] });
    d.at = at + dur - fadeOut;
  }

  private kill(d: Deck, t: number): void {
    for (const p of d.playing) { try { p.src.stop(t); } catch { /* already ended */ } }
    d.playing.length = 0;
    d.dead = true;
    try { d.gain.disconnect(); } catch { /* never connected */ }
  }
}
