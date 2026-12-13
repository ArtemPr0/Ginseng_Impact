/**
 * The air of each place: a recorded CC0 bed looped under everything (the sound overhaul of 2026-11-19: night insects
 * and wind on the island, the deep under the sea, a crypt's drip, a tavern's murmur; `bed`, public/audio/sfx/amb-*),
 * and, where a place has none (the dream) or before the bed has loaded on a machine with no samples at all, the old
 * synthesised one: a looped noise bed through a filter plus sparse one-shots. `zone()` is called every frame and acts
 * on change; beds fade across. Everything runs through the same muffle as the music.
 */
import type { Audio } from './Audio';

export interface Air {
  /** Bed: filter type, cutoff Hz, Q, gain. */
  filter: BiquadFilterType; hz: number; q: number; gain: number;
  /** A one-shot every `every` seconds (±50 %): sine at `tick` Hz (only under the synthesised bed). */
  tick?: { hz: number; every: number; gain: number; seconds: number };
  /** The recorded bed (a SampleBank category of seamless loops) and its level. */
  bed?: string;
  bedGain?: number;
  /** A recorded one-shot now and then over the bed (bubbles under the sea): category, every (s, ±50 %), gain. */
  shots?: { take: string; every: number; gain: number };
}

export const AIR: Record<string, Air> = {
  island: { filter: 'lowpass', hz: 420, q: 0.4, gain: 0.05, tick: { hz: 4300, every: 1.6, gain: 0.012, seconds: 0.05 }, bed: 'amb-island-night', bedGain: 0.7 },
  frost: { filter: 'lowpass', hz: 600, q: 0.4, gain: 0.06, bed: 'amb-frost', bedGain: 0.7 },
  galaxy: { filter: 'bandpass', hz: 300, q: 0.6, gain: 0.03, bed: 'amb-city-night', bedGain: 0.55 },
  vale: { filter: 'lowpass', hz: 520, q: 0.5, gain: 0.05, tick: { hz: 3900, every: 1.1, gain: 0.014, seconds: 0.06 }, bed: 'amb-vale', bedGain: 0.7 },
  graveyard: { filter: 'bandpass', hz: 240, q: 1.1, gain: 0.07, bed: 'amb-graveyard', bedGain: 0.75 },
  sunken: { filter: 'lowpass', hz: 170, q: 0.7, gain: 0.12, bed: 'amb-underwater', bedGain: 0.95, shots: { take: 'bubbles', every: 5, gain: 0.25 } },
  dream: { filter: 'bandpass', hz: 640, q: 2, gain: 0.025 },
  treehouse: { filter: 'lowpass', hz: 260, q: 0.4, gain: 0.025, bed: 'amb-forest', bedGain: 0.6 },
  'tavern-room': { filter: 'lowpass', hz: 300, q: 0.4, gain: 0.03, bed: 'amb-tavern', bedGain: 0.45 },
  'lune-castle': { filter: 'lowpass', hz: 240, q: 0.5, gain: 0.03, bed: 'amb-hall', bedGain: 0.6 },
  pit: { filter: 'lowpass', hz: 420, q: 0.5, gain: 0.04, bed: 'amb-hall', bedGain: 0.4 },
  'castle-hall': { filter: 'lowpass', hz: 240, q: 0.5, gain: 0.03, bed: 'amb-hall', bedGain: 0.6 },
  // The Endless Halls: the fluorescent hum (a narrow band round 120 Hz over the hall's room tone).
  halls: { filter: 'bandpass', hz: 120, q: 4, gain: 0.05, bed: 'amb-hall', bedGain: 0.5 },
  // The Glyph Gorge (Df-HyTeOhox): the river and the falls under a drizzle (the vale's river bed), a little brighter.
  ascii: { filter: 'lowpass', hz: 700, q: 0.5, gain: 0.05, bed: 'amb-vale', bedGain: 0.8 },
  starsea: { filter: 'lowpass', hz: 900, q: 0.6, gain: 0.05, bed: 'amb-vale', bedGain: 0.7 },
  goblins: { filter: 'lowpass', hz: 1200, q: 0.6, gain: 0.05, bed: 'amb-vale', bedGain: 0.8 },
  // The Bone Quarter (Dgsyfypzjri): the bay lapping at the quay under the street's noise.
  bones: { filter: 'lowpass', hz: 1400, q: 0.6, gain: 0.05, bed: 'amb-vale', bedGain: 0.6 },
  'crypt-room': { filter: 'lowpass', hz: 220, q: 0.6, gain: 0.04, tick: { hz: 1500, every: 2.8, gain: 0.03, seconds: 0.09 }, bed: 'amb-cave', bedGain: 0.7 },
};

/** The parts of the engine the air needs (Audio provides them). */
interface AirAudio {
  context: AudioContext | null;
  musicInput: AudioNode | null;
  samples: { urls(cat: string): string[]; bed(cat: string, o?: { gain?: number; fade?: number; out?: AudioNode }): { stop(fade?: number): void } | null; evict(cat: string): void } | null;
  toneAt: Audio['toneAt'];
  sample(cat: string, gain?: number): boolean;
}

export class Ambience {
  private here: string | null = null;
  private bed: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  /** The recorded bed playing, its category, and whether one is still loading for this place. */
  private rec: { stop(fade?: number): void } | null = null;
  private recCat: string | null = null;
  private waiting = false;
  private wait = 2;

  constructor(private readonly audio: AirAudio) {}

  /** Call every frame with the zone id (a realm's id, or null for the island). */
  zone(id: string | null, dt: number): void {
    const ctx = this.audio.context, out = this.audio.musicInput;
    if (!ctx || !out) return;
    const key = id ?? 'island';
    const air = AIR[key] ?? AIR.island;
    if (key !== this.here) {
      this.here = key;
      this.leave();
      const bank = this.audio.samples;
      // A recorded bed when the place has one and its takes ship (it starts once loaded); the synthesised one otherwise.
      if (air.bed && bank && bank.urls(air.bed).length) { this.waiting = true; this.recCat = air.bed; } else this.swap(ctx, out, air);
    }
    if (this.waiting && this.recCat) {
      const r = this.audio.samples?.bed(this.recCat, { gain: air.bedGain ?? 0.7, fade: 3, out });
      if (r) { this.rec = r; this.waiting = false; }
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    if (this.recCat) {
      if (!air.shots) return;
      this.wait = air.shots.every * (0.5 + Math.random());
      this.audio.sample(air.shots.take, air.shots.gain);
      return;
    }
    const tick = air.tick;
    if (!tick) return;
    this.wait = tick.every * (0.5 + Math.random());
    this.audio.toneAt(out, ctx.currentTime, 'sine', tick.hz, tick.hz * 0.97, tick.seconds, tick.gain);
  }

  /** Fades the place's bed out (recorded or synthesised) and lets the recorded one's takes go. */
  private leave(): void {
    this.rec?.stop(2.5);
    this.rec = null;
    if (this.recCat) this.audio.samples?.evict(this.recCat);
    this.recCat = null;
    this.waiting = false;
    const ctx = this.audio.context;
    if (this.bed && ctx) {
      const now = ctx.currentTime;
      const { src, gain } = this.bed;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + 2);
      src.stop(now + 2.1);
      this.bed = null;
    }
  }

  private swap(ctx: AudioContext, out: AudioNode, air: Air): void {
    const now = ctx.currentTime;
    // Four seconds of noise, looped: long enough that the ear finds no pattern.
    const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = air.filter; f.frequency.value = air.hz; f.Q.value = air.q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(air.gain, now + 2);
    src.connect(f); f.connect(gain); gain.connect(out);
    src.start(now);
    this.bed = { src, gain };
  }
}
