import { describe, expect, it } from 'vitest';
import { Texture } from 'three';
import { ASCII_RAMP, AsciiPass, cellNoise, cellPlain, glyphAtlas, matrixState, outlineMask, rampIndex, tearOffset, PLAIN_LIFT, plainLift } from './AsciiPass';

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
