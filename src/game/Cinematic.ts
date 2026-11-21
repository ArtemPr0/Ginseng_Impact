/**
 * A flashback (v15, "Who We Were"): a pure timeline of camera shots and subtitle lines. The caller (main.ts with
 * world/MemoryStage.ts) moves the camera to `sample(t)`, draws the letterbox and the line, and stages the actors.
 * Each shot eases from its start framing to its end one, then cuts to the next.
 */
export type V3 = readonly [number, number, number];

export interface Shot {
  seconds: number;
  from: { pos: V3; look: V3 };
  to: { pos: V3; look: V3 };
}

export interface Line {
  /** Seconds into the flashback. */
  at: number;
  seconds: number;
  who: string;
  /** At most 100 characters (the dialogue test checks every flashback). */
  text: string;
}

export interface Cinematic {
  shots: readonly Shot[];
  lines: readonly Line[];
}

export interface CineFrame {
  pos: [number, number, number];
  look: [number, number, number];
  shot: number;
  line: Line | null;
  /** The letterbox, 0 (open) to 1 (closed in). */
  bars: number;
  done: boolean;
}

/** Seconds the letterbox takes to close in, and to open again at the end. */
const BARS = 0.8;

export function cinematicLength(c: Cinematic): number {
  return c.shots.reduce((s, x) => s + x.seconds, 0);
}

const ease = (k: number) => k * k * (3 - 2 * k);
const mix = (a: V3, b: V3, k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export function sampleCinematic(c: Cinematic, t: number): CineFrame {
  const total = cinematicLength(c);
  const done = t >= total;
  let start = 0, i = 0;
  while (i < c.shots.length - 1 && t >= start + c.shots[i].seconds) { start += c.shots[i].seconds; i++; }
  const s = c.shots[i];
  const k = ease(Math.min(1, Math.max(0, (t - start) / s.seconds)));
  const line = c.lines.find((l) => t >= l.at && t < l.at + l.seconds) ?? null;
  const bars = done ? 0 : Math.min(1, t / BARS, (total - t) / BARS);
  return { pos: mix(s.from.pos, s.to.pos, k), look: mix(s.from.look, s.to.look, k), shot: i, line: done ? null : line, bars: Math.max(0, bars), done };
}
