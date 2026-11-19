import { Vector3, type Object3D } from 'three';

/**
 * The world's own sounds (the sound overhaul of 2026-11-19: "all the other sounds should be actual realistic
 * sounds"): a torch or a campfire crackles, a waterfall roars, a fountain splashes and the stream runs, each a recorded
 * CC0 loop (public/audio/sfx/loop-*) placed where the thing is. The world registers its sources as it builds them
 * (`soundAt`, `soundAlong`); every EMIT.every seconds the loudest source of each kind within reach of the listener
 * sets that kind's one voice: its level by distance (`emitGain`) and its direction (a panner at the source). A kind
 * out of reach fades to nothing and, after EMIT.linger seconds, lets its recording go (they are long).
 */

/** A place a sound comes from: writes the point nearest `from` into `out`, false when it is not to be heard now. */
export interface SoundSpot { cat: string; r: number; gain: number; at(out: Vector3, from: Vector3): boolean }

/** A fire's crackle by its size (fire()'s scale): candles and wicks are silent, a campfire carries. */
export function fireSound(scale: number): { r: number; gain: number } | null {
  if (scale < 0.25) return null;
  return { r: 4 + 8 * scale, gain: Math.min(0.85, 0.3 + 0.35 * scale) };
}

/** A waterfall's roar by its height (m). */
export function fallSound(height: number): { r: number; gain: number } {
  return { r: 18 + Math.min(30, height * 0.8), gain: Math.min(0.9, 0.45 + height * 0.015) };
}

/** A fountain's splash and the stream's run. */
export const FOUNTAIN_SOUND = { r: 13, gain: 0.55 } as const;
export const STREAM_SOUND = { r: 15, gain: 0.5 } as const;

/** Every source the world has registered. */
export const SOUND_SPOTS: SoundSpot[] = [];

export const EMIT = {
  /** Seconds between updates of the voices. */
  every: 0.2,
  /** Seconds a voice out of reach waits, silent, before its recording is let go. */
  linger: 8,
  /** Time constant of a voice's level changes (s). */
  glide: 0.35,
} as const;

/** The level of a source of `gain` heard from `d` metres: full at it, falling off as a square, silent from `r` out. */
export function emitGain(d: number, r: number, gain: number): number {
  if (d >= r) return 0;
  const k = 1 - d / r;
  return gain * k * k;
}

/** Shown in the scene now: in it, and neither it nor anything holding it hidden (a realm the player is not in). */
function shown(o: Object3D): boolean {
  let p: Object3D | null = o;
  while (p) {
    if (!p.visible) return false;
    if ((p as { isScene?: boolean }).isScene) return true;
    p = p.parent;
  }
  return false;
}

/** Registers `obj` as a source of `cat`, heard within `r` metres at `gain`. */
export function soundAt(obj: Object3D, cat: string, r: number, gain = 1, spots: SoundSpot[] = SOUND_SPOTS): void {
  spots.push({ cat, r, gain, at: (out) => { if (!shown(obj)) return false; obj.getWorldPosition(out); return true; } });
}

/** Registers a source spread along something (a stream): `near` writes its point nearest the listener. */
export function soundAlong(cat: string, r: number, gain: number, near: (out: Vector3, from: Vector3) => boolean, spots: SoundSpot[] = SOUND_SPOTS): void {
  spots.push({ cat, r, gain, at: near });
}

/** The parts of the engine the voices need (Audio provides them). */
interface EmitAudio {
  context: AudioContext | null;
  sfxInput: AudioNode | null;
  samples: { bed(cat: string, o?: { gain?: number; fade?: number; out?: AudioNode }): { stop(fade?: number): void } | null; evict(cat: string): void } | null;
}

interface Voice { gain: GainNode; pan: PannerNode; bed: { stop(fade?: number): void } | null; heard: number }

const _p = new Vector3();

export class Emitters {
  private readonly voices = new Map<string, Voice>();
  private wait = 0;

  constructor(private readonly audio: EmitAudio, private readonly spots: readonly SoundSpot[] = SOUND_SPOTS) {}

  /** Call every frame with the listener's position. */
  update(from: Vector3, dt: number): void {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = EMIT.every;
    const ctx = this.audio.context;
    const out = this.audio.sfxInput;
    const bank = this.audio.samples;
    if (!ctx || !out || !bank) return;
    const best = new Map<string, { g: number; x: number; y: number; z: number }>();
    for (const s of this.spots) {
      if (!s.at(_p, from)) continue;
      const g = emitGain(_p.distanceTo(from), s.r, s.gain);
      if (g <= 0.002 || (best.get(s.cat)?.g ?? 0) >= g) continue;
      best.set(s.cat, { g, x: _p.x, y: _p.y, z: _p.z });
    }
    const t = ctx.currentTime;
    for (const [cat, b] of best) {
      let v = this.voices.get(cat);
      if (!v) {
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        const pan = ctx.createPanner();
        pan.panningModel = 'equalpower';
        // (The level is set by distance here: the panner only gives the direction.)
        pan.rolloffFactor = 0;
        pan.positionX.setValueAtTime(b.x, t);
        pan.positionY.setValueAtTime(b.y, t);
        pan.positionZ.setValueAtTime(b.z, t);
        gain.connect(pan).connect(out);
        v = { gain, pan, bed: null, heard: t };
        this.voices.set(cat, v);
      }
      if (!v.bed) v.bed = bank.bed(cat, { gain: 1, fade: 0.6, out: v.gain });
      v.heard = t;
      v.gain.gain.setTargetAtTime(b.g, t, EMIT.glide);
      v.pan.positionX.setTargetAtTime(b.x, t, 0.15);
      v.pan.positionY.setTargetAtTime(b.y, t, 0.15);
      v.pan.positionZ.setTargetAtTime(b.z, t, 0.15);
    }
    for (const [cat, v] of this.voices) {
      if (best.has(cat)) continue;
      v.gain.gain.setTargetAtTime(0, t, EMIT.glide);
      if (t - v.heard < EMIT.linger) continue;
      v.bed?.stop(0.3);
      bank.evict(cat);
      try { v.gain.disconnect(); v.pan.disconnect(); } catch { /* gone */ }
      this.voices.delete(cat);
    }
  }
}
