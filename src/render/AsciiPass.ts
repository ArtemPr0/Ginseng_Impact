/**
 * The ASCII look (round 9 reels: ansenjeo's dream ASCII MMORPG Df-HyTeOhox, ztryfu's dokkaebi DgDis3ozpku /
 * Df_JH2FhK_G): the finished frame is redrawn as a grid of text glyphs, each cell one glyph picked by how bright the
 * scene is there and drawn in the scene's own colour (moss green rock, grey-blue stone, white falls), on a dark cell.
 * Two of ztryfu's effects ride on it: Matrix vision (every glyph green phosphor on black) and the glitch tear that
 * brings it in and out (rows of the frame thrown sideways, the colour channels split). Runs last, after FXAA, so the
 * glyphs stay crisp; off (no cost) while nothing asks for it. Bodies registered with PlainMask (Dg-6zsGzvl-'s people,
 * in full colour until a typo bites them) keep their own colours, bright: setMask.
 *
 * (The playtest of 2026-12-27: "the ascii world should be made up of different text symbols and characters, not just
 * one letter and the entire world should be made of those characters just like the reel videos ... every single
 * animation and pixel is an ascii character". It had one glyph to a level of light, so an evenly lit wall was rows of
 * one letter; the typos were blocks of one glyph, spilled letters solid red tiles, a dim yard a few dashes on black,
 * and the people the typos chase the scene's own pixels. Now every cell picks its own glyph among several of like
 * weight (GLYPH_SHEET, glyphVariant), a lit surface is letters however dim, its ink carrying the light (LETTERS, INK),
 * and typos, spilled letters and the chased are characters like the rest.)
 */
import { CanvasTexture, LinearFilter, Vector2, type Texture } from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * A character's cell: `width` px across at a pixel ratio of 1 and `tall` times that down, never under `min` across.
 * The reels' own size (the fifth look, 2026-12-27: "add more ascii character there and make them smaller but more of
 * them so it doesn't look pixilated ... copy exactly how it is on the reels"): on DhGcxAGzOlX's frames, 720 x 1075,
 * a character every 4.5 px across and every 7.5 down. It was 8 by 12.8, and a body fifteen characters tall was a
 * block of them.
 */
export const TEXT_CELL = { width: 5, tall: 1.6, min: 4 } as const;
/** The cell in whole device pixels at pixel ratio `pr`. */
export function textCell(pr: number): { w: number; h: number } {
  const w = Math.max(TEXT_CELL.min, Math.round(TEXT_CELL.width * pr));
  return { w, h: Math.round(w * TEXT_CELL.tall) };
}
/**
 * The size one glyph is drawn at in the sheet for a cell: twice the cell each way, so a screen pixel is the mean of
 * four of the sheet's (the one bilinear read lands on their corner) and no stroke falls between two reads. One size
 * for every cell (32 by 52) left a 5 px character a sixth of its strokes.
 */
export function sheetGlyph(cell: { w: number; h: number }): { w: number; h: number } {
  return { w: cell.w * 2, h: cell.h * 2 };
}

/** Glyphs from empty to dense: one to a level of light. */
export const ASCII_RAMP = ' .,:-~=+*oeswqpdbm#%$@';

/**
 * The sheet the pass draws from: to every level of light (a column, ASCII_RAMP.length of them, empty to dense) this
 * many glyphs of like weight (a row to each variant), so a cell picks its own and no surface is rows of one letter
 * (the reels: "uoeqeqzqwaee", "usxqpdb%wwwceO", "nnnouunoooo"). Weighed as drawn (bold Courier New, the ink each
 * covers of its cell): dots and strokes for the dark's edge, thin letters and digits, then heavy capitals. A level's
 * glyphs are within a tenth of each other's weight from the letters up: wider apart, and the chance of which glyph a
 * cell got was louder than the picture's own light and shade (a street read as noise).
 */
export const GLYPH_VARIANTS = 8;
export const GLYPH_SHEET: readonly string[] = [
  " .,-~|?]ilvsCaxUDbAKBQ",
  " `:;\"_}[=1oJ3L4wZ$mHEW",
  " '':^!{+7cIuzY5S8dXq#N",
  " .;,!)(*1trjn@e9GFgRNE",
  " `,-_()/lr%%&0OTPGppHM",
  " ':;~^\\\\i=tzu&fyk8RgKB",
  " .':\"|/{=vjI02VhFXq#R#",
  " `;,^_*}7icoYV26hZ$mqH",
];
/** Spilled letters' own glyphs, a variant each (the sheet's last column): the reel's red "@"s, a few others among them. */
export const SPILL = '@#@&@8@%';

/** The glyph of level `level` (0..ASCII_RAMP.length - 1) in variant `variant`. */
export function glyphAt(level: number, variant: number): string {
  return GLYPH_SHEET[variant][level];
}

/**
 * A lit surface is never drawn thinner than level `least` (letters): the reels' worlds are text all over, a dim yard
 * in dim ink, not a few dashes on black. Only the dark itself thins out to nothing: under `void[0]` of light a cell
 * goes by its light alone, over `void[1]` it is letters.
 */
export const LETTERS = { least: 8, void: [0.004, 0.02] as const } as const;

/**
 * A glyph's ink: the surface's own hue, `lo` of it on the dimmest and `hi` on the brightest (by its strongest
 * channel times `gain`, bent by `curve`). With letters everywhere the ink carries the picture's light and shade, as
 * in the reels (a dim yard in dim letters, a figure in bright ones); it was half bright at the least, and with every
 * cell a chance glyph the picture was flat.
 */
export const INK = { lo: 0.18, hi: 1.25, gain: 2.6, curve: 0.8 } as const;
/** The ink's share of its hue for a surface whose strongest channel is `m`. Mirrors the shader. */
export function inkLevel(m: number): number {
  return INK.lo + (INK.hi - INK.lo) * Math.pow(Math.min(1, Math.max(0, m * INK.gain)), INK.curve);
}

/**
 * Matrix vision's phosphor: `lo` of it on the dimmest surface and `hi` on the brightest (by the cell's light times
 * `gain`, bent by `curve`). As INK: with letters everywhere the green itself carries the light and shade. It went
 * from 0.35 to 0.5 over a whole night scene, which read while dim surfaces were dots and commas, and was an even wall
 * of green text once they were letters (the second review of 2026-12-27, seen on the island).
 */
export const GREEN_INK = { lo: 0.1, hi: 1.2, gain: 3.5, curve: 0.9 } as const;
/** The phosphor's level for a cell of light `l`. Mirrors the shader. */
export function greenLevel(l: number): number {
  return GREEN_INK.lo + (GREEN_INK.hi - GREEN_INK.lo) * Math.pow(Math.min(1, Math.max(0, l * GREEN_INK.gain)), GREEN_INK.curve);
}

/** The ramp position for a luminance (0..1): lifted, so a night scene's dim surfaces are still letters. Mirrors the shader. */
export function rampIndex(l: number): number {
  const n = ASCII_RAMP.length;
  const lit = Math.pow(Math.min(1, Math.max(0, l * GAIN)), 0.5);
  const body = sstep(LETTERS.void[0], LETTERS.void[1], l);
  return Math.floor((lit + body * (LETTERS.least / (n - 1)) * (1 - lit)) * (n - 1) + 0.5);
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

/** Which of its level's glyphs the cell in column `cx`, row `cy` shows (0..GLYPH_VARIANTS - 1, the same every frame). Mirrors the shader. */
export function glyphVariant(cx: number, cy: number): number {
  return Math.min(GLYPH_VARIANTS - 1, Math.floor(hash(cx * 3.17 + cy * 17.31 + 5.7) * GLYPH_VARIANTS));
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
 * its cell (the cell still turns as one), or by itself where the cell's middle is off the body (the rim). A body drawn
 * as characters (`text`, setPlainText) has no outline to keep: it goes by its cells, whole letters at its rim (cut by
 * its outline, a rim cell was part of its bright letter and part of the world's dim one). Mirrors the shader.
 */
export function outlineMask(cell: number, own: number, text = false): number {
  if (text) return cell;
  return own > 0.004 ? (cell > 0.004 ? cell : own) : 0;
}

/** How much a plain body's own pixels are lifted (a night frame is dim beside the brightened glyphs). Mirrors the shader. */
export const PLAIN_LIFT = 2.2;
/** A plain pixel's channel as shown. Mirrors the shader. */
export function plainLift(v: number): number { return Math.min(1, v * PLAIN_LIFT); }

/**
 * A marked body as characters (setPlainText, the default): its glyph never thinner than level `least`, in its own
 * colour lifted (PLAIN_LIFT) and a little more vivid (`vivid`), on a cell `cell` of that colour: a filled, bright
 * figure of text among the world's dim one.
 */
export const PLAIN_GLYPH = { least: 14, cell: 0.26, vivid: 1.25 } as const;

/**
 * The spilled letters' own colours (LetterSpill; Dg-6zsGzvl-'s red "@"s round the bitten): a letter in this red
 * (`ink`), and in the pool a dark red cell (`cell`) behind it. Not the scene's: through the ramp they came out as
 * orange glyphs among the grass's green ones. (They were solid red tiles for a day: blocks, not text. Then every one
 * a red cell with a letter in it for three: red rectangles. SPILL_LEVEL.)
 */
export const BLOOD_INK = { ink: [1.0, 0.1, 0.08], cell: [0.2, 0.0, 0.01] } as const;

/**
 * The spill in the text (LetterSpill, the mask's green): a cell's level is how much of it the spill covers (five points
 * of the cell) times the mask's level there (PlainMask MARKS: a bead or its mark on the ground `spray`, the pool
 * `blood`). Over `letter` the cell is a red letter on the dark. The pool's dark red comes in behind the letter from
 * `pool[0]` to `pool[1]`, each cell up to `rag` / 2 early or late by its own noise: a bead's cell is never filled (a
 * red block in the air: the playtest of 2026-12-28, "red rectangles"), the pool's middle always is, and its rim is
 * ragged, loose letters round it.
 */
export const SPILL_LEVEL = { letter: 0.12, pool: [0.55, 0.88] as const, rag: 0.2 } as const;
/** A loose letter of the spill: `spill` of them are SPILL's glyphs, the rest letters of the ramp from level `least` up. */
export const SPRAY_GLYPH = { spill: 0.35, least: 10 } as const;

/** How much of the pool's dark red a cell of the spill has behind its letter: `level` as SPILL_LEVEL, `n` the cell's own noise (0..1). Mirrors the shader. */
export function spillFill(level: number, n: number): number {
  return sstep(SPILL_LEVEL.pool[0], SPILL_LEVEL.pool[1], level + (n - 0.5) * SPILL_LEVEL.rag);
}

/** The sheet column of a spill cell's letter: SPILL's (ASCII_RAMP.length) in the pool, else by the cell's own `pick` (0..1). Mirrors the shader. */
export function spillGlyph(fill: number, pick: number): number {
  const n = ASCII_RAMP.length;
  if (fill > 0.5 || pick < SPRAY_GLYPH.spill) return n;
  return Math.floor(SPRAY_GLYPH.least + ((n - 1 - SPRAY_GLYPH.least) * (pick - SPRAY_GLYPH.spill)) / (1 - SPRAY_GLYPH.spill) + 0.5);
}

/** How wide (m) a letter's cell of `cellPx` px is a metre from the eye, in a view `fovDeg` tall over `heightPx` rows. */
export function cellAtMetre(fovDeg: number, heightPx: number, cellPx: number): number {
  return heightPx > 0 ? (cellPx * 2 * Math.tan((fovDeg * Math.PI) / 360)) / heightPx : 0;
}

/**
 * A typo's cell (the mask's typo mark): its glyph in the body's own colour as the scene drew it, before the drain,
 * `lo`..`hi` of that hue by the light on the body there (its strongest channel times `gain`, bent by `curve`), and
 * the glyph itself from the ramp's level `least` up by the same light; behind it `cell` of the ink, near black. So a
 * typo is a figure of letters in its own striped shirt, each stripe to be seen, as the reel's horde is (DhGcxAGzOlX;
 * the fifth look, 2026-12-27: "very hard to tell what's going on ... copy exactly how it is on the reels"). It was one
 * flat green for a day, bright whatever the body under it: a shape with nothing in it.
 */
export const TYPO_INK = { lo: 0.28, hi: 1.18, gain: 1.45, curve: 0.8, least: 8, cell: 0.16 } as const;
/** A typo's cell for the scene's colour `raw` there: the glyph's ramp level, its ink, the cell behind it. Mirrors the shader. */
export function typoInk(raw: readonly number[]): { level: number; ink: number[]; cell: number[] } {
  const tm = Math.max(raw[0], raw[1], raw[2]);
  const tl = Math.pow(Math.min(1, Math.max(0, tm * TYPO_INK.gain)), TYPO_INK.curve);
  const k = (TYPO_INK.lo + (TYPO_INK.hi - TYPO_INK.lo) * tl) / Math.max(tm, 0.04);
  const ink = [raw[0] * k, raw[1] * k, raw[2] * k];
  return { level: Math.floor(TYPO_INK.least + (ASCII_RAMP.length - 1 - TYPO_INK.least) * tl + 0.5), ink, cell: ink.map((v) => v * TYPO_INK.cell) };
}

/**
 * The drain (while the typos are about): a glyph's colour pulled to a cold grey and dimmed (`dim`), by `drain`, unless
 * it is bright and vivid (fire): kept whole over `bright` (its strongest channel) and `vivid` (its saturation) both.
 * The night's grass and sky are vivid but dim; stone and the moon bright but grey. `dim`: the reel's ground is a
 * quarter as bright as the horde on it (it was 0.72, and a lit lawn as bright as the figures). Mirrors the shader.
 */
export const DRAIN = { bright: [0.5, 0.7] as const, vivid: [0.2, 0.45] as const, dim: 0.55, cold: [0.82, 0.88, 1.0] as const } as const;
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
    uSpill: { value: 0 },
    uMaskEdge: { value: 0 },
    uPlainLift: { value: PLAIN_LIFT },
    uRes: { value: new Vector2(1, 1) },
    uCell: { value: 5 },
    uCellH: { value: 8 },
    uCount: { value: ASCII_RAMP.length },
    uCols: { value: ASCII_RAMP.length + 1 },
    uVariants: { value: GLYPH_VARIANTS },
    uPlainText: { value: 1 },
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
    uniform float uCell, uCellH, uCount, uCols, uVariants, uMix, uGreen, uDrain, uTear, uTime, uMaskOn, uSpill, uMaskEdge, uPlainLift, uPlainText;
    varying vec2 vUv;
    float h(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
    // One glyph of the sheet: column i (a level of light, or uCount: the spilled letters' own), variant v, at inCell
    // of its cell (kept off the cell's rim, where its neighbours in the sheet would bleed in).
    float glyph(float i, float v, vec2 inCell) {
      vec2 g = clamp(inCell, 0.03, 0.97);
      return texture2D(tGlyphs, vec2((i + g.x) / uCols, (v + g.y) / uVariants)).r;
    }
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
      vec2 cellPx = vec2(uCell, uCellH);
      vec2 px = uv * uRes;
      vec2 cell = floor(px / cellPx);
      vec2 c = (cell + 0.5) * cellPx / uRes;
      // The cell's colour: its middle and four points round it.
      vec2 q = cellPx / uRes * 0.25;
      vec3 col = (scene(c) * 2.0 + scene(c + q) + scene(c - q) + scene(c + vec2(q.x, -q.y)) + scene(c + vec2(-q.x, q.y))) / 6.0;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      // (LETTERS: a lit surface is never thinner than letters; only the dark itself thins to nothing.)
      float lum = pow(clamp(l * ${GAIN.toFixed(2)}, 0.0, 1.0), 0.5);
      float body = smoothstep(${LETTERS.void[0].toFixed(3)}, ${LETTERS.void[1].toFixed(3)}, l);
      float idx = floor((lum + body * ${(LETTERS.least / (ASCII_RAMP.length - 1)).toFixed(5)} * (1.0 - lum)) * (uCount - 1.0) + 0.5);
      vec2 inCell = fract(px / cellPx);
      // The cell's own glyph among its level's (glyphVariant): no surface is rows of one letter.
      float vr = floor(h(cell.x * 3.17 + cell.y * 17.31 + 5.7) * uVariants);
      float mask = glyph(idx, vr, inCell);
      // The glyph in the surface's own hue, its ink by the light there (INK); the cell behind it nearly black.
      float m = max(max(col.r, col.g), col.b);
      vec3 hue = col / max(m, 0.04);
      vec3 ink = hue * mix(${INK.lo.toFixed(2)}, ${INK.hi.toFixed(2)}, pow(clamp(m * ${INK.gain.toFixed(2)}, 0.0, 1.0), ${INK.curve.toFixed(2)}));
      // (The cell as it is before the drain: a marked body's figure is drawn from this, in its own colours.)
      vec3 raw = col;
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
      // (Its level by the cell's light, GREEN_INK: every lit cell is a letter, so the green carries the picture.)
      vec3 green = mix(vec3(0.0, 0.025, 0.01), vec3(0.25, 1.0, 0.4) * mix(${GREEN_INK.lo.toFixed(2)}, ${GREEN_INK.hi.toFixed(2)}, pow(clamp(l * ${GREEN_INK.gain.toFixed(2)}, 0.0, 1.0), ${GREEN_INK.curve.toFixed(2)})), mask);
      ascii = mix(ascii, green, uGreen);
      // A plain body (PlainMask, Dg-6zsGzvl-): its cells stay as the scene drew them, each turning to its glyph at its
      // own moment. The mask is read once per cell, at its middle (the spill's level at five points of it, while there
      // is a spill: uSpill); no mask is all glyphs.
      float a = 0.0;
      if (uMaskOn > 0.5) {
        // Spilled letters (LetterSpill; the mask's green, SPILL_LEVEL): a red letter on the dark wherever the spill
        // covers enough of the cell, the pool's dark red behind it only well inside the pool (spillFill, spillGlyph).
        float blood = 0.0;
        if (uSpill > 0.5) blood = (texture2D(tMask, c).g * 2.0 + texture2D(tMask, c + q).g + texture2D(tMask, c - q).g + texture2D(tMask, c + vec2(q.x, -q.y)).g + texture2D(tMask, c + vec2(-q.x, q.y)).g) / 6.0;
        if (blood > ${SPILL_LEVEL.letter.toFixed(2)}) {
          float fill = smoothstep(${SPILL_LEVEL.pool[0].toFixed(2)}, ${SPILL_LEVEL.pool[1].toFixed(2)}, blood + (h(cell.x * 1.93 + cell.y * 7.77 + 2.3) - 0.5) * ${SPILL_LEVEL.rag.toFixed(2)});
          float pick = h(cell.x * 5.11 + cell.y * 9.37 + 1.1);
          float gi = (fill > 0.5 || pick < ${SPRAY_GLYPH.spill.toFixed(2)}) ? uCount : floor(${SPRAY_GLYPH.least.toFixed(1)} + (uCount - 1.0 - ${SPRAY_GLYPH.least.toFixed(1)}) * (pick - ${SPRAY_GLYPH.spill.toFixed(2)}) / ${(1 - SPRAY_GLYPH.spill).toFixed(2)} + 0.5);
          float letter = glyph(gi, vr, inCell);
          ascii = mix(mix(vec3(0.0), vec3(${BLOOD_INK.cell.map((v) => v.toFixed(2)).join(', ')}), fill), vec3(${BLOOD_INK.ink.map((v) => v.toFixed(2)).join(', ')}), letter);
        }
        // A typo (the mask's typo mark, TYPO_INK): a figure of letters in the body's own colours, by its own light.
        if (texture2D(tMask, c).b > 0.3) {
          float tm = max(max(raw.r, raw.g), raw.b);
          vec3 th = raw / max(tm, 0.04);
          float tl = pow(clamp(tm * ${TYPO_INK.gain.toFixed(2)}, 0.0, 1.0), ${TYPO_INK.curve.toFixed(2)});
          float tg = glyph(floor(mix(${TYPO_INK.least.toFixed(1)}, uCount - 1.0, tl) + 0.5), vr, inCell);
          vec3 tink = th * mix(${TYPO_INK.lo.toFixed(2)}, ${TYPO_INK.hi.toFixed(2)}, tl);
          ascii = mix(tink * ${TYPO_INK.cell.toFixed(2)}, tink, tg);
        }
        a = texture2D(tMask, c).r;
        // (The outline option: only the body's own pixels, so its edge is its own and not its cells'. Not for a body
        // drawn as characters: its rim is whole letters, outlineMask.)
        if (uMaskEdge > 0.5 && uPlainText < 0.5) {
          float own = texture2D(tMask, uv).r;
          a = own > 0.004 ? (a > 0.004 ? a : own) : 0.0;
        }
      }
      float n = h(cell.x + cell.y * 6.0231) * 0.99;
      float plain = step(n + 0.004, a);
      // (A plain body is lifted, PLAIN_LIFT: at night the scene's own pixels are dim beside the glyphs, which the
      // shader brightens; the reel's people stand out bright and in full colour.)
      vec3 lit = min(orig * uPlainLift, vec3(1.0));
      // (As characters like everything else, PLAIN_GLYPH: the body's own colours, lifted and vivid, a filled figure.
      // Its own: from before the drain, which is not to take the living.)
      vec3 own = min(raw * uPlainLift, vec3(1.0));
      own = clamp(mix(vec3(dot(own, vec3(0.299, 0.587, 0.114))), own, ${PLAIN_GLYPH.vivid.toFixed(2)}), 0.0, 1.0);
      vec3 vivid = mix(own * ${PLAIN_GLYPH.cell.toFixed(2)}, own, glyph(max(idx, ${PLAIN_GLYPH.least.toFixed(1)}), vr, inCell));
      gl_FragColor = vec4(mix(orig, mix(ascii, mix(lit, vivid, uPlainText), plain), uMix), 1.0);
    }`,
};

const sheets = new Map<string, Texture | null>();

/**
 * The pass's glyph sheet for a cell (the 1080p cell when none is given): GLYPH_SHEET's glyphs white on black at
 * sheetGlyph's size, a column to each level of light and one more for the spilled letters (SPILL), a band to each
 * variant (variant `k` spans v k/n..(k+1)/n). One texture to a cell size, shared, never disposed.
 */
export function glyphSheet(cell: { w: number; h: number } = textCell(1)): Texture | null {
  const key = `${cell.w}x${cell.h}`;
  const had = sheets.get(key);
  if (had !== undefined) return had;
  sheets.set(key, null);
  if (typeof document === 'undefined') return null;
  const { w, h } = sheetGlyph(cell), cols = ASCII_RAMP.length + 1, rows = GLYPH_VARIANTS;
  const c = document.createElement('canvas');
  c.width = w * cols; c.height = h * rows;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff'; g.font = `bold ${Math.round(h * 0.86)}px "Courier New", ui-monospace, monospace`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 0; k < rows; k++) {
    for (let i = 0; i < cols; i++) {
      // (Each kept inside its own cell: a tail or a wide capital must not show in its neighbour's.)
      const x = w * i, y = h * (rows - 1 - k);
      g.save();
      g.beginPath(); g.rect(x, y, w, h); g.clip();
      g.fillText(i < cols - 1 ? GLYPH_SHEET[k][i] : SPILL[k], x + w * 0.5, y + h * 0.54);
      g.restore();
    }
  }
  const t = new CanvasTexture(c);
  t.minFilter = LinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = false;
  t.flipY = true;
  sheets.set(key, t);
  return t;
}

export class AsciiPass extends ShaderPass {
  constructor() {
    super(SHADER);
    this.uniforms.tGlyphs.value = glyphSheet();
    this.enabled = false;
  }

  /** `mix`: how much of the frame is glyphs (0..1); `green`: Matrix vision; `tear`: the glitch; `cell`: a glyph's cell (device px, textCell). */
  set(mix: number, green: number, tear: number, time: number, cell: { w: number; h: number }): void {
    const u = this.uniforms;
    u.uMix.value = mix; u.uGreen.value = green; u.uTear.value = tear; u.uTime.value = time;
    // (The sheet is drawn for its cell: another cell, a pixel ratio changed, another sheet.)
    if (u.uCell.value !== cell.w || u.uCellH.value !== cell.h || !u.tGlyphs.value) u.tGlyphs.value = glyphSheet(cell);
    u.uCell.value = cell.w; u.uCellH.value = cell.h;
    this.enabled = mix > 0.002 || tear > 0.002;
  }

  /** How far the text world's own colours are drained (0..1, DRAIN): the typos are about. */
  setDrain(drain: number): void {
    this.uniforms.uDrain.value = drain;
  }

  /** Whether any of the spill is in this frame's mask (PlainMaskPass.spill): its five reads a cell are made only then. */
  setSpill(on: boolean): void {
    this.uniforms.uSpill.value = on ? 1 : 0;
  }

  /** The plain mask for this frame (PlainMaskPass's target: 1 where a body stays as drawn), or null: all glyphs. */
  setMask(mask: Texture | null): void {
    this.uniforms.tMask.value = mask;
    this.uniforms.uMaskOn.value = mask ? 1 : 0;
  }

  /**
   * How a marked body (PlainMask) is drawn. On (the default): as characters like everything else, in its own colours
   * and bright (PLAIN_GLYPH). Off: the scene's own pixels, lifted (the reel's people, in full colour among the text).
   */
  setPlainText(on: boolean): void {
    this.uniforms.uPlainText.value = on ? 1 : 0;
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
