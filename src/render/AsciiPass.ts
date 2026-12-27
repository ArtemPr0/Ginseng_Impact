/**
 * The ASCII look (round 9 reels: ansenjeo's dream ASCII MMORPG Df-HyTeOhox, ztryfu's dokkaebi DgDis3ozpku /
 * Df_JH2FhK_G): the finished frame is redrawn as a grid of text glyphs, each cell one glyph picked by how bright the
 * scene is there and drawn in the scene's own colour (moss green rock, grey-blue stone, white falls), on a dark cell.
 * Two of ztryfu's effects ride on it: Matrix vision (every glyph green phosphor on black) and the glitch tear that
 * brings it in and out (rows of the frame thrown sideways, the colour channels split). Runs last, after FXAA, so the
 * glyphs stay crisp; off (no cost) while nothing asks for it. Bodies registered with PlainMask (Dg-6zsGzvl-'s people,
 * in full colour until a typo bites them) keep their cells as the scene drew them: setMask.
 */
import { CanvasTexture, LinearFilter, Vector2, type Texture } from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/** Glyphs from empty to dense (the reel's lowercase letters and signs). */
export const ASCII_RAMP = ' .,:-~=+*oeswqpdbm#%$@';

/** The ramp position for a luminance (0..1): lifted, so a night scene's dim surfaces are still letters. Mirrors the shader. */
export function rampIndex(l: number): number {
  const n = ASCII_RAMP.length;
  return Math.floor(Math.pow(Math.min(1, Math.max(0, l * GAIN)), 0.5) * (n - 1) + 0.5);
}

/** How much a cell's light is raised before it picks its glyph (a night frame is mostly under 0.2). Mirrors the shader. */
export const GAIN = 2.4;

const hash = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };

/** How far (of the screen's width) the row at height `v` (0..1) is thrown sideways at time `t` by a tear of `strength`. Mirrors the shader. */
export function tearOffset(v: number, t: number, strength: number): number {
  if (strength <= 0) return 0;
  const band = Math.floor(v * 18) + Math.floor(t * 12) * 7;
  return hash(band) > 0.6 ? (hash(band + 3.1) - 0.5) * 0.08 * strength : 0;
}

/**
 * The threshold of the glyph cell in column `cx`, row `cy` (0..0.99, the same every frame): a plain body's cells turn
 * to glyphs one at a time, each when the mask there falls under its own. Mirrors the shader.
 */
export function cellNoise(cx: number, cy: number): number {
  return hash(cx + cy * 6.0231) * 0.99;
}

/**
 * Whether a cell is drawn as the scene drew it (1) or as its glyph (0): `a` is the plain mask at the cell's middle
 * (PlainMask: 1 plain, 0 glyphs), `n` the cell's threshold (cellNoise). An empty mask is never plain. Mirrors the shader.
 */
export function cellPlain(a: number, n: number): number {
  return a < n + 0.004 ? 0 : 1;
}

/**
 * The outline option (setOutline): the mask a pixel goes by when only the body's own pixels may stay plain. `cell` is
 * the mask at its cell's middle, `own` the mask at the pixel itself: off the body it is never plain; on it, it goes by
 * its cell (the cell still turns as one), or by itself where the cell's middle is off the body (the rim). Mirrors the shader.
 */
export function outlineMask(cell: number, own: number): number {
  return own > 0.004 ? (cell > 0.004 ? cell : own) : 0;
}

/** How much a plain body's own pixels are lifted (a night frame is dim beside the brightened glyphs). Mirrors the shader. */
export const PLAIN_LIFT = 2.2;
/** A plain pixel's channel as shown. Mirrors the shader. */
export function plainLift(v: number): number { return Math.min(1, v * PLAIN_LIFT); }

/**
 * A cell of spilled letters (the mask's blood mark; Dg-6zsGzvl-'s red letter-blocks): a block of this red with its
 * letter this dark in it, a dark gap (`gap`, of the cell) round each so they read as tiles. Not text like the rest:
 * through the ramp they came out as orange glyphs among the grass's green ones.
 */
export const BLOOD_TILE = { block: [0.93, 0.05, 0.05], letter: [0.3, 0.0, 0.01], gap: 0.09 } as const;

/**
 * A typo's cell (the mask's typo mark): its glyph in the infected's green, `lo`..`hi` of it by the light on the
 * body, on a dark green cell (`cell`), so the body is a filled figure; the glyph one of the ramp's dense letters,
 * from `least` up by the light (a dim body was a scatter of dots, and read as the night). Nothing else in the Gorge
 * is this green.
 */
export const TYPO_INK = { green: [0.5, 1.0, 0.42], cell: [0.02, 0.17, 0.045], lo: 0.82, hi: 1.2, gain: 3.2, least: 12 } as const;

/**
 * The drain (while the typos are about): a glyph's colour pulled to a cold grey and dimmed, by `drain`, unless it is
 * bright and vivid (the infected's green, fire): kept whole over `bright` (its strongest channel) and `vivid` (its
 * saturation) both. The night's grass and sky are vivid but dim; stone and the moon bright but grey. Mirrors the shader.
 */
export const DRAIN = { bright: [0.5, 0.7] as const, vivid: [0.2, 0.45] as const, dim: 0.72, cold: [0.82, 0.88, 1.0] as const } as const;
const sstep = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function drained(c: readonly number[], drain: number): number[] {
  if (drain <= 0) return [c[0], c[1], c[2]];
  const m = Math.max(c[0], c[1], c[2]), n = Math.min(c[0], c[1], c[2]);
  const keep = sstep(DRAIN.bright[0], DRAIN.bright[1], m) * sstep(DRAIN.vivid[0], DRAIN.vivid[1], m > 0 ? (m - n) / m : 0);
  const k = drain * (1 - keep);
  const l = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  return [0, 1, 2].map((i) => c[i] + (l * DRAIN.cold[i] * DRAIN.dim - c[i]) * k);
}

/** The drain one step on: toward all of it while the typos are about (`on`), back to none after. */
export function drainStep(drain: number, on: boolean, dt: number): number {
  const to = on ? 1 : 0;
  return Math.max(0, Math.min(1, drain + (to - drain) * (1 - Math.exp(-dt * 1.4))));
}

const SHADER = {
  uniforms: {
    tDiffuse: { value: null as Texture | null },
    tGlyphs: { value: null as Texture | null },
    tMask: { value: null as Texture | null },
    uMaskOn: { value: 0 },
    uMaskEdge: { value: 0 },
    uPlainLift: { value: PLAIN_LIFT },
    uRes: { value: new Vector2(1, 1) },
    uCell: { value: 8 },
    uCount: { value: ASCII_RAMP.length },
    uMix: { value: 0 },
    uGreen: { value: 0 },
    uDrain: { value: 0 },
    uTear: { value: 0 },
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tGlyphs;
    uniform sampler2D tMask;
    uniform vec2 uRes;
    uniform float uCell, uCount, uMix, uGreen, uDrain, uTear, uTime, uMaskOn, uMaskEdge, uPlainLift;
    varying vec2 vUv;
    float h(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
    float tear(float v) {
      if (uTear <= 0.0) return 0.0;
      float band = floor(v * 18.0) + floor(uTime * 12.0) * 7.0;
      return h(band) > 0.6 ? (h(band + 3.1) - 0.5) * 0.08 * uTear : 0.0;
    }
    vec3 scene(vec2 uv) {
      // (The tear splits the colour channels too.)
      float s = 0.006 * uTear;
      return vec3(texture2D(tDiffuse, uv + vec2(s, 0.0)).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - vec2(s, 0.0)).b);
    }
    void main() {
      vec2 uv = vUv;
      uv.x += tear(uv.y);
      vec3 orig = scene(uv);
      vec2 cellPx = vec2(uCell, uCell * 1.6);
      vec2 px = uv * uRes;
      vec2 cell = floor(px / cellPx);
      vec2 c = (cell + 0.5) * cellPx / uRes;
      // The cell's colour: its middle and four points round it.
      vec2 q = cellPx / uRes * 0.25;
      vec3 col = (scene(c) * 2.0 + scene(c + q) + scene(c - q) + scene(c + vec2(q.x, -q.y)) + scene(c + vec2(-q.x, q.y))) / 6.0;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      float idx = floor(pow(clamp(l * ${GAIN.toFixed(2)}, 0.0, 1.0), 0.5) * (uCount - 1.0) + 0.5);
      vec2 inCell = fract(px / cellPx);
      float mask = texture2D(tGlyphs, vec2((idx + inCell.x) / uCount, inCell.y)).r;
      // The glyph in the surface's own hue, brightened so it reads; the cell behind it nearly black.
      float m = max(max(col.r, col.g), col.b);
      vec3 hue = col / max(m, 0.04);
      vec3 ink = hue * mix(0.5, 1.15, clamp(m * 1.6, 0.0, 1.0));
      // (The drain, DRAIN: the world's own hue goes to a cold grey while the typos are about; what is bright and vivid
      // stays, the infected's green and fire.)
      if (uDrain > 0.001) {
        float mn = min(min(col.r, col.g), col.b);
        float keep = smoothstep(${DRAIN.bright[0].toFixed(2)}, ${DRAIN.bright[1].toFixed(2)}, m) * smoothstep(${DRAIN.vivid[0].toFixed(2)}, ${DRAIN.vivid[1].toFixed(2)}, (m - mn) / max(m, 0.02));
        float dk = uDrain * (1.0 - keep);
        ink = mix(ink, vec3(dot(ink, vec3(0.299, 0.587, 0.114))) * vec3(${DRAIN.cold.map((v) => v.toFixed(2)).join(', ')}) * ${DRAIN.dim.toFixed(2)}, dk);
        col = mix(col, vec3(l) * vec3(${DRAIN.cold.map((v) => v.toFixed(2)).join(', ')}) * ${DRAIN.dim.toFixed(2)}, dk);
      }
      vec3 ascii = mix(col * 0.12, ink, mask);
      // Matrix vision: green phosphor on black.
      vec3 green = mix(vec3(0.0, 0.025, 0.01), vec3(0.25, 1.0, 0.4) * (0.35 + l * 1.3), mask);
      ascii = mix(ascii, green, uGreen);
      // A plain body (PlainMask, Dg-6zsGzvl-): its cells stay as the scene drew them, each turning to its glyph at its
      // own moment. The mask is read once per cell, at its middle; no mask is all glyphs.
      float a = 0.0;
      if (uMaskOn > 0.5) {
        // Spilled letters (the mask's blood mark, BLOOD_TILE): a red block, one of the densest letters dark in it.
        float blood = texture2D(tMask, c).g;
        if (blood > 0.3) {
          float li = uCount - 1.0 - floor(h(cell.x * 1.37 + cell.y * 7.13) * 4.0);
          float letter = texture2D(tGlyphs, vec2((li + inCell.x) / uCount, inCell.y)).r;
          vec2 in2 = step(vec2(${BLOOD_TILE.gap.toFixed(2)}), inCell) * step(inCell, vec2(${(1 - BLOOD_TILE.gap).toFixed(2)}));
          vec3 block = mix(vec3(${BLOOD_TILE.block.map((v) => v.toFixed(2)).join(', ')}), vec3(${BLOOD_TILE.letter.map((v) => v.toFixed(2)).join(', ')}), letter);
          ascii = mix(vec3(0.05, 0.0, 0.0), block, in2.x * in2.y);
        }
        // A typo (the mask's typo mark, TYPO_INK): the infected's green, bright, a filled figure.
        if (texture2D(tMask, c).b > 0.3) {
          float ti = floor(mix(${TYPO_INK.least.toFixed(1)}, uCount - 1.0, pow(clamp(l * ${(GAIN * TYPO_INK.gain).toFixed(2)}, 0.0, 1.0), 0.5)) + 0.5);
          float tg = texture2D(tGlyphs, vec2((ti + inCell.x) / uCount, inCell.y)).r;
          ascii = mix(vec3(${TYPO_INK.cell.map((v) => v.toFixed(3)).join(', ')}), vec3(${TYPO_INK.green.map((v) => v.toFixed(2)).join(', ')}) * mix(${TYPO_INK.lo.toFixed(2)}, ${TYPO_INK.hi.toFixed(2)}, clamp(m * 2.4, 0.0, 1.0)), tg);
        }
        a = texture2D(tMask, c).r;
        // (The outline option: only the body's own pixels, so its edge is its own and not its cells'.)
        if (uMaskEdge > 0.5) {
          float own = texture2D(tMask, uv).r;
          a = own > 0.004 ? (a > 0.004 ? a : own) : 0.0;
        }
      }
      float n = h(cell.x + cell.y * 6.0231) * 0.99;
      float plain = step(n + 0.004, a);
      // (A plain body is lifted, PLAIN_LIFT: at night the scene's own pixels are dim beside the glyphs, which the
      // shader brightens; the reel's people stand out bright and in full colour.)
      vec3 lit = min(orig * uPlainLift, vec3(1.0));
      gl_FragColor = vec4(mix(orig, mix(ascii, lit, plain), uMix), 1.0);
    }`,
};

let atlas: Texture | null | undefined;

/**
 * The glyph strip: every ramp glyph white on black, side by side (glyph `i` of ASCII_RAMP spans u i/n..(i+1)/n). One
 * texture, shared by all that draw glyphs (this pass, LetterTiles): never disposed with one of them.
 */
export function glyphAtlas(): Texture | null {
  if (atlas !== undefined) return atlas;
  atlas = null;
  if (typeof document === 'undefined') return null;
  const w = 32, h = 52, n = ASCII_RAMP.length;
  const c = document.createElement('canvas');
  c.width = w * n; c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff'; g.font = `bold ${Math.round(h * 0.78)}px "Courier New", ui-monospace, monospace`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < n; i++) g.fillText(ASCII_RAMP[i], w * (i + 0.5), h * 0.54);
  const t = new CanvasTexture(c);
  t.minFilter = LinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = false;
  t.flipY = true;
  atlas = t;
  return t;
}

export class AsciiPass extends ShaderPass {
  constructor() {
    super(SHADER);
    this.uniforms.tGlyphs.value = glyphAtlas();
    this.enabled = false;
  }

  /** `mix`: how much of the frame is glyphs (0..1); `green`: Matrix vision; `tear`: the glitch; `cell`: glyph width (device px). */
  set(mix: number, green: number, tear: number, time: number, cell: number): void {
    const u = this.uniforms;
    u.uMix.value = mix; u.uGreen.value = green; u.uTear.value = tear; u.uTime.value = time; u.uCell.value = cell;
    this.enabled = mix > 0.002 || tear > 0.002;
  }

  /** How far the text world's own colours are drained (0..1, DRAIN): the typos are about. */
  setDrain(drain: number): void {
    this.uniforms.uDrain.value = drain;
  }

  /** The plain mask for this frame (PlainMaskPass's target: 1 where a body stays as drawn), or null: all glyphs. */
  setMask(mask: Texture | null): void {
    this.uniforms.tMask.value = mask;
    this.uniforms.uMaskOn.value = mask ? 1 : 0;
  }

  /**
   * How a plain body is cut out of the text. Off (the default): whole glyph cells, so its edge is a staircase of
   * cells with a little plain background in them. On: only the body's own pixels (one more read of the mask per
   * pixel while a mask is on); cells still turn to glyphs one whole cell at a time.
   */
  setOutline(on: boolean): void {
    this.uniforms.uMaskEdge.value = on ? 1 : 0;
  }

  setSize(width: number, height: number): void {
    (this.uniforms.uRes.value as Vector2).set(width, height);
  }
}

/** How long Matrix vision tears in and out (s). */
const TEAR_S = 0.35;

/**
 * Matrix vision from `start` to `until` (DgDis3ozpku): it tears in (the rows thrown sideways, the world turning to
 * text and green), holds all green text, and tears back out. `ascii` is how much of the frame it turns to text.
 */
export function matrixState(now: number, start: number, until: number): { green: number; tear: number; ascii: number } {
  if (now < start || now >= until + TEAR_S * 0.5) return { green: 0, tear: 0, ascii: 0 };
  const into = now - start, left = until - now;
  if (into < TEAR_S) { const k = into / TEAR_S; return { green: k, tear: 1 - k * 0.4, ascii: Math.min(1, k * 2) }; }
  if (left < TEAR_S) { const k = Math.max(0, left) / TEAR_S; return { green: k, tear: 1 - k * 0.4, ascii: k }; }
  return { green: 1, tear: 0, ascii: 1 };
}
