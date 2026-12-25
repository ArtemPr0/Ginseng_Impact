/**
 * The screen itself breaking (round 11, the quake reels DhEHHzEOGeE / DhGN75ANhdA / DhI91CLu9oh): cracks struck out of
 * Sir Aldric's two fists across the picture, the frame broken into shards that slide apart and turn (each still showing
 * its piece of the scene, its colours split at the edges), a jagged saw-toothed wedge of deep-blue starry sky rising
 * from between the fists, speed lines, a white-gold flash. And the beat of black before Orlan's Convergence is let go
 * (the twin-orb reels DhDfL5aPBKW / DhGU7qWOhUU): the picture gone but for one bright point and a thin streak.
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
  /** The wedge of night sky between the points: how far it has risen and opened. */
  wedge: number;
  /** Speed lines toward the points. */
  lines: number;
  /** The flash (in the cue's `tint`). */
  flash: number;
  /** The picture gone to black, but for a bright point and a streak at `a`. */
  black: number;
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
 * `jitter`, `turn`: how far a shard is thrown from the blow, how far astray, and its turn end to end (radians);
 * `fringe`: how far its colours split; `gap`, `lip`: the dark between two shards and the lit edge beside it; the wedge
 * rises `wedgeRise` over the fists and hangs `wedgeDrop` under them, `wedgeWide` to a side at its widest, with `teeth`
 * saw teeth to a frame height; `stars` to a frame height in its sky.
 */
export const SHATTER = {
  cells: 6, cheapCells: 3.5, slide: 0.05, jitter: 0.016, turn: 0.35, fringe: 0.008, gap: 0.01, lip: 0.004,
  wedgeRise: 0.95, wedgeDrop: 0.14, wedgeWide: 0.16, teeth: 7, stars: 55,
} as const;

/** A level under this is nothing (a fade's last hair does not keep a whole pass running). */
const ON = 0.002;
const LEVELS = ['crack', 'shard', 'wedge', 'lines', 'flash', 'black'] as const;

/** Whether there is anything to draw. */
export function shatterOn(c: ShatterLevels): boolean {
  return c.crack > ON || c.shard > ON || c.wedge > ON || c.lines > ON || c.flash > ON || c.black > ON;
}

/** A cue at rest. */
export function shatterCue(): ShatterCue {
  return { a: new Vector3(), b: new Vector3(), crack: 0, shard: 0, wedge: 0, lines: 0, flash: 0, black: 0, tint: 0xffffff, seed: Math.random() * 64, done: false };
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
 * How the shard of cell (cx, cy), its own point at (sx, sy), is thrown by a blow at (ox, oy) when the frame is `amount`
 * (0..1) broken: its slide (dx, dy), out from the blow, further for some, a little astray; and its turn (radians).
 * Mirrors the shader.
 */
export function shardShift(cx: number, cy: number, sx: number, sy: number, ox: number, oy: number, seed: number, amount: number): { dx: number; dy: number; turn: number } {
  if (amount === 0) return { dx: 0, dy: 0, turn: 0 };
  const r = h2(cx + 17, cy + 17, seed);
  const ax = sx - ox, ay = sy - oy, l = Math.max(Math.hypot(ax, ay), 0.0001);
  const k = (0.4 + r[0]) * SHATTER.slide;
  return {
    dx: ((ax / l) * k + (r[0] - 0.5) * SHATTER.jitter) * amount,
    dy: ((ay / l) * k + (r[1] - 0.5) * SHATTER.jitter) * amount,
    turn: (r[1] - 0.5) * SHATTER.turn * amount,
  };
}

/**
 * Half the wedge's width at height `y` over the fists (frame heights; negative under them) when it is `open` (0..1):
 * a spike whose tip climbs as it opens, tapering to a point above and below, its edge saw-toothed (each tooth a barb
 * pointing up: widest at its foot, narrowing, then out again at the next; big teeth with smaller ones across them, so
 * no two are alike), the left edge (`side` -1) and the right (+1) with teeth of their own. Mirrors the shader.
 */
export function wedgeHalf(y: number, open: number, side: number, seed: number): number {
  const rise = open * SHATTER.wedgeRise, drop = open * SHATTER.wedgeDrop;
  if (y >= rise || y <= -drop) return 0;
  const taper = y >= 0 ? Math.pow(1 - y / rise, 0.6) : 1 + y / drop;
  const saw = 0.6 * (1 - fract(y * SHATTER.teeth + side * 0.37 + seed)) + 0.4 * (1 - fract(y * SHATTER.teeth * 2.3 + side * 0.61 + seed * 1.7));
  return SHATTER.wedgeWide * open * taper * (0.5 + 0.5 * saw);
}

// --- the cues ---------------------------------------------------------------------------------------------------------

/** The cues spells hold (Renderer.shatterHold), folded into one picture each frame. */
export class ShatterCues {
  private readonly list: ShatterCue[] = [];
  private readonly levels: ShatterLevels = { crack: 0, shard: 0, wedge: 0, lines: 0, flash: 0, black: 0 };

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
  uniform float uSeed;
  uniform float uCheap;
  varying vec2 vUv;

  float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  vec2 h2(vec2 c) { return fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3))) + uSeed) * 43758.5453); }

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

  // How a shard is thrown by a blow at o when the frame is amount broken: xy its slide, z its turn.
  vec3 thrownBy(vec2 cell, vec2 site, vec2 o, float amount) {
    vec2 r = h2(cell + 17.0);
    vec2 away = site - o;
    float l = max(length(away), 0.0001);
    vec2 slide = away / l * (0.4 + r.x) * ${f(SHATTER.slide)} + (r - 0.5) * ${f(SHATTER.jitter)};
    return vec3(slide * amount, (r.y - 0.5) * ${f(SHATTER.turn)} * amount);
  }

  // The frame at p, its red and blue pulled apart along fr (one plain tap on Low).
  vec3 frameAt(vec2 p, vec2 fr, float asp) {
    if (uCheap > 0.5) return texture2D(tDiffuse, toUv(p, asp)).rgb;
    return vec3(texture2D(tDiffuse, toUv(p + fr, asp)).r, texture2D(tDiffuse, toUv(p, asp)).g, texture2D(tDiffuse, toUv(p - fr, asp)).b);
  }

  // Cracks struck out of o: n rays at bearings of their own, each bent in straight runs, each grown to its own length
  // times grow; here and there a cross-crack joins two of them, as in struck glass. px: one pixel, in frame heights.
  float cracks(vec2 p, vec2 o, float n, float grow, float salt, float px) {
    vec2 d = p - o;
    float r = length(d);
    float a = r > 0.00001 ? atan(d.y, d.x) / 6.2831853 + 0.5 : 0.0;
    float sector = a * n;
    float id = mod(floor(sector), n);
    float k = r * 16.0;
    float k0 = floor(k);
    float bend = mix(h1(k0 + id * 7.31 + salt), h1(k0 + 1.0 + id * 7.31 + salt), k - k0) - 0.5;
    float mid = 0.5 + (h1(id * 3.17 + salt) - 0.5) * 0.5 + bend * 0.45 * smoothstep(0.0, 0.08, r);
    float off = abs(fract(sector) - mid) / n * 6.2831853 * r;
    float len = (0.2 + 0.55 * h1(id * 5.3 + salt + 1.0)) * grow;
    float wide = max(0.0032 * (1.0 - 0.6 * clamp(r / max(len, 0.001), 0.0, 1.0)), 1.25 * px);
    float ray = (1.0 - smoothstep(0.0, wide, off)) * (1.0 - smoothstep(len * 0.9, len + 0.0005, r));
    float q = r * 9.0;
    float has = step(0.62, h1(floor(q) * 2.9 + id * 11.7 + salt));
    float across = abs(fract(q) - 0.5) / 9.0;
    float web = has * (1.0 - smoothstep(0.0, max(0.002, px), across)) * (1.0 - smoothstep(len * 0.6, len * 0.75 + 0.0005, r));
    return max(ray, web * 0.7);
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

  // Half the wedge's width at height y over the fists: a spike, saw-toothed, each side with teeth of its own.
  float wedgeHalf(float y, float open, float side) {
    float rise = open * ${f(SHATTER.wedgeRise)};
    float drop = open * ${f(SHATTER.wedgeDrop)};
    if (y >= rise || y <= -drop) return 0.0;
    float taper = y >= 0.0 ? pow(1.0 - y / rise, 0.6) : 1.0 + y / drop;
    float saw = 0.6 * (1.0 - fract(y * ${f(SHATTER.teeth)} + side * 0.37 + uSeed)) + 0.4 * (1.0 - fract(y * ${f(SHATTER.teeth * 2.3)} + side * 0.61 + uSeed * 1.7));
    return ${f(SHATTER.wedgeWide)} * open * taper * (0.5 + 0.5 * saw);
  }

  // What shows through the wedge: a deep-blue night, darker overhead, with stars (none on Low).
  vec3 night(vec2 p) {
    vec3 c = mix(vec3(0.0, 0.012, 0.075), vec3(0.03, 0.07, 0.3), clamp(0.5 - p.y, 0.0, 1.0));
    if (uCheap < 0.5) {
      vec2 g = p * ${f(SHATTER.stars)};
      vec2 cell = floor(g);
      vec2 r = h2(cell + 41.0);
      vec2 at = fract(g) - 0.5 - (r - 0.5) * 0.6;
      float lit = step(0.86, h1(cell.x * 7.7 + cell.y * 131.3 + uSeed));
      c += lit * (1.0 - smoothstep(0.0, 0.16, length(at))) * vec3(0.75, 0.85, 1.0) * (0.35 + 0.65 * r.x);
    }
    return c;
  }

  void main() {
    float asp = uRes.x / max(uRes.y, 1.0);
    float px = 1.0 / max(uRes.y, 1.0);
    vec2 p = toP(vUv, asp);
    vec2 a = toP(uA, asp);
    vec2 b = toP(uB, asp);
    vec2 o = (a + b) * 0.5;
    vec3 col;
    if (uShard > 0.001) {
      // The frame in shards: each shows the scene as it lay before the shard slid and turned.
      vec2 cell;
      vec2 site;
      float edge = shardOf(p, uCheap > 0.5 ? ${f(SHATTER.cheapCells)} : ${f(SHATTER.cells)}, cell, site);
      vec3 t = thrownBy(cell, site, o, uShard);
      vec2 rel = p - site;
      float cs = cos(t.z);
      float sn = sin(t.z);
      vec2 q = site + vec2(rel.x * cs + rel.y * sn, rel.y * cs - rel.x * sn) - t.xy;
      vec2 fr = normalize(t.xy + vec2(0.00001, 0.0)) * ${f(SHATTER.fringe)} * uShard;
      col = frameAt(q, fr, asp);
      // Between two shards: the dark that opens as they part, and the lit lip of the glass beside it.
      float gap = ${f(SHATTER.gap)} * uShard;
      float dark = 1.0 - smoothstep(gap * 0.5, gap, edge);
      float lip = (1.0 - smoothstep(gap, gap + ${f(SHATTER.lip)}, edge)) * (1.0 - dark);
      col = mix(col, vec3(0.0, 0.008, 0.04), dark);
      col += vec3(1.0, 0.96, 0.85) * lip * 0.45 * min(1.0, uShard * 3.0);
    } else {
      col = texture2D(tDiffuse, vUv).rgb;
    }
    if (uWedge > 0.001) {
      float dx = p.x - o.x;
      float hw = wedgeHalf(p.y - o.y, uWedge, dx < 0.0 ? -1.0 : 1.0);
      if (hw > 0.0) {
        float within = 1.0 - smoothstep(hw - 1.5 * px, hw, abs(dx));
        col = mix(col, night(p), within);
        col += vec3(1.0, 0.95, 0.8) * (1.0 - smoothstep(0.0, 0.006, abs(abs(dx) - hw))) * 0.8;
      }
    }
    if (uCrack > 0.001) {
      float k = cracks(p, a, 9.0, uCrack, uSeed, px) + 0.7 * cracks(p, a, 17.0, uCrack * 0.55, uSeed + 7.0, px)
        + cracks(p, b, 9.0, uCrack, uSeed + 13.0, px) + 0.7 * cracks(p, b, 17.0, uCrack * 0.55, uSeed + 23.0, px);
      col += vec3(1.0, 0.98, 0.92) * min(k, 1.0) * 0.9;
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
    uSeed: { value: 0 },
    uCheap: { value: 0 },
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
   * flash's colour, the seed, and whether it is drawn the cheap way (Low: one tap, no fringe, no stars, bigger shards).
   */
  set(l: ShatterLevels, a: readonly [number, number], b: readonly [number, number], tint: number, seed: number, cheap: boolean): void {
    const u = this.uniforms;
    u.uCrack.value = l.crack; u.uShard.value = l.shard; u.uWedge.value = l.wedge;
    u.uLines.value = l.lines; u.uFlash.value = l.flash; u.uBlack.value = l.black;
    (u.uA.value as Vector2).set(a[0], a[1]);
    (u.uB.value as Vector2).set(b[0], b[1]);
    // (The pass is drawn on the finished frame, in the screen's own colour space: the colour goes in as written.)
    (u.uFlashColor.value as Color).setHex(tint, NoColorSpace);
    u.uSeed.value = seed;
    u.uCheap.value = cheap ? 1 : 0;
    this.enabled = shatterOn(l);
  }

  setSize(width: number, height: number): void {
    (this.uniforms.uRes.value as Vector2).set(width, height);
  }
}
