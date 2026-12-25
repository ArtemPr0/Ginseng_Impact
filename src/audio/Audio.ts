import { bedPlan, type BedKind } from './Beds';
import { musicUrl, trackSlots, trimSilence, type MusicSlot, type TrackSlot } from './music';
import { SampleBank, type Manifest } from './SampleBank';
import SFX_MANIFEST from '../../public/audio/sfx/manifest.json';
import { Score } from './Score';

/** A decoded song and where its sound starts and ends (seconds, the silence at either end trimmed off). */
interface Song { buf: AudioBuffer; start: number; end: number }

/** The recorded take of each spell sound (category, gain). */
const SPELL_TAKES: Record<'whoomph' | 'crackle' | 'frost' | 'zap' | 'wind' | 'rumble' | 'vortex' | 'grow' | 'chain' | 'charge' | 'moon' | 'whoosh' | 'grind', [string, number]> = {
  whoomph: ['fire-whoosh', 0.75], crackle: ['fire-impact', 0.7], frost: ['ice-freeze', 0.65], zap: ['lightning', 0.7],
  wind: ['wind-gust', 0.6], rumble: ['earth-rumble', 0.8], vortex: ['vortex', 0.65], grow: ['grow', 0.6],
  chain: ['chain', 0.6], charge: ['charge', 0.55], moon: ['shimmer', 0.55], whoosh: ['whoosh', 0.9], grind: ['stone-grind', 0.7],
};

/** Sample categories that are long loops of a place: loaded on arrival, not at unlock. */
const PLACE_LOOP = /^(amb-|loop-(fountain|river|torch)$)/;

/** Below this fall speed (m/s) a landing makes no sound of its own (the footsteps cover it). */
const LAND_QUIET = 5;

/** The least time between the hero's cries of pain (s). */
const HURT_GAP = 0.6;

/** The muffle's cutoff under the sea (Hz): voices and blows dull and close, nothing bright carries. */
const UNDERWATER_HZ = 900;
/** A song (or a chain of them) playing through its own fader. */
interface Playing { gain: GainNode; sources: AudioBufferSourceNode[] }
/** Who a recorded line belongs to: a new line on a channel takes over from the one still playing there. */
export type VoiceChannel = 'npc' | 'mob' | 'head' | 'announcer';
/** Seconds a line takes to fade out when another takes its channel. */
const VOICE_FADE = 0.06;

/**
 * Procedural sound engine: every effect is synthesised with Web Audio, except recorded voice lines
 * (`voice`, files under public/audio) and the licensed song slots (`title`, `kingdom`; see music.ts). The game's
 * own music is synthesised too, by the Score (`score`, Score.ts), which plays through this engine's muffle.
 * Resumes on the first user gesture; all methods are safe to call before that.
 */
export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private readonly clips = new Map<string, Promise<AudioBuffer | null>>();
  /** The line each voice channel is saying (see voice). */
  private readonly voices = new Map<VoiceChannel, { src: AudioBufferSourceNode; gain: GainNode }>();
  /** How many lines each channel has been asked for: the newest is the one that plays (see voice). */
  private readonly voiceSeq = new Map<VoiceChannel, number>();
  /** When the hero last cried out (context time). */
  private lastHurt = -Infinity;
  /** A low-pass the whole mix runs through (wide open, except for the kingdom's underwater arrival). */
  private muffle: BiquadFilterNode | null = null;
  /** The kingdom's arrival hum while it sings (its bus, so leaving early fades it). */
  private kingdomHum: GainNode | null = null;
  /** The game's own music (Score.ts), made on first use. */
  private _score: Score | null = null;
  /** Songs skip the effects' compressor: their own bus, and their own low-pass for the underwater arrival. */
  private musicBus: GainNode | null = null;
  private musicLp: BiquadFilterNode | null = null;
  private readonly songs = new Map<MusicSlot | TrackSlot, Promise<Song | null>>();
  private titleSong: Playing | null = null;
  private kingdomSong: Playing | null = null;
  /** Web Audio listener (ctx.listener), set in unlock(). */
  private listener: AudioListener | null = null;
  volume = 0.6;
  musicVolume = 0.5;
  /** Recorded CC0 sound effects (SampleBank), made in unlock(). */
  samples: SampleBank | null = null;
  /** A song's licensed takes (music.ts trackSlots; the tests swap it). */
  tracks: (song: string) => TrackSlot[] = (song) => trackSlots(song);
  /** Loads and decodes a take once (silence trimmed), or null when it will not play (the tests swap it). */
  loadTake: (slot: TrackSlot) => Promise<Song | null> = (slot) => (this.ctx ? this.song(slot) : Promise.resolve(null));
  /** Forgets a decoded take (FileMusic lets it go once it has played out). */
  unloadTake(slot: TrackSlot): void {
    this.songs.delete(slot);
  }

  /** Call from a user gesture (click / keydown). */
  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.listener = this.ctx.listener;
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    this.muffle = this.ctx.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 20000;
    this.master.connect(this.muffle).connect(comp).connect(this.ctx.destination);
    this.musicLp = this.ctx.createBiquadFilter();
    this.musicLp.type = 'lowpass';
    this.musicLp.frequency.value = 20000;
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.musicVolume;
    this.musicBus.connect(this.musicLp).connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.samples = new SampleBank(this.ctx, SFX_MANIFEST as Manifest, `${import.meta.env.BASE_URL}audio/sfx/`, this.master);
    // The long loops of places (a bed of a minute or more, a fountain, a river) load when the player gets there.
    for (const cat of Object.keys(SFX_MANIFEST)) if (!PLACE_LOOP.test(cat)) this.samples.preload(cat);
  }

  /** A recorded take of `cat` (SampleBank), at a world point when `at` is given; false while it still loads. */
  sample(cat: string, gain = 1, at?: { x: number; y: number; z: number }, rate = 1): boolean {
    if (!this.samples || !this.ctx) return false;
    if (!at) return this.samples.play(cat, { gain, rate });
    let ok = false;
    this.playAt(at.x, at.y, at.z, (_ctx, dest) => { ok = this.samples!.play(cat, { gain, rate, out: dest }); });
    return ok;
  }

  private get now(): number { return this.ctx!.currentTime; }

  /** True until the browser lets sound play (most wait for the first click or key press). */
  get suspended(): boolean { return this.ctx?.state !== 'running'; }

  /** The context, once unlock() has made it (the Score builds its own nodes on it). */
  get context(): AudioContext | null { return this.ctx; }

  /**
   * Where the music plugs in: the input of the muffle low-pass, so the underwater and indoor muffle (and the
   * compressor) shape the music as they do the effects, while the effects' volume does not.
   */
  get musicInput(): AudioNode | null { return this.muffle; }

  /** The game's own synthesised music (Score.ts): one per engine, made on first use. */
  get score(): Score { return this._score ?? new Score(this); }

  /** A Score registers itself here as it is made, so `score`, `kingdom()` and the Score agree on one instance. */
  attach(score: Score): void { this._score ??= score; }

  /** Whether any of these slots has a song file. */
  hasMusic(...slots: MusicSlot[]): boolean { return slots.some((slot) => musicUrl(slot) !== null); }

  /**
   * The title screen's music: the intro sample once, then the loop on repeat, the loop starting on the intro's last
   * sample (both are decoded first, so there is no gap). `false` fades it out and lets the songs go.
   */
  title(on: boolean): void {
    if (!this.ctx) return;
    if (!on) {
      this.fadeOut(this.titleSong);
      this.titleSong = null;
      this.songs.delete('title-intro');
      this.songs.delete('title-loop');
      return;
    }
    if (this.titleSong) return;
    const play = this.playing();
    this.titleSong = play;
    void Promise.all([this.song('title-intro'), this.song('title-loop')]).then(([intro, loop]) => {
      if (this.titleSong !== play || !this.ctx) return;
      let t = this.ctx.currentTime + 0.05;
      if (intro) t = this.schedule(play, intro, t, false);
      if (loop) this.schedule(play, loop, t, true);
    });
  }

  /** Loads and decodes a slot's song once (null when it has no file or will not decode). */
  private song(slot: MusicSlot | TrackSlot): Promise<Song | null> {
    let p = this.songs.get(slot);
    if (!p) {
      const url = musicUrl(slot);
      const ctx = this.ctx!;
      p = !url ? Promise.resolve(null) : fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => ctx.decodeAudioData(b))
        .then((buf) => {
          const { start, end } = trimSilence(Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i)));
          return { buf, start: start / buf.sampleRate, end: end / buf.sampleRate };
        })
        .catch((e: unknown) => {
          console.warn(`[music] '${slot}' would not play: ${String(e)}`);
          // (Not remembered: a dropped connection would otherwise silence that song for the whole run; review G8.)
          if (this.songs.get(slot) === p) this.songs.delete(slot);
          return null;
        });
      this.songs.set(slot, p);
    }
    return p;
  }

  private playing(): Playing {
    const gain = this.ctx!.createGain();
    gain.connect(this.musicBus!);
    return { gain, sources: [] };
  }

  /** Starts `song` at context time `t`, once or (`loop`) for ever; returns when a single play ends. */
  private schedule(p: Playing, song: Song, t: number, loop: boolean): number {
    const src = this.ctx!.createBufferSource();
    src.buffer = song.buf;
    src.connect(p.gain);
    if (loop) {
      src.loop = true;
      src.loopStart = song.start;
      src.loopEnd = song.end;
      src.start(t, song.start);
    } else src.start(t, song.start, song.end - song.start);
    p.sources.push(src);
    return t + song.end - song.start;
  }

  private fadeOut(p: Playing | null, tau = 0.5): void {
    if (!p || !this.ctx) return;
    p.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, tau);
    window.setTimeout(() => { for (const s of p.sources) s.stop(); p.gain.disconnect(); }, tau * 6000);
  }

  /** An attack / decay / release envelope on `node` from context time `t`, into `out`. */
  private envAt(out: AudioNode, node: AudioNode, t: number, a: number, peak: number, d: number, sustain = 0, r = 0.05): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * (sustain || 0.001)), t + a + d);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d + r);
    node.connect(g).connect(out);
    return g;
  }

  private noise(dur: number, filterType: BiquadFilterType, f0: number, f1: number, q: number, peak: number, at = 0, attack = 0.005): void {
    if (!this.ctx) return;
    this.noiseAt(this.master!, this.now + at, dur, filterType, f0, f1, q, peak, attack);
  }

  /**
   * Filtered noise into `out` from context time `t`: the filter sweeps f0→f1 over `sweep` seconds (the decay by
   * default), the level rises over `attack` and decays over `dur`. The Score's drums and risers; returns the source.
   */
  noiseAt(out: AudioNode, t: number, dur: number, filterType: BiquadFilterType, f0: number, f1: number, q: number, peak: number, attack = 0.005, sweep = dur): AudioScheduledSourceNode | null {
    if (!this.ctx) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf!;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + sweep);
    src.connect(flt);
    this.envAt(out, flt, t, attack, peak, dur, 0, 0.03);
    src.start(t);
    src.stop(t + attack + dur + 0.15);
    return src;
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, peak: number, at = 0, attack = 0.004, release = 0.05): void {
    if (!this.ctx) return;
    this.toneAt(this.master!, this.now + at, type, f0, f1, dur, peak, attack, release);
  }

  /**
   * One oscillator into `out` from context time `t`, gliding f0→f1 over `sweep` seconds (the decay by default),
   * rising over `attack`, decaying over `dur`, released over `release`. The Score's notes; returns the oscillator.
   */
  toneAt(out: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, dur: number, peak: number, attack = 0.004, release = 0.05, sweep = dur): AudioScheduledSourceNode | null {
    if (!this.ctx) return null;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + sweep);
    this.envAt(out, o, t, attack, peak, dur, 0, release);
    o.start(t);
    o.stop(t + attack + dur + release + 0.1);
    return o;
  }

  /** Blade whoosh. `heavy` is slower and lower. */
  swing(heavy = false): void {
    this.sample('cloth', heavy ? 0.5 : 0.3);
    this.noise(heavy ? 0.26 : 0.14, 'bandpass', heavy ? 900 : 2200, heavy ? 180 : 400, 1.2, heavy ? 0.5 : 0.35, 0, heavy ? 0.03 : 0.01);
  }

  /** Flesh/stone impact with an optional elemental ping. */
  hit(elemental: boolean, heavy = false): void {
    if (!this.ctx) return;
    this.tone('sine', heavy ? 140 : 180, heavy ? 36 : 50, heavy ? 0.22 : 0.12, heavy ? 0.9 : 0.6);
    this.noise(heavy ? 0.12 : 0.06, 'lowpass', 2500, 300, 0.7, heavy ? 0.7 : 0.45);
    this.noise(0.03, 'highpass', 3000, 6000, 0.5, 0.25);
    if (elemental) {
      this.tone('triangle', 1320, 1760, 0.12, 0.18, 0.01);
      this.tone('sine', 2640, 2200, 0.2, 0.12, 0.02);
    }
  }

  /** Elemental reaction burst. */
  reaction(): void {
    if (this.sample('shimmer', 0.5)) return;
    this.tone('triangle', 660, 1320, 0.25, 0.3);
    this.tone('triangle', 990, 1980, 0.3, 0.2, 0.05);
    this.noise(0.35, 'bandpass', 1200, 4000, 0.8, 0.3);
  }

  /** Something died. */
  kill(boss = false): void {
    if (this.sample('body-fall', boss ? 1 : 0.6, undefined, boss ? 0.75 : 1)) { if (boss) this.sample('earth-rumble', 0.7); return; }
    this.tone('sawtooth', 110, 30, boss ? 1.2 : 0.4, boss ? 0.8 : 0.4, 0, 0.01, 0.3);
    this.noise(boss ? 1.0 : 0.3, 'lowpass', 1800, 120, 0.8, boss ? 0.8 : 0.5);
    if (boss) { this.tone('sine', 55, 40, 1.6, 0.9, 0.05, 0.02, 0.4); this.tone('triangle', 880, 1760, 0.6, 0.25, 0.4); this.tone('triangle', 1320, 2640, 0.8, 0.2, 0.6); }
  }

  /** Loot chime: a rising two-note bell with sparkle. */
  loot(rarity = 1): void {
    if (this.sample('loot', 0.45 + 0.05 * Math.min(4, rarity), undefined, 1 + 0.03 * (rarity - 1))) return;
    const base = 1046 * Math.pow(1.19, rarity - 1);
    this.tone('sine', base, base, 0.35, 0.35, 0, 0.005, 0.25);
    this.tone('sine', base * 1.5, base * 1.5, 0.45, 0.3, 0.09, 0.005, 0.3);
    this.tone('triangle', base * 2, base * 2.01, 0.5, 0.12, 0.18, 0.005, 0.3);
    if (rarity >= 3) { this.tone('sine', base * 2.5, base * 2.5, 0.6, 0.2, 0.27, 0.005, 0.4); this.noise(0.4, 'highpass', 6000, 9000, 0.5, 0.12, 0.2); }
  }

  /** Something flying into you: a quick rising whoosh with a glint at the top, a note higher and a shimmer more the rarer it is (0 shards .. 4). */
  absorb(rarity = 1): void {
    if (this.sample('pickup', 0.45, undefined, 1 + 0.03 * Math.max(0, Math.min(4, rarity)))) return;
    const r = Math.max(0, Math.min(4, rarity));
    this.noise(0.28, 'bandpass', 500, 3200, 2.5, 0.16, 0, 0.02);
    this.tone('sine', 420, 1600, 0.26, 0.08, 0, 0.01, 0.06);
    const glint = 2093 * Math.pow(2, Math.max(0, r - 1) * 4 / 12);
    this.tone('sine', glint, glint, 0.25, 0.07, 0.24, 0.003, 0.2);
    for (let i = 1; i < r; i++) this.tone('sine', glint * (1 + i * 0.5), glint * (1 + i * 0.5), 0.2, 0.04, 0.24 + i * 0.06, 0.003, 0.18);
  }

  /** A skeleton falling apart: dry bones clattering down, a couple of hollow knocks. */
  clatter(): void {
    if (this.sample('bone-clatter', 0.7)) return;
    for (let i = 0; i < 9; i++) {
      const at = Math.pow(i / 9, 1.4) * 0.75 + Math.random() * 0.04;
      this.noise(0.05, 'bandpass', 1800 + Math.random() * 1600, 2600, 5, 0.26 * (1 - i / 12), at, 0.002);
    }
    this.tone('sine', 220, 160, 0.08, 0.1, 0.1);
    this.tone('sine', 190, 140, 0.08, 0.08, 0.42);
  }

  /**
   * Under the sea (the Sunken City): the whole mix (effects, ambience, music) heard through the water, the highs gone;
   * `false` clears it. The sound overhaul of 2026-11-19 ("underwater should sound and feel like we're underwater").
   */
  underwater(on: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.muffle) return;
    const f = this.muffle.frequency;
    f.cancelScheduledValues(ctx.currentTime);
    f.setValueAtTime(f.value, ctx.currentTime);
    f.setTargetAtTime(on ? UNDERWATER_HZ : 20000, ctx.currentTime, on ? 0.35 : 0.5);
  }

  /**
   * Yung Lune's kingdom: arriving, everything is muffled as if underwater and clears, and its song plays on repeat
   * (the licensed `kingdom` slot). With no song, a distant autotuned hum drifts in and the Lune Quarter's beat
   * (the Score's `lean`: 70 BPM, kick and 808, a half-time snare, hats with rolls, a dreamy pad over Am–F–C–G)
   * fades in under it. `false` fades it all away. The Score's zone() calls this on the way in and out, so the
   * arrival plays whichever way the kingdom's music is driven.
   */
  kingdom(on: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (!on) {
      this.fadeOut(this.kingdomSong, 0.6);
      this.kingdomSong = null;
      const hum = this.kingdomHum;
      if (hum) {
        this.kingdomHum = null;
        hum.gain.cancelScheduledValues(ctx.currentTime);
        hum.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
        window.setTimeout(() => hum.disconnect(), 3000);
      }
      if (this._score?.current === 'lean') this._score.stop(2);
      return;
    }
    if (this.kingdomSong || this._score?.current === 'lean') return;
    const t0 = ctx.currentTime;
    for (const lp of [this.muffle, this.musicLp]) {
      if (!lp) continue;
      lp.frequency.cancelScheduledValues(t0);
      lp.frequency.setValueAtTime(320, t0);
      lp.frequency.exponentialRampToValueAtTime(20000, t0 + 2.8);
    }
    if (musicUrl('kingdom')) {
      const play = this.playing();
      this.kingdomSong = play;
      void this.song('kingdom').then((song) => {
        if (this.kingdomSong !== play || !this.ctx) return;
        if (song) { this.schedule(play, song, this.ctx.currentTime + 0.05, true); return; }
        // (A file that will not decode: the synthesised music instead.)
        this.kingdomSong = null;
        this.kingdomBeat(this.ctx.currentTime);
      });
      return;
    }
    this.kingdomBeat(t0);
  }

  /**
   * The kingdom's synthesised music from `t0`: the arrival hum, with the Lune Quarter's song fading in under it
   * over eight seconds. The beat itself now lives in the Score (songs.ts, `lean`); the name stays for its callers.
   */
  kingdomBeat(t0 = this.now): void {
    // (With the Lune Quarter's licensed song, it is the arrival: no synthesised hum over it.)
    if (this.tracks('lean').length === 0) this.hum(t0);
    this.score.play('lean', 8);
  }

  /** The arrival hum: two detuned saws through "oo" formants, snapping from note to note like autotune, twelve seconds from `t0`. */
  private hum(t0: number): void {
    const ctx = this.ctx!;
    const hum = ctx.createGain();
    hum.gain.setValueAtTime(0.0001, t0);
    hum.gain.exponentialRampToValueAtTime(0.055, t0 + 1.2);
    hum.gain.setValueAtTime(0.055, t0 + 6);
    hum.gain.exponentialRampToValueAtTime(0.0001, t0 + 11);
    hum.connect(this.master!);
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 330; f1.Q.value = 5;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 880; f2.Q.value = 7;
    const mix = ctx.createGain(); mix.gain.value = 1;
    f1.connect(mix); f2.connect(mix); mix.connect(hum);
    const notes = [220, 261.6, 293.7, 329.6, 293.7, 261.6, 196, 220, 261.6, 329.6, 392, 329.6];
    for (const det of [-6, 7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = det;
      // Each note snaps up from the one before it (the first from itself), like autotune catching the pitch.
      o.frequency.setValueAtTime(notes[0], t0);
      notes.forEach((f, i) => { const t = t0 + 0.4 + i * 0.85; o.frequency.setValueAtTime(notes[(i + notes.length - 1) % notes.length], t); o.frequency.exponentialRampToValueAtTime(f, t + 0.035); });
      o.connect(f1); o.connect(f2);
      o.start(t0);
      o.stop(t0 + 12);
    }
    this.kingdomHum = hum;
  }

  /**
   * A soft detuned saw through a dark low-pass into `out`, swelling in and out over `dur` from context time `t`
   * (the Score's pads and drones; `cutoff` in Hz). Returns the oscillator.
   */
  padAt(out: AudioNode, t: number, f: number, detune: number, dur: number, peak: number, cutoff = 900): AudioScheduledSourceNode | null {
    if (!this.ctx) return null;
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    o.detune.value = detune;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  /** A coin of a streak: a bright two-note bling a semitone higher for each coin close behind the last (step 0..12). */
  coinStep(step: number): void {
    if (this.sample('coins', 0.32, undefined, Math.pow(2, Math.min(12, step) / 24))) return;
    const f = 1318.5 * Math.pow(2, step / 12);
    this.tone('square', f, f, 0.06, 0.07, 0, 0.002, 0.05);
    this.tone('square', f * 1.335, f * 1.335, 0.14, 0.07, 0.06, 0.002, 0.12);
    this.tone('sine', f * 2, f * 2, 0.16, 0.06, 0.06, 0.002, 0.14);
  }

  /** Coin clinks. */
  coins(n = 3): void {
    if (this.sample('coins', 0.3 + 0.04 * Math.min(8, n))) return;
    for (let i = 0; i < n; i++) {
      const f = 2400 + Math.random() * 1400;
      this.tone('triangle', f, f * 0.98, 0.07, 0.22, i * 0.06, 0.002, 0.06);
      this.tone('sine', f * 1.5, f * 1.48, 0.05, 0.12, i * 0.06 + 0.01, 0.002, 0.05);
    }
  }

  /** Pushing off the ground (a little cloth and breath). */
  jump(): void {
    this.sample('jump', 0.3);
  }

  /** Coming down at `speed` m/s: nothing for a step or a hop, a thump that grows with a real fall. */
  land(speed: number): void {
    if (speed < LAND_QUIET) return;
    this.sample('land', Math.min(0.75, 0.25 + (speed - LAND_QUIET) * 0.06), undefined, speed > 14 ? 0.85 : 1);
  }

  /** Into the water. */
  splash(): void {
    this.sample('water-splash', 0.55);
  }

  /** The player got hurt. */
  hurt(hero?: string): void {
    // (All three heroes are men: Wren, the archer, too, a touch lighter. The user, 2026-11-22.) At most one cry a beat:
    // a flurry of blows is not a flurry of yells.
    if (this.ctx && this.ctx.currentTime - this.lastHurt < HURT_GAP) return;
    if (this.ctx) this.lastHurt = this.ctx.currentTime;
    if (this.sample('hurt-male', 0.55, undefined, hero === 'archer' ? 1.08 : 1)) return;
    this.tone('sine', 220, 80, 0.18, 0.5);
    this.noise(0.12, 'lowpass', 900, 200, 0.7, 0.4);
  }

  /** Boss roar: long filtered noise with a growl. */
  roar(): void {
    if (this.sample('roar', 0.85)) return;
    if (!this.ctx) return;
    this.noise(0.9, 'lowpass', 400, 1800, 0.6, 0.9, 0, 0.08);
    this.tone('sawtooth', 70, 48, 0.9, 0.5, 0, 0.06, 0.3);
    this.tone('square', 95, 60, 0.7, 0.2, 0.05, 0.06, 0.3);
  }

  /** A boss gathering a blow: a low rising growl. */
  windup(at: { x: number; y: number; z: number }): void {
    if (this.sample('growl', 0.75, at)) return;
    if (!this.ctx) return;
    this.tone('sawtooth', 44, 96, 0.55, 0.22, 0, 0.15, 0.1);
    this.noise(0.5, 'lowpass', 200, 700, 0.3, 0.25);
  }

  stomp(): void {
    if (this.sample('stomp', 0.8)) return;
    this.tone('sine', 90, 30, 0.3, 0.8);
    this.noise(0.18, 'lowpass', 600, 80, 0.8, 0.5);
  }

  /**
   * Something breaks (Breakables): a sharp crack, then a crumble of stone and wood that lasts and deepens with the size
   * of what came down (`size` 0..1, a barrel to a cathedral), `near` 0..1 by distance.
   */
  crumble(size: number, near = 1, material: 'stone' | 'wood' | 'bone' = 'stone'): void {
    if (near <= 0.02) return;
    const g = near * (0.5 + size * 0.5);
    // A recorded collapse (a building, a wall, timber giving way) or a spill of debris or splinters, with stone and
    // timber knocking over the fall.
    const wood = material === 'wood';
    const take = size >= 0.6 ? (wood ? 'collapse-wood' : 'collapse-stone') : wood ? 'wood-break' : material === 'bone' ? 'bone-clatter' : 'debris';
    if (this.sample(take, g * (size >= 0.6 ? 0.9 : 0.7), undefined, 1 - size * 0.12)) {
      const knocks = 1 + Math.round(size * 3);
      for (let i = 0; i < knocks; i++) this.samples?.play(i % 3 === 2 ? 'hit-wood' : 'hit-stone', { gain: g * 0.5 * (1 - i / (knocks + 2)), rate: 0.75 - size * 0.15, delay: 0.1 + i * (0.08 + size * 0.25) * Math.random() });
      return;
    }
    const takes = 2 + Math.round(size * 5);
    for (let i = 0; i < takes; i++) this.samples?.play(i % 3 === 2 ? 'hit-wood' : 'hit-stone', { gain: g * (1 - i / (takes + 2)), rate: 0.75 - size * 0.15, delay: i * (0.08 + size * 0.25) * Math.random() });
    this.noise(0.06, 'highpass', 2400, 1200, 1, 0.55 * g);
    this.tone('square', 140 + Math.random() * 40, 60, 0.05, 0.12 * g);
    const n = 4 + Math.round(size * 14);
    for (let i = 0; i < n; i++) {
      const at = 0.04 + Math.pow(i / n, 1.3) * (0.4 + size * 1.6) + Math.random() * 0.05;
      this.noise(0.07 + Math.random() * 0.08, 'bandpass', 500 + Math.random() * 1400, 300, 3, 0.22 * g * (1 - (i / n) * 0.6), at, 0.003);
    }
    if (size > 0.3) {
      this.tone('sine', 70, 28, 0.6 + size * 1.4, 0.7 * g, 0.05);
      this.noise(0.8 + size * 1.6, 'lowpass', 420, 60, 0.7, 0.45 * g, 0.08);
    }
  }

  /** A part comes off (no blood, 2026-11-16): a dry crack and a short tearing rip of cloth or hide. */
  sever(): void {
    if (this.sample('sever', 0.6)) return;
    this.sample('slice', 0.5);
    this.noise(0.05, 'highpass', 2600, 1400, 1.2, 0.4);
    this.noise(0.14, 'bandpass', 1800, 700, 1.6, 0.28, 0.03);
    this.tone('triangle', 180, 70, 0.08, 0.18);
  }

  /** A friend lies down out of reach (co-op): a low heartbeat, lub-dub. */
  heartbeat(): void {
    this.tone('sine', 72, 44, 0.13, 0.55);
    this.tone('sine', 66, 40, 0.15, 0.42, 0.24);
  }

  /** Something soft lands (a severed limb): a dull thud. */
  thud(): void {
    if (this.sample('thud', 0.6)) return;
    this.sample('hit-flesh', 0.35, undefined, 0.8);
    this.tone('sine', 110, 50, 0.12, 0.35);
    this.noise(0.06, 'lowpass', 400, 120, 1, 0.25);
  }

  /**
   * The spells' own sounds (2026-11-15), all made here from noise and tones: the explosion's whoomph and crackle, the
   * frost's glassy crack, the storm's zap, the wind's rush, the slam's rumble, the vortex's hum, the growth's chime.
   */
  spell(kind: 'whoomph' | 'crackle' | 'frost' | 'zap' | 'wind' | 'rumble' | 'vortex' | 'grow' | 'chain' | 'charge' | 'moon' | 'whoosh' | 'grind'): void {
    if (this.sample(SPELL_TAKES[kind][0], SPELL_TAKES[kind][1])) return;
    switch (kind) {
      case 'whoomph':
        this.sample('explosion', 0.9);
        this.tone('sine', 90, 28, 0.7, 1.0);
        this.noise(0.9, 'lowpass', 2400, 120, 0.7, 0.9, 0, 0.01);
        this.noise(0.25, 'highpass', 3000, 1500, 0.7, 0.35);
        for (let i = 0; i < 9; i++) this.noise(0.04, 'bandpass', 2500 + Math.random() * 3000, 2000, 3, 0.18, 0.15 + Math.random() * 0.7);
        break;
      case 'crackle':
        for (let i = 0; i < 12; i++) this.noise(0.03, 'bandpass', 1800 + Math.random() * 4000, 1500, 4, 0.16, Math.random() * 0.8);
        this.noise(0.8, 'lowpass', 900, 300, 0.5, 0.25, 0, 0.1);
        break;
      case 'frost':
        this.tone('triangle', 2400, 3800, 0.18, 0.25);
        this.tone('sine', 5200, 4100, 0.5, 0.12, 0.05);
        this.noise(0.25, 'highpass', 6000, 3000, 1, 0.35);
        this.noise(0.08, 'bandpass', 3500, 2000, 6, 0.3, 0.12);
        break;
      case 'zap':
        this.tone('sawtooth', 1400, 90, 0.25, 0.4);
        this.noise(0.12, 'highpass', 5000, 1200, 0.8, 0.55);
        this.tone('square', 60, 40, 0.4, 0.25, 0.05);
        break;
      case 'wind':
        this.noise(0.9, 'bandpass', 400, 2600, 1.2, 0.5, 0, 0.12);
        this.noise(0.7, 'bandpass', 900, 300, 2, 0.25, 0.2, 0.1);
        break;
      case 'rumble':
        this.tone('sine', 55, 30, 1.1, 1.0);
        this.noise(1.2, 'lowpass', 500, 60, 0.6, 0.8, 0, 0.02);
        this.noise(0.15, 'bandpass', 1200, 400, 1, 0.4);
        break;
      case 'vortex':
        this.tone('sawtooth', 70, 140, 1.6, 0.25, 0, 0.3, 0.4);
        this.tone('sine', 140, 280, 1.6, 0.2, 0, 0.3, 0.4);
        this.noise(1.6, 'bandpass', 200, 1400, 3, 0.3, 0, 0.4);
        break;
      case 'grow':
        [392, 523, 659, 784, 1046].forEach((f, i) => this.tone('sine', f, f * 1.01, 0.5, 0.18, i * 0.09, 0.02, 0.3));
        this.noise(0.9, 'bandpass', 300, 900, 1, 0.2, 0, 0.2);
        break;
      case 'chain':
        for (let i = 0; i < 6; i++) this.tone('square', 1800 + i * 120, 1500, 0.04, 0.12, i * 0.045);
        this.noise(0.2, 'bandpass', 2600, 1200, 2, 0.25);
        break;
      case 'charge':
        this.noise(0.6, 'lowpass', 600, 2400, 0.8, 0.45, 0, 0.05);
        this.tone('sawtooth', 80, 160, 0.5, 0.3);
        break;
      case 'moon':
        this.tone('sine', 220, 110, 2.0, 0.4, 0, 0.4, 0.8);
        this.tone('triangle', 330, 165, 2.0, 0.25, 0.1, 0.4, 0.8);
        this.noise(1.6, 'lowpass', 800, 200, 0.6, 0.3, 0, 0.5);
        break;
      case 'whoosh':
        this.noise(0.35, 'bandpass', 500, 2200, 1, 0.4, 0, 0.04);
        break;
      case 'grind':
        this.noise(0.8, 'lowpass', 300, 900, 0.8, 0.5, 0, 0.1);
        break;
    }
  }

  /** A sound that lasts `seconds` (Beds.ts): the tornado's roar, the fire's crackle, the black hole's drone. */
  bed(kind: BedKind, seconds: number): void {
    if (!this.ctx) return;
    // The recorded CC0 loop under it (the wind for a tornado, the fireplace for fire), when loaded.
    if (kind === 'tornado') this.samples?.loop('loop-tornado', seconds, { gain: 0.9 });
    else if (kind === 'hole') this.samples?.loop('suction-drone', seconds, { gain: 0.8 });
    else if (kind === 'fire') this.samples?.loop('fire-loop', seconds, { gain: 0.7 });
    for (const c of bedPlan(kind, seconds)) {
      if (c.tone) this.tone(c.tone, c.f0, c.f1, c.dur, c.peak, c.at, c.attack, 0.2);
      else this.noise(c.dur, c.filter, c.f0, c.f1, c.q, c.peak, c.at, c.attack);
    }
  }

  /** Skill cast: a bright sweep. */
  cast(): void {
    if (this.sample('staff-cast', 0.55)) return;
    this.tone('sine', 400, 1600, 0.3, 0.3);
    this.noise(0.3, 'bandpass', 800, 5000, 1.5, 0.25);
  }

  /** Burst: rising arpeggio and a boom. */
  burst(): void {
    if (this.sample('explosion', 0.9)) { this.sample('shimmer', 0.4, undefined, 1.1); return; }
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('triangle', f, f, 0.25, 0.3, i * 0.06, 0.004, 0.15));
    this.tone('sine', 80, 30, 0.6, 0.9, 0.3);
    this.noise(0.6, 'lowpass', 3000, 200, 0.5, 0.6, 0.3);
  }

  dodge(): void {
    if (this.sample('dodge', 0.5)) { this.sample('cloth', 0.35); return; }
    this.noise(0.18, 'bandpass', 600, 2400, 0.9, 0.3, 0, 0.02);
  }

  /** UI tick. */
  click(): void {
    if (this.sample('ui-click', 0.35)) return;
    this.tone('square', 1800, 1400, 0.03, 0.12, 0, 0.002, 0.03);
  }

  /** A combo tier reached (game/Hype.ts): a quick rising arpeggio, higher and longer the higher the tier. */
  comboUp(tier: number): void {
    if (this.sample('combo', 0.45, undefined, Math.pow(1.06, tier - 1))) return;
    const root = 523 * Math.pow(1.122, tier - 1);
    [1, 1.26, 1.5, 2].slice(0, 2 + Math.min(2, tier)).forEach((m, i) => this.tone('square', root * m, root * m, 0.09, 0.09, i * 0.05, 0.002, 0.06));
    if (tier >= 4) this.noise(0.25, 'highpass', 5000, 9000, 0.4, 0.1, 0.12);
  }

  /** Kills in a row (Hype.kill): one chime per kill, climbing, over a thump. */
  multiKill(n: number): void {
    if (this.sample('combo', 0.55, undefined, 1.12)) { this.sample('body-fall', 0.4, undefined, 0.9); return; }
    this.tone('sine', 90, 45, 0.25, 0.5, 0, 0.004, 0.15);
    for (let i = 0; i < Math.min(6, n); i++) { const f = 784 * Math.pow(1.19, i); this.tone('triangle', f, f, 0.14, 0.2, 0.04 + i * 0.07, 0.002, 0.1); }
  }

  /** A chest opening: a creak of old wood, the lid's knock, a shower of coins and a sparkle. */
  chest(): void {
    if (this.sample('chest-open', 0.6)) { this.coins(5); return; }
    this.tone('sawtooth', 210, 140, 0.35, 0.06, 0, 0.03, 0.1);
    this.noise(0.08, 'lowpass', 600, 200, 1, 0.4, 0.32);
    this.coins(7);
    [1046, 1318, 1568, 2093].forEach((f, i) => this.tone('sine', f, f, 0.4, 0.12, 0.38 + i * 0.06, 0.004, 0.3));
  }

  /** A level gained: a bright fanfare (C E G C, then the chord) and a shimmer. */
  levelUp(): void {
    if (this.sample('level-up', 0.65)) return;
    [523, 659, 784, 1046].forEach((f, i) => this.tone('square', f, f, 0.12, 0.14, i * 0.09, 0.004, 0.08));
    [523, 659, 784, 1046].forEach((f) => this.tone('triangle', f, f, 0.9, 0.12, 0.38, 0.01, 0.6));
    this.noise(0.9, 'highpass', 6000, 10000, 0.4, 0.1, 0.38, 0.05);
  }

  /** A rare drop (rarity 3+): a slot machine's rattle and the payout chord. */
  jackpot(): void {
    if (this.sample('jackpot', 1)) { this.coins(6); return; }
    for (let i = 0; i < 12; i++) this.tone('square', i % 2 ? 1568 : 1318, i % 2 ? 1568 : 1318, 0.05, 0.08, i * 0.045, 0.002, 0.03);
    [784, 988, 1175, 1568].forEach((f) => this.tone('triangle', f, f, 0.9, 0.14, 0.56, 0.01, 0.6));
    this.coins(8);
  }

  /** A silly title earned (Hype.Titles): a kazoo's ta-da. */
  tada(): void {
    if (this.sample('quest', 0.6)) return;
    this.tone('sawtooth', 466, 470, 0.14, 0.09, 0, 0.01, 0.05);
    this.tone('sawtooth', 698, 704, 0.45, 0.1, 0.16, 0.01, 0.25);
    this.tone('sawtooth', 703, 692, 0.45, 0.04, 0.16, 0.01, 0.25);
  }

  /** Hired a companion / bought something. */
  fanfare(): void {
    if (this.sample('fanfare', 0.6)) return;
    [659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.3, 0.3, i * 0.1, 0.005, 0.2));
    this.coins(2);
  }

  heal(): void {
    if (this.sample('heal', 0.55)) return;
    this.tone('sine', 880, 1320, 0.4, 0.25, 0, 0.02, 0.3);
    this.tone('sine', 1320, 1760, 0.5, 0.15, 0.1, 0.02, 0.3);
  }

  talk(): void {
    if (this.sample('ui-open', 0.4)) return;
    this.tone('triangle', 520, 620, 0.08, 0.15, 0, 0.004, 0.06);
    this.tone('triangle', 620, 740, 0.08, 0.12, 0.08, 0.004, 0.06);
  }

  footstep(surface: 'grass' | 'stone' | 'wood' | 'snow' | 'water' = 'grass', gain = 1): void {
    if (!this.sample(surface === 'water' ? 'splash-step' : `step-${surface}`, (surface === 'water' ? 0.4 : 0.35) * gain)) this.noise(0.05, 'lowpass', 500, 120, 0.8, 0.12 * gain);
  }

  /** A stroke through the water. */
  swim(): void {
    this.sample('swim', 0.4);
  }

  /** A frozen body bursting into ice. */
  shatter(): void {
    if (this.sample('ice-shatter', 0.7)) return;
    this.spell('frost');
  }

  /** A door opening and shutting behind (into a room and out). */
  door(): void {
    if (this.sample('creak', 0.5)) return;
    this.tone('sawtooth', 210, 140, 0.35, 0.05, 0, 0.03, 0.1);
  }

  /** A panel or menu closing. */
  close(): void {
    if (this.sample('ui-close', 0.3)) return;
    this.tone('square', 1400, 1100, 0.03, 0.1, 0, 0.002, 0.03);
  }

  /** Sir Aldric drawing his greatsword (taking over the fight). */
  draw(): void {
    if (this.sample('blade-draw', 0.45)) return;
    this.noise(0.25, 'highpass', 3000, 6000, 0.8, 0.12, 0, 0.02);
  }

  /** An axe or a blade biting wood (Sir Aldric's blows on trees and timber). */
  chop(): void {
    this.sample('chop', 0.7);
  }

  /** Updates the HRTF listener (call each frame from the camera or hero). */
  setListener(x: number, y: number, z: number, yaw = 0): void {
    // (A camera glitch, NaN or Infinity, skips a frame: the listener's setters throw on them.)
    if (!this.listener || !Number.isFinite(x + y + z + yaw)) return;
    // (Firefox's listener has no AudioParams, only the older setPosition / setOrientation: setting positionX there
    // threw every frame and stopped the game on its title screen, 2026-11-23.)
    if (!this.listener.positionX) {
      this.listener.setPosition(x, y, z);
      this.listener.setOrientation(-Math.sin(yaw), 0, -Math.cos(yaw), 0, 1, 0);
      return;
    }
    this.listener.positionX.value = x;
    this.listener.positionY.value = y;
    this.listener.positionZ.value = z;
    this.listener.forwardX.value = -Math.sin(yaw);
    this.listener.forwardY.value = 0;
    this.listener.forwardZ.value = -Math.cos(yaw);
    this.listener.upX.value = 0;
    this.listener.upY.value = 1;
    this.listener.upZ.value = 0;
  }

  /**
   * Spatial effect at a world point: `make` builds nodes into a panner (HRTF) wired to the effects master.
   */
  playAt(x: number, y: number, z: number, make: (ctx: AudioContext, dest: AudioNode) => void): void {
    if (!this.ctx || !this.master) return;
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 4;
    panner.maxDistance = 40;
    panner.rolloffFactor = 1;
    panner.positionX.value = x;
    panner.positionY.value = y;
    panner.positionZ.value = z;
    panner.connect(this.master);
    make(this.ctx, panner);
  }

  /** A sip from the cup, no straw: slow, thick, a swallow (lean from a double cup: the user, 2026-11-22). `gain` 0..1. */
  slurp(gain = 1, pos?: { x: number; y: number; z: number }): void {
    if (!this.ctx || gain <= 0.01) return;
    if (this.sample('sip', 0.5 * gain, pos)) return;
    const synth = (out: AudioNode, base: number) => {
      for (let i = 0; i < 3; i++) {
        const at = i * 0.11 + Math.random() * 0.03;
        this.noiseAt(out, base + at, 0.09, 'bandpass', 900 + Math.random() * 300, 2200, 6, 0.22 * gain, 0.01);
        this.toneAt(out, base + at + 0.02, 'sine', 260 + i * 40, 520 + i * 60, 0.07, 0.05 * gain);
      }
      this.toneAt(out, base + 0.38, 'sine', 180, 120, 0.12, 0.06 * gain);
    };
    if (pos) this.playAt(pos.x, pos.y, pos.z, (ctx, dest) => synth(dest, ctx.currentTime));
    else synth(this.master!, this.now);
  }

  /**
   * The castle throne's whoopee cushion (the playtest of 2026-11-14: "something hilarious"): a low buzzing flutter that
   * sags in pitch, then a slide whistle as the sitter is launched.
   */
  fart(): void {
    if (!this.ctx) return;
    for (let i = 0; i < 16; i++) {
      const f = 105 - i * 2.4 + Math.random() * 14;
      this.tone('sawtooth', f, f * 0.85, 0.05, 0.16 * (1 - i / 22), i * 0.042, 0.004, 0.02);
    }
    this.noise(0.75, 'lowpass', 320, 140, 1, 0.1, 0, 0.01);
    this.tone('sine', 380, 1500, 0.55, 0.12, 0.62, 0.02, 0.08);
  }

  /** A hand rummaging in a leather pouch. */
  rustle(): void {
    if (this.sample('rustle', 0.4)) return;
    if (!this.ctx) return;
    for (let i = 0; i < 4; i++) this.noise(0.07, 'bandpass', 2400 + Math.random() * 1600, 1800, 2, 0.06, i * 0.09 + Math.random() * 0.03);
  }

  /** Munching a mushroom: soft, wet crunches. */
  munch(): void {
    if (this.sample('munch', 0.8)) return;
    if (!this.ctx) return;
    for (let i = 0; i < 4; i++) this.noise(0.06, 'lowpass', 1400, 500, 1, 0.12, i * 0.16 + Math.random() * 0.03, 0.004);
  }

  /**
   * Plays a recorded line from public/audio (loaded once) on `channel`, the line that channel was still saying fading
   * out under it: one speaker at a time among the NPCs, one among the mobs, the stone head on its own. A line whose
   * clip is still loading when a newer one is asked for on its channel is dropped. Resolves to the line's length in
   * seconds, 0 if it did not play.
   */
  async voice(url: string, gain = 1, channel: VoiceChannel = 'npc', rate = 1): Promise<number> {
    if (!this.ctx || gain <= 0.01) return 0;
    const seq = (this.voiceSeq.get(channel) ?? 0) + 1;
    this.voiceSeq.set(channel, seq);
    let p = this.clips.get(url);
    if (!p) {
      const ctx = this.ctx;
      p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((b) => ctx.decodeAudioData(b))
        // (A line that would not load is not kept: the next time it is said it is asked for again.)
        .catch(() => { this.clips.delete(url); return null; });
      this.clips.set(url, p);
    }
    const buf = await p;
    // (A newer line took the channel while this one loaded: it plays, this one does not.)
    if (!buf || !this.ctx || this.voiceSeq.get(channel) !== seq) return 0;
    return this.sayBuffer(buf, gain, channel, rate);
  }

  /**
   * An NPC's babble (audio/Babble: its line as samples) on `channel`, taking over from what that channel was saying,
   * like a recorded line. Resolves to its length in seconds (0 before unlock() or when too quiet to hear).
   */
  /** Whether a voice at `gain` would be heard (audio unlocked, loud enough): ask before synthesising one. */
  canSpeak(gain: number): boolean {
    return !!this.ctx && gain > 0.01;
  }

  babble(samples: Float32Array, sampleRate: number, gain = 1, channel: VoiceChannel = 'npc'): number {
    if (!this.ctx || !this.canSpeak(gain) || !samples.length) return 0;
    this.voiceSeq.set(channel, (this.voiceSeq.get(channel) ?? 0) + 1);
    const buf = this.ctx.createBuffer(1, samples.length, sampleRate);
    buf.getChannelData(0).set(samples);
    return this.sayBuffer(buf, gain * 0.55, channel, 1);
  }

  /** Plays a line's buffer on `channel`, fading out the one it takes over from. */
  private sayBuffer(buf: AudioBuffer, gain: number, channel: VoiceChannel, rate: number): number {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = Math.min(1.5, gain * 1.2);
    src.connect(g).connect(this.master!);
    this.hush(channel);
    const line = { src, gain: g };
    this.voices.set(channel, line);
    src.onended = () => { if (this.voices.get(channel) === line) this.voices.delete(channel); };
    src.start();
    return buf.duration / rate;
  }

  /** Fades the line playing on `channel` out (VOICE_FADE) and stops it. */
  private hush(channel: VoiceChannel): void {
    const line = this.voices.get(channel);
    if (!line || !this.ctx) return;
    this.voices.delete(channel);
    const t = this.ctx.currentTime;
    line.gain.gain.setValueAtTime(line.gain.gain.value, t);
    line.gain.gain.linearRampToValueAtTime(0, t + VOICE_FADE);
    line.src.stop(t + VOICE_FADE);
  }

  /**
   * Where effects synthesised outside this class plug in (CombatSfx, through toneAt / noiseAt): the effects' master
   * gain, so they share the effects' volume, the muffle and the compressor. Null until unlock().
   */
  get sfxInput(): AudioNode | null { return this.master; }
}
