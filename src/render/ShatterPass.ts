/**
 * The screen itself breaking (round 11, the quake reels DhEHHzEOGeE / DhGN75ANhdA / DhI91CLu9oh): long cracks struck
 * out of Sir Aldric's two fists across the picture, the frame broken into a dozen or two big shards that slide apart,
 * turn and swell (each still showing its piece of the world, askew, its colours split into a rainbow at its edges, the
 * night showing between them), the world split in two along one jagged crack down the frame (its halves moved apart,
 * deep-blue starry sky between them, widening upward from over his head), one beat of the picture as white line art
 * on the dark with the crack a bolt of light from top to bottom (the impact frame), a white-gold flash, and the shards
 * falling away off the scene as it is now. And the beat of black before Orlan's Convergence is let go (the twin-orb
 * reels DhDfL5aPBKW / DhGU7qWOhUU): the picture gone but for one bright point and a thin streak.
 *
 * (The playtest of 2026-12-26: "this animation looks terrible and nothing like the spell from instagram reel". It was
 * a honeycomb of sixty small cells that barely moved, thin sparkler lines and a spike of sky tapering upward. And the
 * third look that evening: "a crack that looks like an upside christmas tree, it should instead look like we're
 * splitting the world into half with a crack". The sky was a V laid over the picture, its sides sawn in regular steps.
 * And 2026-12-27: "this spell cracks the entire screen, but instead it should crack just near the area where the spell
 * is cast". Every shard of the frame slid and turned, corner to corner. Now the frame breaks only within `reach` of his
 * fists (breakReach: a few metres of the world, as the camera sees them), less far down than up: he and the ground at
 * his feet stay whole, as in the reels, and so do the frame's sides and corners. The one crack up the sky stays.)
 *
 * It has no clock: the spell writes a cue (ShatterCue) every frame and the pass draws exactly that, so the timeline
 * lives in combat/SmallMagic (worldbreakScreen, convergenceScreen) where it is tested. Everything is laid out in
 * screen space with the frame's height as the unit, so any resolution shows the same picture. Runs after the output
 * pass (on the finished, tone-mapped frame) and before FXAA and the glyphs; off (no cost) while no cue is up.
 */
import { Color, NoColorSpace, Vector2, Vector3, type Texture } from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/** How much of each part of the break shows, 0..1. */
export interface ShatterLevels {
  /** The cracks struck out of the two points: how far they have run. */
  crack: number;
  /** The frame in shards: how far they have slid and turned. */
  shard: number;
  /** The split: how far the picture's two halves have been moved apart along the crack between the points. */
  wedge: number;
  /** Speed lines toward the points. */
  lines: number;
  /** The flash (in the cue's `tint`). */
  flash: number;
  /** The picture gone to black, but for a bright point and a streak at `a`. */
  black: number;
  /** The impact frame: the picture as white line art on the dark, the crack a bolt of light down the whole frame. */
  ink: number;
  /** The shards falling away, each in its own time, off the scene as it now is. */
  fall: number;
}

/** What a spell holds on the screen's break: it writes the levels every frame, and sets `done` when it is over. */
export interface ShatterCue extends ShatterLevels {
  /** The two points it breaks from, in the world (the renderer finds them on the screen): the fists, or one point twice. */
  a: Vector3;
  b: Vector3;
  /** The flash's colour, and the tinge of the point in the dark. */
  tint: number;
  /** Which way it breaks: its own for every cast. */
  seed: number;
  done: boolean;
}

/**
 * The break's shape. Lengths are in frame heights. `cells`: shards up the frame (`cheapCells` on Low); `slide`,
 * `jitter`, `turn`, `zoom`: how far a shard is thrown from the blow, how far astray, its turn end to end (radians) and
 * how much it swells; `fringe`: how far its colours split; `gap`, `lip`: the night between two shards and the lit edge
 * beside it. The split: its crack wanders `zig` to and fro in `zigRuns` straight runs to a frame height, with `zag` in
 * `zagRuns` finer ones across them, and leans up to `lean` a frame height; each half is moved `splitHair` off the crack
 * where it starts to open (over his head: `splitLift` of the way his fists are apart, above them) and `splitWide` more
 * for a frame height above that, and stepped up or down by `splitStep` of that (`splitStepMax` at most, and less and
 * less over the last `splitStepEase` of the way to the frame's top and foot: no half asks for the picture past them); in the
 * impact frame the crack is a bolt `bolt` to a side, and `boltOf` of the gap more; `stars` to a frame height in the
 * sky between. After the blast the shards fall out of the frame (shardFall): each is
 * `fallRate` of the fall along less up to `fallLag` of its own, and fades out over the last of it, from `fallOut` on
 * (fallRate less fallLag is 1: the last shard is gone as the fall ends). Where it breaks: `reachM` metres of the world
 * round his fists (breakReach), `reachMin` to `reachMax` of the frame's height; whole within `reachSoft` of that and
 * not at all past it, `reachDown` times less far down under the fists; the cracks struck out of them run `crackOf`
 * times the reach at the longest.
 */
export const SHATTER = {
  cells: 2.6, cheapCells: 1.8, slide: 0.11, jitter: 0.02, turn: 0.9, zoom: 0.22, fringe: 0.014, gap: 0.014, lip: 0.005,
  zig: 0.15, zigRuns: 5, zag: 0.07, zagRuns: 13, lean: 0.16,
  splitWide: 0.58, splitHair: 0.004, splitLift: 0.6, splitStep: 0.14, splitStepMax: 0.04, splitStepEase: 0.2, bolt: 0.011, boltOf: 0.14, stars: 60,
  fallRate: 1.7, fallLag: 0.7, fallOut: 0.85,
  reachM: 2.6, reachMin: 0.14, reachMax: 0.5, reachSoft: 0.7, reachDown: 2.6, crackOf: 1.3,
} as const;

/** A level under this is nothing (a fade's last hair does not keep a whole pass running). */
const ON = 0.002;
const LEVELS = ['crack', 'shard', 'wedge', 'lines', 'flash', 'black', 'ink', 'fall'] as const;

/** Whether there is anything to draw. */
export function shatterOn(c: ShatterLevels): boolean {
  return c.crack > ON || c.shard > ON || c.wedge > ON || c.lines > ON || c.flash > ON || c.black > ON || c.ink > ON || c.fall > ON;
}

/** A cue at rest. */
export function shatterCue(): ShatterCue {
  return { a: new Vector3(), b: new Vector3(), crack: 0, shard: 0, wedge: 0, lines: 0, flash: 0, black: 0, ink: 0, fall: 0, tint: 0xffffff, seed: Math.random() * 64, done: false };
}

/** Where a projected point (normalised device coordinates, Vector3.project) is on the screen, 0..1 from its lower left; the middle for one behind the camera. */
export function screenPoint(x: number, y: number, z: number): [number, number] {
  if (!(z <= 1) || !Number.isFinite(x) || !Number.isFinite(y)) return [0.5, 0.5];
  return [x * 0.5 + 0.5, y * 0.5 + 0.5];
}

// --- the maths, as the shader does it ---------------------------------------------------------------------------------

const fract = (x: number) => x - Math.floor(x);
/** Two numbers in [0, 1) for a cell. Mirrors the shader's h2. */
const h2 = (cx: number, cy: number, seed: number): [number, number] => [
  fract(Math.sin(cx * 127.1 + cy * 311.7 + seed) * 43758.5453),
  fract(Math.sin(cx * 269.5 + cy * 183.3 + seed) * 43758.5453),
];

/**
 * The shard the point (x, y) lies in (screen space: the frame's height the unit, the middle (0, 0)), with `cells`
 * shards to a frame height: its cell (cx, cy), its own point (sx, sy), and how near (x, y) is to the shard's edge
 * (0 on it). Mirrors the shader.
 */
export function shardCell(x: number, y: number, seed: number, cells: number): { cx: number; cy: number; sx: number; sy: number; edge: number } {
  const gx = x * cells, gy = y * cells, bx = Math.floor(gx), by = Math.floor(gy);
  let d1 = 100, d2 = 100, cx = bx, cy = by, sx = gx, sy = gy;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const kx = bx + i, ky = by + j;
      const r = h2(kx, ky, seed);
      // (Each cell's point keeps off its cell's rim, so the nearest is always one of the nine looked at.)
      const px = kx + 0.15 + 0.7 * r[0], py = ky + 0.15 + 0.7 * r[1];
      const d = Math.hypot(gx - px, gy - py);
      if (d < d1) { d2 = d1; d1 = d; cx = kx; cy = ky; sx = px; sy = py; } else if (d < d2) d2 = d;
    }
  }
  return { cx, cy, sx: sx / cells, sy: sy / cells, edge: (d2 - d1) / cells };
}

/**
 * How far gone the shard whose own number is `r` (0..1, the shader's hash of its cell) is when the fall is `fall`
 * (0..1) along: `mine`, its own fall; `keep`, how much of it still shows; and `wear`, how far it is worn from its
 * edges, tinted and lit along the worn rim. `near` is its share of the break (shardNear by how broken the frame is): a
 * shard that never broke has no edges to wear from, and gives way whole with the frame, as the halves do when there
 * are no shards. At `fall` 1 nothing is kept: the cue is dropped then, and a shard still showing would pop out.
 * Mirrors the shader.
 */
export function shardFall(fall: number, r: number, near = 1): { mine: number; keep: number; wear: number } {
  if (fall <= 0.001) return { mine: 0, keep: 1, wear: 0 };
  const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mine = Math.min(1, Math.max(0, fall * SHATTER.fallRate - r * SHATTER.fallLag));
  const live = step(0, 0.08, near);
  const whole = 1 - step(0.1, 0.7, fall), fell = 1 - step(SHATTER.fallOut, 1, mine);
  return { mine, keep: whole + (fell - whole) * live, wear: mine * live };
}

/**
 * Shards up the frame: SHATTER's `cells` (`cheapCells` on Low) in a frame as wide as it is tall or wider; more in a
 * taller one (the reel, 9:16), so that as many cross its width as cross a wide frame's height. Mirrors the shader.
 */
export function shardCells(aspect: number, cheap = false): number {
  const cells = cheap ? SHATTER.cheapCells : SHATTER.cells;
  return aspect > 0 && aspect < 1 ? cells / aspect : cells;
}

/**
 * How far round his fists the frame breaks (of its height): `reachM` metres of the world, seen from `dist` metres off
 * through a lens of `fovDeg` up the frame. Never under `reachMin` (a break too small to see) nor over `reachMax` (from
 * behind his shoulder the sides and corners stay whole); the most it may be when the camera cannot say. In a frame
 * taller than it is wide (`aspect` under 1: the reel) the most is that share of its width, not of its height: its
 * top and its foot stay whole.
 */
export function breakReach(dist: number, fovDeg: number, aspect = 1): number {
  const most = SHATTER.reachMax * (aspect > 0 && aspect < 1 ? aspect : 1);
  const tall = 2 * dist * Math.tan((fovDeg * Math.PI) / 360);
  if (!(dist > 0) || !(fovDeg > 0) || !(tall > 0)) return most;
  return Math.min(most, Math.max(SHATTER.reachMin, SHATTER.reachM / tall));
}

/**
 * How much of the break the shard whose own point is (sx, sy) takes, the blow at (ox, oy) and the break reaching
 * `reach`: all of it near the blow, none at the reach and past it, `reachDown` times nearer under the blow. A shard
 * goes by its own point, so it breaks as one piece. Mirrors the shader's nearBlow.
 */
export function shardNear(sx: number, sy: number, ox: number, oy: number, reach: number): number {
  const dx = sx - ox, dy = sy - oy;
  const d = Math.hypot(dx, dy < 0 ? dy * SHATTER.reachDown : dy);
  const a = reach * SHATTER.reachSoft, t = Math.min(1, Math.max(0, (d - a) / Math.max(reach - a, 1e-6)));
  return 1 - t * t * (3 - 2 * t);
}

/**
 * How the shard of cell (cx, cy), its own point at (sx, sy), is thrown by a blow at (ox, oy) when the frame is `amount`
 * (0..1) broken: its slide (dx, dy), out from the blow, further for some, a little astray; its turn (radians); and how
 * much it swells (`zoom`, 1 at rest). Mirrors the shader.
 */
export function shardShift(cx: number, cy: number, sx: number, sy: number, ox: number, oy: number, seed: number, amount: number): { dx: number; dy: number; turn: number; zoom: number } {
  if (amount === 0) return { dx: 0, dy: 0, turn: 0, zoom: 1 };
  const r = h2(cx + 17, cy + 17, seed);
  const ax = sx - ox, ay = sy - oy, l = Math.max(Math.hypot(ax, ay), 0.0001);
  const k = (0.35 + r[0]) * SHATTER.slide;
  return {
    dx: ((ax / l) * k + (r[0] - 0.5) * SHATTER.jitter) * amount,
    dy: ((ay / l) * k + (r[1] - 0.5) * SHATTER.jitter) * amount,
    turn: (r[1] - 0.5) * SHATTER.turn * amount,
    zoom: 1 + (r[0] - 0.35) * SHATTER.zoom * amount,
  };
}

/** One number in [0, 1) for `n`. Mirrors the shader's h1. */
const h1 = (n: number): number => fract(Math.sin(n * 12.9898) * 43758.5453);
/** A line through chance heights, one to each whole `k`, straight between them: runs that turn sharply. */
const runs = (k: number, salt: number): number => { const k0 = Math.floor(k), a = h1(k0 + salt); return a + (h1(k0 + 1 + salt) - a) * (k - k0) - 0.5; };
const fissureRaw = (y: number, seed: number): number =>
  SHATTER.zig * runs(y * SHATTER.zigRuns + seed * 1.37, 3.1) + SHATTER.zag * runs(y * SHATTER.zagRuns + seed * 2.11, 11.7) + SHATTER.lean * (h1(seed * 0.71 + 5) - 0.5) * y;

/**
 * The crack the world splits along: how far to the side it is at height `y` over the fists (frame heights; negative
 * under them). It runs the whole frame, in straight runs that turn sharply (long ones with short ones across them, so
 * no two turns are alike), leaning a little one way, and passes between the fists (0 at `y` 0). Mirrors the shader.
 */
export function fissure(y: number, seed: number): number {
  return fissureRaw(y, seed) - fissureRaw(0, seed);
}

/**
 * How far each half of the picture is moved off the crack at height `y` over where the split starts, when it is
 * `open` (0..1): nothing under it, a hair at it, and wider and wider above (the world opens upward, the sky between
 * its halves a quarter of the frame across at the top). Mirrors the shader.
 */
export function splitGap(y: number, open: number): number {
  if (open <= 0 || y <= -0.05) return 0;
  const u = Math.min(1, (y + 0.05) / 0.05), hair = y < 0 ? u * u * (3 - 2 * u) : 1;
  return open * (SHATTER.splitHair * hair + SHATTER.splitWide * Math.pow(Math.max(y, 0), 1.15));
}

/**
 * How much of its step a half keeps at height `y` of the frame (-0.5 its foot, 0.5 its top): all of it over most of the
 * frame, none at its top and foot. (A half stepped down shows, in its top rows, the picture from above the frame: the
 * night. With the rest of the frame whole that was a bar of stars along its top edge.) Mirrors the shader.
 */
function stepEase(y: number): number {
  const u = Math.min(1, Math.max(0, (Math.abs(y) - (0.5 - SHATTER.splitStepEase)) / SHATTER.splitStepEase));
  return 1 - u * u * (3 - 2 * u);
}

/**
 * The split at the point (x, y) of the screen, the fists' middle at (ox, oy), when it is `open` (0..1): which half
 * shows there (`side` -1 the left, 1 the right, 0 the gap between them), the point of the unbroken picture that half
 * shows there (qx, qy: the left half has been moved left and a little up, the right one right and down, each whole),
 * and `edge`, how far in from the tear that is (in the gap: how far from the nearer half). The split starts `lift`
 * over the fists (over his head: he is not cut in two). Mirrors the shader.
 */
export function splitAt(x: number, y: number, ox: number, oy: number, open: number, seed: number, lift = 0): { side: -1 | 0 | 1; qx: number; qy: number; edge: number } {
  const g = splitGap(y - oy - lift, open), v = Math.min(SHATTER.splitStepMax * open, SHATTER.splitStep * g) * stepEase(y);
  const lx = x + g, ly = y - v, dl = ox + fissure(ly - oy, seed) - lx;
  if (dl > 0) return { side: -1, qx: lx, qy: ly, edge: dl };
  const rx = x - g, ry = y + v, dr = rx - (ox + fissure(ry - oy, seed));
  if (dr >= 0) return { side: 1, qx: rx, qy: ry, edge: dr };
  return { side: 0, qx: x, qy: y, edge: Math.min(-dl, -dr) };
}

// --- the cues ---------------------------------------------------------------------------------------------------------

/** The cues spells hold (Renderer.shatterHold), folded into one picture each frame. */
export class ShatterCues {
  private readonly list: ShatterCue[] = [];
  private readonly levels: ShatterLevels = { crack: 0, shard: 0, wedge: 0, lines: 0, flash: 0, black: 0, ink: 0, fall: 0 };

  /** Cues not yet done. */
  get held(): number { return this.list.length; }

  hold(): ShatterCue {
    const c = shatterCue();
    this.list.push(c);
    return c;
  }

  /**
   * This frame's picture: each level the strongest any cue asks, drawn from the points, colour and seed of the cue
   * asking the most (`lead`); null when there is nothing to draw. Finished cues are let go.
   */
  frame(): { lead: ShatterCue; levels: ShatterLevels } | null {
    const l = this.levels;
    for (const k of LEVELS) l[k] = 0;
    let lead: ShatterCue | null = null, most = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      if (c.done) { this.list.splice(i, 1); continue; }
      let sum = 0;
      for (const k of LEVELS) { const v = Math.min(1, Math.max(0, c[k] || 0)); sum += v; if (v > l[k]) l[k] = v; }
      if (sum >= most) { most = sum; lead = c; }
    }
    return lead && shatterOn(l) ? { lead, levels: l } : null;
  }
}

// --- the shader -------------------------------------------------------------------------------------------------------

/** A number as GLSL wants a float written. */
const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));

export const SHATTER_FRAGMENT = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uRes;
  uniform vec2 uA;
  uniform vec2 uB;
  uniform float uCrack;
  uniform float uShard;
  uniform float uWedge;
  uniform float uLines;
  uniform float uFlash;
  uniform vec3 uFlashColor;
  uniform float uBlack;
  uniform float uInk;
  uniform float uFall;
  uniform float uSeed;
  uniform float uCheap;
  uniform float uReach;
  varying vec2 vUv;

  float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  vec2 h2(vec2 c) { return fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3))) + uSeed) * 43758.5453); }
  float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

  // Screen space with the frame's height as the unit and its middle at (0, 0): the same layout at any resolution.
  vec2 toP(vec2 uv, float asp) { return vec2((uv.x - 0.5) * asp, uv.y - 0.5); }
  vec2 toUv(vec2 p, float asp) { return vec2(p.x / asp + 0.5, p.y + 0.5); }

  // The shard p lies in: its cell and its own point; returns how near p is to the shard's edge (0 on it).
  float shardOf(vec2 p, float cells, out vec2 cell, out vec2 site) {
    vec2 g = p * cells;
    vec2 base = floor(g);
    float d1 = 100.0;
    float d2 = 100.0;
    cell = base;
    site = g;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 c = base + vec2(float(i), float(j));
        vec2 s = c + 0.15 + 0.7 * h2(c);
        float d = distance(g, s);
        if (d < d1) { d2 = d1; d1 = d; cell = c; site = s; }
        else if (d < d2) { d2 = d; }
      }
    }
    site = site / cells;
    return (d2 - d1) / cells;
  }

  // How a shard is thrown by a blow at o when the frame is amount broken: xy its slide, z its turn, w its swell.
  vec4 thrownBy(vec2 cell, vec2 site, vec2 o, float amount) {
    vec2 r = h2(cell + 17.0);
    vec2 away = site - o;
    float l = max(length(away), 0.0001);
    vec2 slide = away / l * (0.35 + r.x) * ${f(SHATTER.slide)} + (r - 0.5) * ${f(SHATTER.jitter)};
    return vec4(slide * amount, (r.y - 0.5) * ${f(SHATTER.turn)} * amount, 1.0 + (r.x - 0.35) * ${f(SHATTER.zoom)} * amount);
  }

  // How much of the break the shard whose own point is site takes, the blow at o: all near it, none past the reach,
  // and less far down under his fists (he and the ground at his feet stay whole).
  float nearBlow(vec2 site, vec2 o) {
    vec2 d = site - o;
    if (d.y < 0.0) d.y = d.y * ${f(SHATTER.reachDown)};
    return 1.0 - smoothstep(uReach * ${SHATTER.reachSoft}, uReach, length(d));
  }

  // What shows through the split, between the shards and past the frame's edge: a deep-blue night, darker overhead,
  // a pale cloud across it, with stars (none on Low).
  vec3 night(vec2 p) {
    vec3 c = mix(vec3(0.005, 0.03, 0.16), vec3(0.04, 0.1, 0.42), clamp(0.5 - p.y, 0.0, 1.0));
    if (uCheap < 0.5) {
      float cloud = 0.5 + 0.5 * sin(p.x * 5.0 + sin(p.y * 7.0 + uSeed) * 1.4 + uSeed);
      c += vec3(0.07, 0.16, 0.4) * cloud * cloud * (0.4 + 0.6 * clamp(p.y + 0.5, 0.0, 1.0));
      vec2 g = p * ${f(SHATTER.stars)};
      vec2 cell = floor(g);
      vec2 r = h2(cell + 41.0);
      vec2 at = fract(g) - 0.5 - (r - 0.5) * 0.6;
      float lit = step(0.82, h1(cell.x * 7.7 + cell.y * 131.3 + uSeed));
      c += lit * (1.0 - smoothstep(0.0, 0.22, length(at))) * vec3(0.9, 0.95, 1.0) * (0.5 + 0.5 * r.x);
    }
    return c;
  }

  // The frame at p, its red and blue pulled apart along fr (one plain tap on Low); the night where p is off the frame.
  vec3 frameAt(vec2 p, vec2 fr, float asp) {
    vec2 uv = toUv(p, asp);
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return night(p);
    if (uCheap > 0.5) return texture2D(tDiffuse, uv).rgb;
    return vec3(texture2D(tDiffuse, clamp(toUv(p + fr, asp), 0.0, 1.0)).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, clamp(toUv(p - fr, asp), 0.0, 1.0)).b);
  }

  // The picture's own lines at uv: how sharply its brightness changes to the right and upward (the impact frame).
  float lineArt(vec2 uv, float px, float asp) {
    float l0 = luma(texture2D(tDiffuse, uv).rgb);
    float lx = luma(texture2D(tDiffuse, uv + vec2(1.5 * px / asp, 0.0)).rgb);
    float ly = luma(texture2D(tDiffuse, uv + vec2(0.0, 1.5 * px)).rgb);
    return clamp((abs(lx - l0) + abs(ly - l0)) * 5.0 - 0.06, 0.0, 1.0);
  }

  // Cracks struck out of o: n rays at bearings of their own, each bent in straight runs, each grown to its own length
  // times grow, a soft light along each; here and there a cross-crack joins two of them, as in struck glass. px: one
  // pixel, in frame heights.
  float cracks(vec2 p, vec2 o, float n, float grow, float salt, float px) {
    vec2 d = p - o;
    float r = length(d);
    float a = r > 0.00001 ? atan(d.y, d.x) / 6.2831853 + 0.5 : 0.0;
    float sector = a * n;
    float id = mod(floor(sector), n);
    float k = r * 11.0;
    float k0 = floor(k);
    float bend = mix(h1(k0 + id * 7.31 + salt), h1(k0 + 1.0 + id * 7.31 + salt), k - k0) - 0.5;
    float mid = 0.5 + (h1(id * 3.17 + salt) - 0.5) * 0.5 + bend * 0.5 * smoothstep(0.0, 0.08, r);
    float off = abs(fract(sector) - mid) / n * 6.2831853 * r;
    // (Within the break: they ran the frame's whole height before, from a blow that now breaks only what is near it.)
    float len = (0.35 + 0.75 * h1(id * 5.3 + salt + 1.0)) * grow * uReach * ${SHATTER.crackOf};
    float along = clamp(r / max(len, 0.001), 0.0, 1.0);
    float wide = max(0.0048 * (1.0 - 0.7 * along), 1.5 * px);
    float live = 1.0 - smoothstep(len * 0.92, len + 0.0005, r);
    float ray = (1.0 - smoothstep(0.0, wide, off)) * live;
    float glow = exp(-off * off / (0.00012 + 0.0004 * (1.0 - along))) * live * 0.3 * smoothstep(0.02, 0.12, r);
    float q = r * 6.0;
    float has = step(0.6, h1(floor(q) * 2.9 + id * 11.7 + salt));
    float across = abs(fract(q) - 0.5) / 6.0;
    // (Only near the blow: further out an arc reads as a ring drawn round it, not as glass.)
    float web = has * (1.0 - smoothstep(0.0, max(0.0028, 1.25 * px), across)) * (1.0 - smoothstep(len * 0.22, len * 0.3 + 0.0005, r));
    return max(ray, web * 0.5) + glow;
  }

  // Speed lines: thin wedges of light pointing at o, from a way out to the frame's edge.
  float streaks(vec2 p, vec2 o) {
    vec2 d = p - o;
    float r = length(d);
    float a = r > 0.00001 ? atan(d.y, d.x) / 6.2831853 + 0.5 : 0.0;
    float sector = a * 110.0;
    float id = mod(floor(sector), 110.0);
    float on = step(0.55, h1(id * 1.93 + uSeed));
    float from = 0.2 + 0.3 * h1(id * 4.1 + uSeed + 2.0);
    float x = abs(fract(sector) - 0.5) * 2.0;
    return on * (1.0 - smoothstep(0.15, 0.9, x)) * smoothstep(from, from + 0.35, r);
  }

  // A line through chance heights, one to each whole k, straight between them.
  float runs(float k, float salt) {
    float k0 = floor(k);
    return mix(h1(k0 + salt), h1(k0 + 1.0 + salt), k - k0) - 0.5;
  }
  float fissureRaw(float y) {
    return ${f(SHATTER.zig)} * runs(y * ${f(SHATTER.zigRuns)} + uSeed * 1.37, 3.1) + ${f(SHATTER.zag)} * runs(y * ${f(SHATTER.zagRuns)} + uSeed * 2.11, 11.7) + ${f(SHATTER.lean)} * (h1(uSeed * 0.71 + 5.0) - 0.5) * y;
  }
  // The crack the world splits along: how far to the side it is at height y over the fists.
  float fissure(float y) { return fissureRaw(y) - fissureRaw(0.0); }
  // How far each half is moved off the crack at height y over where the split starts.
  float splitGap(float y, float open) {
    if (open <= 0.0 || y <= -0.05) return 0.0;
    return open * (${f(SHATTER.splitHair)} * smoothstep(-0.05, 0.0, y) + ${f(SHATTER.splitWide)} * pow(max(y, 0.0), 1.15));
  }

  void main() {
    float asp = uRes.x / max(uRes.y, 1.0);
    float px = 1.0 / max(uRes.y, 1.0);
    vec2 p = toP(vUv, asp);
    vec2 a = toP(uA, asp);
    vec2 b = toP(uB, asp);
    vec2 o = (a + b) * 0.5;
    vec3 scene = texture2D(tDiffuse, vUv).rgb;
    vec3 col = scene;
    // How much of a line of the picture's own this pixel is on (the impact frame draws them); a shard's edge is one too.
    float lines = 0.0;
    // The split: the world in two halves moved apart along one crack. ps: the point of the unbroken picture this
    // pixel's half shows; inGap: how much of the gap between them this pixel is; gHere: half the gap at this height.
    vec2 ps = p;
    float inGap = 0.0;
    float gHere = 0.0;
    float eSplit = 0.0;
    float lift = ${f(SHATTER.splitLift)} * distance(a, b);
    float crackX = o.x + fissure(p.y - o.y);
    if (uWedge > 0.001) {
      gHere = splitGap(p.y - o.y - lift, uWedge);
      // (Eased out towards the frame's top and foot: stepped there, a half would show the night past the frame's edge.)
      float v = min(${f(SHATTER.splitStepMax)} * uWedge, ${f(SHATTER.splitStep)} * gHere) * (1.0 - smoothstep(${f(0.5 - SHATTER.splitStepEase)}, 0.5, abs(p.y)));
      vec2 ql = vec2(p.x + gHere, p.y - v);
      vec2 qr = vec2(p.x - gHere, p.y + v);
      float dl = o.x + fissure(ql.y - o.y) - ql.x;
      float dr = qr.x - (o.x + fissure(qr.y - o.y));
      float open = smoothstep(0.0005, 0.004, gHere);
      float e;
      if (dl > 0.0) { ps = ql; e = dl; }
      else if (dr >= 0.0) { ps = qr; e = dr; }
      else { e = min(-dl, -dr); inGap = smoothstep(0.0, 1.5 * px, e); }
      eSplit = e;
      // The lit lip of each half beside the gap, its colours split (the reel's rainbow edges).
      float lipS = (1.0 - smoothstep(0.0, 0.0055, e)) * open;
      float rimS = (1.0 - smoothstep(0.0, 0.05, e)) * open * (1.0 - inGap);
      col = frameAt(ps, vec2(${f(SHATTER.fringe)} * uWedge * (0.4 + 2.0 * rimS), 0.0), asp);
      lines = max(lines, lipS);
      // Where it has not opened (at his fists and under them): the crack itself, a hair of light down the frame.
      float hair = (1.0 - smoothstep(0.0, max(0.0022, 1.25 * px), abs(p.x - crackX))) * (1.0 - open) * (1.0 - smoothstep(uWedge * 1.4, uWedge * 1.7 + 0.001, abs(p.y - o.y)));
      lines = max(lines, hair);
    }
    if (uShard > 0.001) {
      // The frame in shards: each shows the scene as it lay before the shard slid, turned and swelled (and before its
      // half of the world was moved off: the shards are cut from the halves, and go with them).
      vec2 cell;
      vec2 site;
      // (shardCells: finer in a frame taller than it is wide, as many across its width as a wide frame has up it.)
      float cells = (uCheap > 0.5 ? ${f(SHATTER.cheapCells)} : ${f(SHATTER.cells)}) * max(1.0, 1.0 / asp);
      float edge = shardOf(ps, cells, cell, site);
      // (Its own share of the break: a shard far from the blow lies still, whole, its edges unlit.)
      float am = uShard * nearBlow(site, o);
      vec4 t = thrownBy(cell, site, o, am);
      vec2 rel = (ps - site) / t.w;
      float cs = cos(t.z);
      float sn = sin(t.z);
      vec2 q = site + vec2(rel.x * cs + rel.y * sn, rel.y * cs - rel.x * sn) - t.xy;
      // Between two shards: the night that opens as they part, and the lit lip of the glass beside it, its light split
      // into its colours (the reel's rainbow edges).
      float live = smoothstep(0.0, 0.08, am);
      // (Never nothing: a shard past the reach has no gap, and GLSL does not say what a smoothstep between two edges
      // alike gives.)
      float gap = max(${f(SHATTER.gap)} * am, 0.00001);
      float dark = (1.0 - smoothstep(gap * 0.5, gap, edge)) * live;
      float lip = (1.0 - smoothstep(gap, gap + ${f(SHATTER.lip)}, edge)) * (1.0 - dark) * live;
      float rim = (1.0 - smoothstep(gap, gap + 0.035, edge)) * live;
      vec2 fr = normalize(t.xy + vec2(0.00001, 0.0)) * ${f(SHATTER.fringe)} * am * (1.0 + 2.5 * rim);
      vec3 shard = frameAt(q, fr, asp);
      if (uCheap < 0.5) {
        vec3 hue = 0.5 + 0.5 * cos(6.2831853 * (edge * 55.0 + h2(cell + 3.0).x + vec3(0.0, 0.33, 0.67)));
        shard += hue * rim * rim * 0.28 * min(1.0, am * 2.5);
      }
      shard = mix(shard, night(p), dark);
      shard += vec3(1.0, 0.97, 0.9) * lip * 0.55 * min(1.0, am * 3.0);
      lines = max(lines, max(lip, dark * 0.6));
      // Falling away: each shard in its own time wears down from its edges to nothing, the scene as it now is behind it.
      float keep = 1.0;
      if (uFall > 0.001) {
        float mine = clamp(uFall * ${f(SHATTER.fallRate)} - h2(cell + 29.0).x * ${f(SHATTER.fallLag)}, 0.0, 1.0);
        float worn = mine * 0.8 / cells;
        // (shardFall: one that never broke, live 0, has no edges to wear from. It gives way whole with the frame,
        // untinted and unlit, as the halves do with no shards: or the whole screen is a mosaic again as they fall.)
        float fell = smoothstep(worn, worn + 0.006, edge) * (1.0 - smoothstep(${f(SHATTER.fallOut)}, 1.0, mine));
        keep = mix(1.0 - smoothstep(0.1, 0.7, uFall), fell, live);
        shard = mix(shard, shard * vec3(0.55, 0.7, 1.0) + vec3(0.02, 0.04, 0.12), mine * 0.6 * live);
        shard += vec3(0.8, 0.9, 1.0) * (1.0 - smoothstep(worn, worn + 0.012, edge)) * 0.35 * keep * live;
      }
      col = mix(scene, shard, keep);
    } else if (uWedge > 0.001 && uFall > 0.001) {
      // (No shards to fall: the halves themselves give way to the scene as it now is.)
      col = mix(col, scene, smoothstep(0.1, 0.7, uFall));
    }
    if (uWedge > 0.001) {
      // The sky between the halves, and the light along the tear. It does not close again: after the blast it goes
      // as the shards do, the scene as it now is behind it.
      float gapKeep = 1.0 - smoothstep(0.1, 0.7, uFall);
      // (Lit from within: on a daylit reel a deep-blue sky reads as a hole; in this game's night it was one more
      // dark-blue shape among the shards. Light pours through the tear, brightest along its torn edges.)
      float torn = exp(-eSplit * 46.0);
      vec3 rift = night(p) + vec3(0.16, 0.5, 0.78) * (0.34 + 0.5 * torn) + vec3(0.7, 0.92, 1.0) * torn * torn * 0.55;
      col = mix(col, mix(scene, rift, gapKeep), inGap);
      float lipG = (1.0 - smoothstep(0.0, 0.0055, eSplit)) * smoothstep(0.0005, 0.004, gHere);
      float hairG = (1.0 - smoothstep(0.0, max(0.0022, 1.25 * px), abs(p.x - crackX))) * (1.0 - smoothstep(0.0005, 0.004, gHere)) * (1.0 - smoothstep(uWedge * 1.4, uWedge * 1.7 + 0.001, abs(p.y - o.y)));
      // (Under his fists the crack runs on down the frame, the same light in it: a hair of white in a glow.)
      // (Squared by multiplying: its base is negative left of the crack, and GLSL gives pow no meaning there.)
      float hairX = (p.x - crackX) / 0.012;
      float hairGlow = exp(-hairX * hairX) * (1.0 - smoothstep(0.0005, 0.004, gHere)) * (1.0 - smoothstep(uWedge * 1.4, uWedge * 1.7 + 0.001, abs(p.y - o.y)));
      col += (vec3(0.85, 0.93, 1.0) * max(lipG, hairG) * 0.9 + vec3(0.16, 0.5, 0.78) * hairGlow * 0.8) * gapKeep;
    }
    if (uCrack > 0.001) {
      float k = cracks(p, a, 7.0, uCrack, uSeed, px) + 0.6 * cracks(p, a, 11.0, uCrack * 0.5, uSeed + 7.0, px)
        + cracks(p, b, 7.0, uCrack, uSeed + 13.0, px) + 0.6 * cracks(p, b, 11.0, uCrack * 0.5, uSeed + 23.0, px);
      // The knot of light at each fist the cracks are struck from.
      vec2 da = p - a;
      vec2 db = p - b;
      float knot = (exp(-dot(da, da) * 2600.0) + exp(-dot(db, db) * 2600.0)) * 1.1 + (exp(-dot(da, da) * 320.0) + exp(-dot(db, db) * 320.0)) * 0.16;
      col += vec3(1.0, 0.98, 0.92) * (min(k, 1.2) * 0.95 + knot * min(1.0, uCrack * 4.0));
      lines = max(lines, min(k, 1.0));
    }
    if (uInk > 0.001) {
      // The impact frame: the picture as white line art on the dark, lines pulling in to the blow.
      float art = max(lineArt(clamp(toUv(ps, asp), 0.0, 1.0), px, asp) * (1.0 - inGap), lines);
      vec3 ink = vec3(0.012, 0.02, 0.06) + vec3(0.86, 0.93, 1.0) * art;
      // (The reel at 8.3 s: one bolt of pale blue light down the whole frame, narrow, where the world has split.)
      float bw = ${f(SHATTER.bolt)} + ${f(SHATTER.boltOf)} * gHere;
      float off = abs(p.x - crackX);
      float bolt = min(1.0, uWedge * 3.0) * ((1.0 - smoothstep(bw - 1.5 * px, bw, off)) + 0.4 * exp(-off * off / (bw * bw * 6.0)));
      ink = mix(ink, vec3(0.55, 0.88, 1.0), min(bolt, 1.0));
      ink += vec3(0.75, 0.88, 1.0) * streaks(p, o) * 0.22;
      col = mix(col, ink, uInk);
    }
    if (uLines > 0.001) {
      col += vec3(1.0, 0.97, 0.9) * streaks(p, o) * uLines * 0.5;
    }
    if (uFlash > 0.001) {
      vec2 d = p - o;
      col = mix(col, uFlashColor, clamp(uFlash * (0.55 + 0.45 * exp(-dot(d, d) * 4.0)), 0.0, 1.0));
    }
    if (uBlack > 0.001) {
      // The picture gone: one bright point where the core is, a thin streak through it.
      vec2 d = p - a;
      float pt = exp(-dot(d, d) * 12000.0) + 0.25 * exp(-dot(d, d) * 700.0);
      float streak = exp(-d.y * d.y * 90000.0) * exp(-d.x * d.x * 5.0);
      col = mix(col, mix(vec3(1.0), uFlashColor, 0.35) * min(1.0, pt + 0.8 * streak), uBlack);
    }
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }`;

const SHADER = {
  uniforms: {
    tDiffuse: { value: null as Texture | null },
    uRes: { value: new Vector2(1, 1) },
    uA: { value: new Vector2(0.5, 0.5) },
    uB: { value: new Vector2(0.5, 0.5) },
    uCrack: { value: 0 },
    uShard: { value: 0 },
    uWedge: { value: 0 },
    uLines: { value: 0 },
    uFlash: { value: 0 },
    uFlashColor: { value: new Color(0xffffff) },
    uBlack: { value: 0 },
    uInk: { value: 0 },
    uFall: { value: 0 },
    uSeed: { value: 0 },
    uCheap: { value: 0 },
    uReach: { value: SHATTER.reachMax as number },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: SHATTER_FRAGMENT,
};

export class ShatterPass extends ShaderPass {
  constructor() {
    super(SHADER);
    this.enabled = false;
  }

  /**
   * This frame's break: its levels, the two points it breaks from on the screen (0..1 from the lower left), the
   * flash's colour, the seed, whether it is drawn the cheap way (Low: one tap, no fringe, no stars, bigger shards), and
   * how far round the points the frame breaks (breakReach; the most it may be when not told).
   */
  set(l: ShatterLevels, a: readonly [number, number], b: readonly [number, number], tint: number, seed: number, cheap: boolean, reach: number = SHATTER.reachMax): void {
    const u = this.uniforms;
    u.uCrack.value = l.crack; u.uShard.value = l.shard; u.uWedge.value = l.wedge;
    u.uLines.value = l.lines; u.uFlash.value = l.flash; u.uBlack.value = l.black;
    u.uInk.value = l.ink; u.uFall.value = l.fall;
    (u.uA.value as Vector2).set(a[0], a[1]);
    (u.uB.value as Vector2).set(b[0], b[1]);
    // (The pass is drawn on the finished frame, in the screen's own colour space: the colour goes in as written.)
    (u.uFlashColor.value as Color).setHex(tint, NoColorSpace);
    u.uSeed.value = seed;
    u.uCheap.value = cheap ? 1 : 0;
    u.uReach.value = reach;
    this.enabled = shatterOn(l);
  }

  setSize(width: number, height: number): void {
    (this.uniforms.uRes.value as Vector2).set(width, height);
  }
}
