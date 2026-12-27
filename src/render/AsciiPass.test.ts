import { describe, expect, it } from 'vitest';
import { Texture } from 'three';
import { ASCII_RAMP, AsciiPass, BLOOD_TILE, TYPO_INK, cellNoise, cellPlain, drained, drainStep, glyphAtlas, matrixState, outlineMask, rampIndex, tearOffset, PLAIN_LIFT, plainLift } from './AsciiPass';

describe('the glyph ramp', () => {
  it('dark is a space, the brightest the densest glyph, and the ramp only gets denser', () => {
    expect(ASCII_RAMP[0]).toBe(' ');
    expect(rampIndex(0)).toBe(0);
    expect(rampIndex(1)).toBe(ASCII_RAMP.length - 1);
    let last = 0;
    for (let l = 0; l <= 1.0001; l += 0.01) { const i = rampIndex(l); expect(i).toBeGreaterThanOrEqual(last); last = i; }
  });

  it('a night scene still reads: a dim surface (luminance 0.08) is a glyph, not blank', () => {
    expect(rampIndex(0.08)).toBeGreaterThan(0);
  });

  it('out-of-range light is clamped', () => {
    expect(rampIndex(-1)).toBe(0);
    expect(rampIndex(7)).toBe(ASCII_RAMP.length - 1);
  });
});

describe('the glitch tear', () => {
  it('is nothing at rest and shifts whole rows sideways while tearing', () => {
    expect(tearOffset(0.3, 1.2, 0)).toBe(0);
    const rows = Array.from({ length: 40 }, (_, i) => tearOffset(i / 40, 1.2, 1));
    expect(rows.some((r) => Math.abs(r) > 0.01)).toBe(true);
    // A band shifts together: neighbouring rows inside a band share the offset.
    expect(tearOffset(0.5001, 1.2, 1)).toBeCloseTo(tearOffset(0.5002, 1.2, 1), 6);
  });
});

describe('Matrix vision (DgDis3ozpku)', () => {
  it('tears in, holds green, tears out, then is gone', () => {
    const at = (t: number) => matrixState(t, 10, 13);
    expect(at(9.9)).toEqual({ green: 0, tear: 0, ascii: 0 });
    // The first moments: the tear, the world turning to text and green.
    expect(at(10.1).tear).toBeGreaterThan(0.5);
    // The middle: all green text, no tear.
    expect(at(11.5)).toEqual({ green: 1, tear: 0, ascii: 1 });
    // The end: it tears back out.
    expect(at(12.9).tear).toBeGreaterThan(0.5);
    expect(at(13.2)).toEqual({ green: 0, tear: 0, ascii: 0 });
  });
});

describe('plain cells (PlainMask; Dg-6zsGzvl-: people in full colour in the text, overwritten cell by cell)', () => {
  it('a cell stays plain while the mask there is over the cell\'s own threshold', () => {
    expect(cellPlain(0.6, 0.5)).toBe(1);
    expect(cellPlain(0.5, 0.6)).toBe(0);
    // (A hair over the threshold, so an empty mask is never plain, whatever the cell.)
    expect(cellPlain(0.5, 0.5)).toBe(0);
    expect(cellPlain(0.504, 0.5)).toBe(1);
    expect(cellPlain(0, 0)).toBe(0);
  });

  it('each cell has its own threshold, the same every frame, so glyphs come in one cell at a time', () => {
    const seen = new Set<number>();
    for (let x = 0; x < 40; x++) for (let y = 0; y < 25; y++) {
      const n = cellNoise(x, y);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(0.99);
      expect(cellNoise(x, y)).toBe(n);
      seen.add(Math.floor(n * 10));
      // All plain is plain in every cell, all glyphs in none.
      expect(cellPlain(1, n)).toBe(1);
      expect(cellPlain(0, n)).toBe(0);
    }
    expect(seen.size).toBe(10);
    // Half overwritten: about half the cells have turned.
    let plain = 0;
    for (let x = 0; x < 40; x++) for (let y = 0; y < 25; y++) plain += cellPlain(0.5, cellNoise(x, y));
    expect(plain / 1000).toBeGreaterThan(0.4);
    expect(plain / 1000).toBeLessThan(0.6);
  });

  it('the shader mirrors them, per cell, and the tear and the green are still there', () => {
    const pass = new AsciiPass();
    const f = pass.material.fragmentShader;
    expect(pass.uniforms.tMask.value).toBeNull();
    expect(pass.uniforms.uMaskOn.value).toBe(0);
    expect(f).toContain('uniform sampler2D tMask;');
    // The mask is read at the cell's middle (where the glyph's colour is read), once per cell.
    expect(f).toContain('texture2D(tMask, c).r');
    expect(f).toContain('float plain = step(n + 0.004, a);');
    expect(f).toContain('vec3 lit = min(orig * uPlainLift, vec3(1.0));');
    expect(f).toContain('gl_FragColor = vec4(mix(orig, mix(ascii, lit, plain), uMix), 1.0);');
    // (A plain body is lifted: the night scene's own pixels are dim beside the brightened glyphs; the reel's people are bright.)
    expect(pass.uniforms.uPlainLift.value).toBe(PLAIN_LIFT);
    expect(plainLift(0.2)).toBeCloseTo(0.2 * PLAIN_LIFT);
    expect(plainLift(0.9)).toBe(1);
    expect(PLAIN_LIFT).toBeGreaterThan(1.5);
    expect(f).toContain('* 0.99');
    expect(f).toContain('uv.x += tear(uv.y);');
    expect(f).toContain('ascii = mix(ascii, green, uGreen);');
  });

  it('setMask: read while there is one, ignored (no mask is all glyphs) without', () => {
    const pass = new AsciiPass();
    const mask = new Texture();
    pass.setMask(mask);
    expect(pass.uniforms.tMask.value).toBe(mask);
    expect(pass.uniforms.uMaskOn.value).toBe(1);
    pass.setMask(null);
    expect(pass.uniforms.tMask.value).toBeNull();
    expect(pass.uniforms.uMaskOn.value).toBe(0);
    // (It does not switch the text itself on or off.)
    expect(pass.enabled).toBe(false);
    pass.set(1, 0, 0, 0, 8);
    expect(pass.enabled).toBe(true);
  });

  it('the outline option: only the body\'s own pixels stay plain, the cell still turning as one', () => {
    // Off the body: never plain, whatever the cell's middle says (no block of plain background round the body).
    expect(outlineMask(1, 0)).toBe(0);
    expect(outlineMask(0.6, 0.003)).toBe(0);
    // On the body in a cell whose middle is on it too: the cell's own amount, so the whole cell turns together.
    expect(outlineMask(0.4, 0.9)).toBe(0.4);
    expect(outlineMask(0.4, 0.1)).toBe(0.4);
    // On the body at its rim, the cell's middle off it: the pixel's own amount (the rim is not eaten by its cell).
    expect(outlineMask(0, 0.8)).toBe(0.8);
    const pass = new AsciiPass();
    const f = pass.material.fragmentShader;
    expect(pass.uniforms.uMaskEdge.value).toBe(0);
    expect(f).toContain('a = own > 0.004 ? (a > 0.004 ? a : own) : 0.0;');
    expect(f).toContain('texture2D(tMask, uv).r');
    pass.setOutline(true);
    expect(pass.uniforms.uMaskEdge.value).toBe(1);
    pass.setOutline(false);
    expect(pass.uniforms.uMaskEdge.value).toBe(0);
  });

  it('glyphAtlas: one strip for everything that draws glyphs (none without a page to draw it on)', () => {
    expect(glyphAtlas()).toBe(glyphAtlas());
    expect(glyphAtlas()).toBeNull();
  });
});

// The playtest of 2026-12-26, the third: "this zombie scene isn't very clear that they are zombies and that there is
// blood coming out ... you might need to change how the text world works". The spilled letters went through the text
// like everything else and came out as orange glyphs on the grass's green ones; the typos were the grey of the
// bystanders.
describe('while the typos are about, the text world drains: only the living, the infected, fire and blood keep colour', () => {
  const sat = (c: number[]) => { const m = Math.max(...c), n = Math.min(...c); return m > 0 ? (m - n) / m : 0; };
  it('no drain: nothing changes', () => {
    expect(drained([0.2, 0.5, 0.1], 0)).toEqual([0.2, 0.5, 0.1]);
  });
  it('dim grass, sky and stone go to a cold grey, and darker', () => {
    for (const c of [[0.1, 0.32, 0.08], [0.12, 0.2, 0.45], [0.3, 0.3, 0.33]]) {
      const d = drained(c, 1);
      expect(sat(d), `${c}`).toBeLessThan(0.3);
      expect(Math.max(...d)).toBeLessThan(Math.max(...c));
    }
  });
  it('what is bright and vivid keeps its colour: an infected green, a fire', () => {
    for (const c of [[0.45, 1.0, 0.4], [1.0, 0.55, 0.1]]) {
      const d = drained(c, 1);
      expect(sat(d), `${c}`).toBeGreaterThan(0.45);
      expect(Math.max(...d)).toBeGreaterThan(0.85);
    }
  });
  it('a typo\'s cell (the mask\'s third channel) is the infected\'s green, bright whatever the night makes of the body', () => {
    const [r, g, b] = TYPO_INK.green;
    expect(g).toBeGreaterThan(0.9);
    expect(g).toBeGreaterThan(Math.max(r, b) * 1.8);
    // (Never dim: its least is well over what the drain leaves of the world.)
    expect(TYPO_INK.lo * g).toBeGreaterThan(0.75);
    // A body of dense letters on a dark green cell, a filled figure and not a scatter of dots: the ramp's upper half.
    expect(TYPO_INK.least).toBeGreaterThanOrEqual(Math.floor(ASCII_RAMP.length / 2));
    expect(TYPO_INK.cell[1]).toBeGreaterThan(0.1);
    expect(TYPO_INK.cell[1]).toBeGreaterThan(Math.max(TYPO_INK.cell[0], TYPO_INK.cell[2]) * 2.5);
    expect(new AsciiPass().material.fragmentShader).toMatch(/texture2D\(tMask, c\)\.b/);
  });
  it('the drain comes on over a second or two while they are about, and goes as they go: never a jump, never past its ends', () => {
    let d = 0;
    for (let i = 0; i < 30; i++) { const n = drainStep(d, true, 1 / 30); expect(n - d).toBeLessThan(0.08); d = n; }
    expect(d).toBeGreaterThan(0.6);
    for (let i = 0; i < 90; i++) d = drainStep(d, true, 1 / 30);
    expect(d).toBeGreaterThan(0.97);
    expect(d).toBeLessThanOrEqual(1);
    for (let i = 0; i < 150; i++) d = drainStep(d, false, 1 / 30);
    expect(d).toBeLessThan(0.02);
    expect(drainStep(0, false, 5)).toBe(0);
    expect(drainStep(1, true, 5)).toBe(1);
  });
  it('the pass drains by its uniform, and draws a blood cell (the mask\'s second channel) as a red block with its letter dark in it', () => {
    const pass = new AsciiPass();
    expect(pass.uniforms.uDrain.value).toBe(0);
    pass.setDrain(0.7);
    expect(pass.uniforms.uDrain.value).toBe(0.7);
    const f = pass.material.fragmentShader;
    expect(f).toMatch(/texture2D\(tMask, c\)\.g/);
    expect(f).toMatch(/uDrain/);
    // A saturated red, far redder than it is anything else; its letter much darker.
    expect(BLOOD_TILE.block[0]).toBeGreaterThan(0.8);
    expect(Math.max(BLOOD_TILE.block[1], BLOOD_TILE.block[2])).toBeLessThan(0.12);
    expect(BLOOD_TILE.letter[0]).toBeLessThan(BLOOD_TILE.block[0] * 0.5);
  });
});
