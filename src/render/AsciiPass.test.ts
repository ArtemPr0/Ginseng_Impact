import { describe, expect, it } from 'vitest';
import { Texture } from 'three';
import { MARKS } from './PlainMask';
import { DRAIN, typoInk, TEXT_CELL, sheetGlyph, textCell, ASCII_RAMP, AsciiPass, BLOOD_INK, SPILL_LEVEL, SPRAY_GLYPH, cellAtMetre, spillFill, spillGlyph, GLYPH_SHEET, GLYPH_VARIANTS, GREEN_INK, greenLevel, INK, inkLevel, LETTERS, PLAIN_GLYPH, SPILL, TYPO_INK, cellNoise, cellPlain, drained, drainStep, glyphAt, glyphSheet, glyphVariant, matrixState, outlineMask, rampIndex, tearOffset, PLAIN_LIFT, plainLift } from './AsciiPass';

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
    expect(f).toContain('gl_FragColor = vec4(mix(orig, mix(ascii, mix(lit, vivid, uPlainText), plain), uMix), 1.0);');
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
    pass.set(1, 0, 0, 0, { w: 8, h: 13 });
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
  // The playtest of 2026-12-27, the fifth look: "very hard to tell what's going on ... copy exactly how it is on the
  // reels i sent you". The reel's horde (DhGcxAGzOlX) is figures in their own striped shirts, white, teal and gold,
  // every stripe to be seen, on a ground a quarter as bright. Ours was one flat green from head to foot (TYPO_INK
  // since the third look): a shape with nothing in it, on a ground as bright as it was.
  it('a typo\'s cell (the mask\'s third channel) is the body\'s own colour: a teal shirt teal, a white stripe white', () => {
    for (const c of [[0.1, 0.62, 0.5], [0.7, 0.7, 0.7], [0.8, 0.62, 0.15], [0.6, 0.08, 0.06]]) {
      const { ink, cell } = typoInk(c);
      const m = Math.max(...c), k = Math.max(...ink), q = Math.max(...cell);
      for (let i = 0; i < 3; i++) {
        expect(ink[i] / k, `${c}`).toBeCloseTo(c[i] / m, 5);
        expect(cell[i] / q, `${c}`).toBeCloseTo(c[i] / m, 5);
      }
    }
  });
  it('it carries the body\'s light and shade: a dark stripe under half a light one and in a thinner letter, yet still a letter to see', () => {
    const top = (v: number[]) => Math.max(...v);
    const light = typoInk([0.6, 0.6, 0.6]), dark = typoInk([0.05, 0.05, 0.05]), black = typoInk([0.01, 0.01, 0.01]);
    expect(top(light.ink)).toBeGreaterThan(1);
    expect(top(dark.ink)).toBeLessThan(top(light.ink) * 0.45);
    expect(dark.level).toBeLessThanOrEqual(light.level - 6);
    expect(black.level).toBeGreaterThanOrEqual(LETTERS.least);
    // (A black stripe is a dim letter of the figure, over what the drain leaves of the lawn; the hue's own floor, under
    // 0.04, lets true black go to nothing as it does everywhere.)
    expect(top(dark.ink)).toBeGreaterThan(0.3);
    expect(top(black.ink)).toBeLessThan(top(dark.ink));
    expect(light.level).toBeLessThanOrEqual(ASCII_RAMP.length - 1);
  });
  it('a figure of letters on the dark, not a block: the cell behind a letter is a fifth of its ink at most', () => {
    expect(TYPO_INK.cell).toBeGreaterThan(0.05);
    expect(TYPO_INK.cell).toBeLessThanOrEqual(0.2);
    const { ink, cell } = typoInk([0.5, 0.5, 0.5]);
    expect(cell[0]).toBeCloseTo(ink[0] * TYPO_INK.cell, 6);
  });
  it('the ground the horde walks on is dim under it: drained, a lit lawn is a quarter of a light stripe at most', () => {
    // (The lawn as the scene has it under a take's light: all green, 0.2. Its ink's light, greyed and dimmed.)
    const lawn = 0.587 * inkLevel(0.2) * DRAIN.dim;
    expect(lawn).toBeLessThan(Math.max(...typoInk([0.6, 0.6, 0.6]).ink) / 4);
    expect(lawn).toBeGreaterThan(0.15);
  });
  it('the shader draws it so: by the mask\'s third channel, from the cell as it was before the drain, no green of its own', () => {
    const f = new AsciiPass().material.fragmentShader;
    expect(f).toMatch(/texture2D\(tMask, c\)\.b/);
    expect(f).toContain(`vec3 th = raw / max(tm, 0.04);`);
    expect(f).toContain(`mix(${TYPO_INK.lo.toFixed(2)}, ${TYPO_INK.hi.toFixed(2)}, tl)`);
    expect(f).not.toContain('0.50, 1.00, 0.42');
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
  it('the pass drains by its uniform, and draws a blood cell (the mask\'s second channel) in red', () => {
    const pass = new AsciiPass();
    expect(pass.uniforms.uDrain.value).toBe(0);
    pass.setDrain(0.7);
    expect(pass.uniforms.uDrain.value).toBe(0.7);
    const f = pass.material.fragmentShader;
    expect(f).toMatch(/texture2D\(tMask, c\)\.g/);
    expect(f).toMatch(/uDrain/);
    // A saturated red, far redder than it is anything else.
    expect(BLOOD_INK.ink[0]).toBeGreaterThan(0.9);
    expect(Math.max(BLOOD_INK.ink[1], BLOOD_INK.ink[2])).toBeLessThan(0.15);
  });
});

// The playtest of 2026-12-27: "the ascii world should be made up of different text symbols and characters, not just
// one letter and the entire world should be made of those characters just like the reel videos ... every single
// animation and pixel is an ascii character". An evenly lit wall was rows of one letter (a glyph to each level of
// light), the typos were filled blocks of one glyph, spilled letters solid red tiles, a dim yard a few faint dashes
// on black, and the people the typos chase were not text at all.
describe('the text world is many different characters, all of it', () => {
  it('the sheet: several glyphs of like weight to every level of light, the ramp\'s own number of levels', () => {
    expect(GLYPH_SHEET.length).toBe(GLYPH_VARIANTS);
    expect(GLYPH_VARIANTS).toBeGreaterThanOrEqual(6);
    for (const row of GLYPH_SHEET) expect(row.length).toBe(ASCII_RAMP.length);
    const all = new Set<string>();
    for (let i = 0; i < ASCII_RAMP.length; i++) {
      const level = new Set(GLYPH_SHEET.map((row) => row[i]));
      // Dark is blank whichever variant; every other level has a choice.
      if (i === 0) expect([...level]).toEqual([' ']);
      else { expect(level.has(' '), `level ${i}`).toBe(false); expect(level.size, `level ${i}`).toBeGreaterThanOrEqual(3); }
      for (const g of level) all.add(g);
    }
    // Letters, digits and signs: most of what a keyboard has.
    expect(all.size).toBeGreaterThan(60);
    expect([...all].filter((g) => /[a-z]/.test(g)).length).toBeGreaterThan(18);
    expect([...all].filter((g) => /[A-Z]/.test(g)).length).toBeGreaterThan(12);
    expect([...all].filter((g) => /[0-9]/.test(g)).length).toBeGreaterThan(5);
    expect(glyphAt(0, 3)).toBe(' ');
    expect(glyphAt(ASCII_RAMP.length - 1, 0)).toBe(GLYPH_SHEET[0][ASCII_RAMP.length - 1]);
  });
  it('each cell picks its own variant, the same every frame, all of them used and no two neighbours tied together', () => {
    const used = new Array(GLYPH_VARIANTS).fill(0);
    let sameAcross = 0, sameDown = 0, n = 0;
    for (let y = 0; y < 60; y++) for (let x = 0; x < 160; x++) {
      const v = glyphVariant(x, y);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(GLYPH_VARIANTS);
      expect(glyphVariant(x, y)).toBe(v);
      used[v]++; n++;
      if (glyphVariant(x + 1, y) === v) sameAcross++;
      if (glyphVariant(x, y + 1) === v) sameDown++;
    }
    for (const u of used) expect(u / n).toBeGreaterThan(0.6 / GLYPH_VARIANTS);
    expect(sameAcross / n).toBeLessThan(2 / GLYPH_VARIANTS);
    expect(sameDown / n).toBeLessThan(2 / GLYPH_VARIANTS);
  });
  it('an evenly lit wall is a page of mixed characters: no row of one letter', () => {
    for (const l of [0.03, 0.1, 0.3, 0.8]) {
      const level = rampIndex(l);
      const seen = new Set<string>();
      let longest = 0;
      for (let y = 0; y < 12; y++) {
        let run = 0, last = '';
        for (let x = 0; x < 60; x++) {
          const g = glyphAt(level, glyphVariant(x, y));
          seen.add(g);
          run = g === last ? run + 1 : 1; last = g;
          if (run > longest) longest = run;
        }
      }
      expect(seen.size, `light ${l}`).toBeGreaterThanOrEqual(3);
      expect(longest, `light ${l}`).toBeLessThanOrEqual(5);
    }
  });
  it('a lit surface is letters however dim (its ink carries the light); only the dark itself thins to nothing', () => {
    expect(rampIndex(0)).toBe(0);
    expect(rampIndex(LETTERS.void[0] * 0.5)).toBeLessThan(LETTERS.least);
    for (const l of [LETTERS.void[1], 0.03, 0.05, 0.1]) expect(rampIndex(l), `light ${l}`).toBeGreaterThanOrEqual(LETTERS.least);
    // From the least on, every glyph of a level is a letter, a digit or one of the heavy signs: text, not dots and dashes.
    for (let i = LETTERS.least; i < ASCII_RAMP.length; i++) for (const row of GLYPH_SHEET) expect(row[i], `level ${i}`).toMatch(/[A-Za-z0-9#$%&@*+=?]/);
    // And a dim surface's ink is dim, a bright one's bright: the picture's light and shade are in the ink (every cell
    // a chance glyph of like weight, the glyphs themselves say little of it).
    expect(inkLevel(0)).toBe(INK.lo);
    expect(inkLevel(1)).toBeCloseTo(INK.hi, 9);
    expect(INK.hi).toBeGreaterThan(1);
    expect(inkLevel(0.6) / inkLevel(0.03)).toBeGreaterThan(3.5);
    // (Never so dim it cannot be read: the game is played at a third of a take's exposure.)
    expect(inkLevel(0.02)).toBeGreaterThan(0.18);
    let last = 0;
    for (let m = 0; m <= 1.0001; m += 0.02) { const k = inkLevel(m); expect(k).toBeGreaterThanOrEqual(last); last = k; }
    expect(new AsciiPass().material.fragmentShader).toContain(`pow(clamp(m * ${INK.gain.toFixed(2)}, 0.0, 1.0), ${INK.curve.toFixed(2)})`);
  });
  it('spilled letters are red characters on the dark, the reel\'s "@"s among them: never a solid block', () => {
    expect(SPILL.length).toBe(GLYPH_VARIANTS);
    expect(SPILL.split('').filter((g) => g === '@').length).toBeGreaterThanOrEqual(GLYPH_VARIANTS / 2);
    expect(new Set(SPILL).size).toBeGreaterThanOrEqual(3);
    expect(SPILL).not.toMatch(/[ .,:;'`-]/);
    // The letter is the bright red, the pool's cell a dark one: red all over, and still a letter.
    expect(BLOOD_INK.ink[0]).toBeGreaterThan(BLOOD_INK.cell[0] * 3);
    expect(BLOOD_INK.cell[0]).toBeGreaterThan(0.08);
    expect(BLOOD_INK.cell[0]).toBeGreaterThan(Math.max(BLOOD_INK.cell[1], BLOOD_INK.cell[2]) * 4);
    const f = new AsciiPass().material.fragmentShader;
    expect(f).not.toMatch(/step\(vec2\(/);
  });
  // The playtest of 2026-12-28: "the blood looks like red rectangles instead of looking like splashy text bursting out
  // of the body and creating a puddle". Every spilled thing was a red cell with a letter in it: blocks.
  it('a bead of the spill is a red letter with no red cell behind it; only inside the pool is the cell red', () => {
    const rag = SPILL_LEVEL.rag / 2;
    // The mask's levels (PlainMask MARKS): a bead and its mark under the pool's, both over nothing.
    expect(MARKS.spray[1]).toBeGreaterThan(SPILL_LEVEL.letter * 2);
    expect(MARKS.spray[1] + rag).toBeLessThanOrEqual(SPILL_LEVEL.pool[0] + 1e-9);
    expect(MARKS.blood[1] - rag).toBeGreaterThanOrEqual(SPILL_LEVEL.pool[1] - 1e-9);
    for (const n of [0, 0.25, 0.5, 0.75, 1]) {
      // Whatever the cell's own noise: a bead's cell is never filled, the pool's middle always is.
      expect(spillFill(MARKS.spray[1], n)).toBe(0);
      expect(spillFill(MARKS.spray[1] * 0.5, n)).toBe(0);
      expect(spillFill(MARKS.blood[1], n)).toBe(1);
    }
    // The pool's rim is ragged: of the cells half under it, some are filled and some are loose letters.
    const mid = (SPILL_LEVEL.pool[0] + SPILL_LEVEL.pool[1]) / 2;
    expect(spillFill(mid, 0)).toBeLessThan(0.3);
    expect(spillFill(mid, 1)).toBeGreaterThan(0.7);
    let last = 0;
    for (let g = 0; g <= 1.0001; g += 0.02) { const k = spillFill(g, 0.5); expect(k).toBeGreaterThanOrEqual(last); last = k; }
    const f = new AsciiPass().material.fragmentShader;
    // A cell is the spill's by how much of it the spill covers (five points of it), not by its middle alone: a bead
    // between two middles is still a letter, and the pool's rim cell is a loose one.
    expect(f.split('texture2D(tMask').length - 1).toBeGreaterThanOrEqual(6);
    expect(f).toContain(`blood > ${SPILL_LEVEL.letter.toFixed(2)}`);
    expect(f).toContain(`smoothstep(${SPILL_LEVEL.pool[0].toFixed(2)}, ${SPILL_LEVEL.pool[1].toFixed(2)},`);
    // The red cell comes in with the fill only.
    expect(f).toMatch(/mix\(vec3\(0\.0\), vec3\([^)]*\), fill\)/);
  });
  // The review of 2026-12-28: the five reads were made for every pixel of every masked frame, a wave of forty marked
  // typos and no spill among them.
  it('the spill is looked for only while there is one: its reads sit behind the pass\'s own switch', () => {
    const pass = new AsciiPass();
    expect(pass.uniforms.uSpill.value).toBe(0);
    pass.setSpill(true);
    expect(pass.uniforms.uSpill.value).toBe(1);
    pass.setSpill(false);
    expect(pass.uniforms.uSpill.value).toBe(0);
    const f = pass.material.fragmentShader;
    expect(f).toMatch(/uniform [^;]*\buSpill\b/);
    const gate = f.indexOf('if (uSpill > 0.5)');
    expect(gate).toBeGreaterThan(0);
    // Every read of the mask's green is after the switch, and before the typo's blue.
    const typo = f.indexOf('texture2D(tMask, c).b');
    for (let i = f.indexOf(').g'); i >= 0; i = f.indexOf(').g', i + 1)) { if (f.lastIndexOf('texture2D(tMask', i) > f.lastIndexOf('scene(', i)) { expect(i).toBeGreaterThan(gate); expect(i).toBeLessThan(typo); } }
  });
  it('which letter: the pool\'s cells and a share of the loose ones are SPILL\'s, the rest letters of the heavy half of the ramp', () => {
    const n = ASCII_RAMP.length;
    // (A filled cell: SPILL's column, past the levels of light.)
    for (const pick of [0, 0.3, 0.6, 0.99]) expect(spillGlyph(1, pick)).toBe(n);
    expect(spillGlyph(0, 0)).toBe(n);
    expect(spillGlyph(0, SPRAY_GLYPH.spill - 0.01)).toBe(n);
    const seen = new Set<number>();
    for (let pick = SPRAY_GLYPH.spill; pick < 1; pick += 0.01) {
      const g = spillGlyph(0, pick);
      expect(g).toBeGreaterThanOrEqual(SPRAY_GLYPH.least);
      expect(g).toBeLessThanOrEqual(n - 1);
      seen.add(g);
    }
    // Many different letters, none of them a dot or a dash.
    expect(seen.size).toBeGreaterThanOrEqual(8);
    for (const g of seen) for (let v = 0; v < GLYPH_VARIANTS; v++) expect(glyphAt(g, v)).not.toMatch(/[ .,:;'`_~^"-]/);
    expect(SPRAY_GLYPH.spill).toBeGreaterThan(0.2);
    expect(SPRAY_GLYPH.spill).toBeLessThan(0.6);
    const f = new AsciiPass().material.fragmentShader;
    expect(f).toContain('glyph(gi, vr, inCell)');
  });
  it('cellAtMetre: how wide a letter\'s cell is a metre from the eye (so a far bead can be drawn a cell wide)', () => {
    // 1080 rows, a 5 px cell, a 50 degree view: 1080 px span 2 tan(25 deg) m a metre off.
    expect(cellAtMetre(50, 1080, 5)).toBeCloseTo(5 * 2 * Math.tan((25 * Math.PI) / 180) / 1080, 9);
    expect(cellAtMetre(50, 2160, 10)).toBeCloseTo(cellAtMetre(50, 1080, 5), 9);
    expect(cellAtMetre(30, 1080, 5)).toBeLessThan(cellAtMetre(50, 1080, 5));
    expect(cellAtMetre(50, 0, 5)).toBe(0);
  });
  it('a marked body (the people the typos chase) is characters too, in its own colours and bright: a filled figure of text', () => {
    const pass = new AsciiPass();
    const f = pass.material.fragmentShader;
    expect(pass.uniforms.uPlainText.value).toBe(1);
    expect(f).toMatch(/uniform [^;]*\buPlainText\b/);
    expect(PLAIN_GLYPH.least).toBeGreaterThanOrEqual(LETTERS.least);
    expect(PLAIN_GLYPH.cell).toBeGreaterThan(0.1);
    expect(PLAIN_GLYPH.cell).toBeLessThan(0.5);
    // (The real pixels are still there to ask for: setPlainText(false).)
    pass.setPlainText(false);
    expect(pass.uniforms.uPlainText.value).toBe(0);
    pass.setPlainText(true);
    expect(pass.uniforms.uPlainText.value).toBe(1);
  });
  // The review of 2026-12-27: the figure was built from the cell's colour after the drain had taken it, so the very
  // people the typos chase went cold grey among them, the one thing the drain is to leave ("only the living, the
  // infected, fire and blood keep colour").
  it('a marked body keeps its own colours while the typos are about: its figure is drawn from the cell as it was before the drain', () => {
    const f = new AsciiPass().material.fragmentShader;
    const kept = f.indexOf('vec3 raw = col;'), drain = f.indexOf('if (uDrain > 0.001)');
    expect(kept).toBeGreaterThan(-1);
    expect(drain).toBeGreaterThan(kept);
    expect(f).toContain('vec3 own = min(raw * uPlainLift, vec3(1.0));');
    expect(f).not.toContain('min(col * uPlainLift');
  });
  // (The same review: the game cuts a plain body out by its own outline, pixel by pixel. As characters that left the
  // rim of every figure in slivers: part of the body's bright letter and part of the world's dim one in one cell.)
  it('as characters a marked body is whole cells, whole letters at its rim: its outline is for real pixels only', () => {
    // A rim pixel whose cell's middle is off the body: the world's letter, all of the cell.
    expect(outlineMask(0, 0.8, true)).toBe(0);
    // A pixel off the body in a cell whose middle is on it: the body's letter, all of the cell.
    expect(outlineMask(1, 0, true)).toBe(1);
    expect(outlineMask(0.4, 0.9, true)).toBe(0.4);
    // (Real pixels: by the outline, as it was.)
    expect(outlineMask(0, 0.8, false)).toBe(0.8);
    expect(outlineMask(1, 0, false)).toBe(0);
    expect(new AsciiPass().material.fragmentShader).toContain('if (uMaskEdge > 0.5 && uPlainText < 0.5) {');
  });
  it('every glyph the pass draws is read through the cell\'s own variant: the world, the green vision, typos, spilled letters, marked bodies', () => {
    const pass = new AsciiPass();
    const f = pass.material.fragmentShader;
    expect(pass.uniforms.uVariants.value).toBe(GLYPH_VARIANTS);
    expect(pass.uniforms.uCols.value).toBe(ASCII_RAMP.length + 1);
    expect(pass.uniforms.uCount.value).toBe(ASCII_RAMP.length);
    // One place reads the sheet; everything else goes through it.
    expect(f.split('texture2D(tGlyphs').length - 1).toBe(1);
    expect(f.split('glyph(').length - 1).toBeGreaterThanOrEqual(5);
    expect(f).toContain('float vr = floor(h(cell.x * 3.17 + cell.y * 17.31 + 5.7) * uVariants);');
    for (const name of ['uCols', 'uVariants']) expect(f, name).toMatch(new RegExp(`uniform [^;]*\\b${name}\\b`));
  });
  it('glyphSheet: one sheet, shared, none without a page to draw it on', () => {
    expect(glyphSheet()).toBe(glyphSheet());
    expect(glyphSheet()).toBeNull();
  });
});

// The second review of 2026-12-27, seen on the island: with every lit cell a letter (LETTERS), Matrix vision at night
// was an even wall of green text. Its phosphor went from 0.35 to 0.5 over a whole night scene: the picture had been
// carried by how thin the glyphs were, and they are thin no more.
describe('Matrix vision: with letters everywhere, the phosphor carries the light and shade', () => {
  it('a dim surface is dim letters, a lit one bright: four times apart over a night scene, and never gone', () => {
    expect(greenLevel(0)).toBe(GREEN_INK.lo);
    expect(GREEN_INK.lo).toBeGreaterThanOrEqual(0.06);
    expect(GREEN_INK.lo).toBeLessThanOrEqual(0.14);
    expect(greenLevel(1)).toBeCloseTo(GREEN_INK.hi, 9);
    expect(GREEN_INK.hi).toBeLessThanOrEqual(1.3);
    // (A night frame is mostly under 0.2: the ground at 0.03, a lit wall or a glowing cap at 0.25.)
    expect(greenLevel(0.25) / greenLevel(0.03)).toBeGreaterThan(4);
    for (let l = 0; l < 1; l += 0.01) expect(greenLevel(l + 0.01)).toBeGreaterThanOrEqual(greenLevel(l));
  });
  it('the shader draws the green by it', () => {
    const f = new AsciiPass().material.fragmentShader;
    expect(f).toContain(`mix(${GREEN_INK.lo.toFixed(2)}, ${GREEN_INK.hi.toFixed(2)}, pow(clamp(l * ${GREEN_INK.gain.toFixed(2)}, 0.0, 1.0), ${GREEN_INK.curve.toFixed(2)}))`);
    expect(f).not.toContain('(0.35 + l * 1.3)');
  });
});


// The playtest of 2026-12-27, the fifth look: "very hard to tell what's going on so you should either add more ascii
// character there and make them smaller but more of them so it doesn't look pixilated like it does right now. i sent
// you reels of how it should look like so copy exactly how it is on the reels". Measured on the reels' own frames
// (DhGcxAGzOlX at 6.9 s, a frame 720 x 1075): a character every 4.5 px across and every 7.5 down, 143 rows to the
// frame's height. Ours was 8 by 12.8 at 1080p: 84 rows, and a typo fifteen characters tall.
describe("the text world's characters are the reels' size", () => {
  it('at 1080p a character is 5 px by 8: 135 rows to the frame, the reels\' 143 within a tenth', () => {
    const c = textCell(1);
    expect(c).toEqual({ w: 5, h: 8 });
    const rows = 1080 / c.h, reel = 1075 / 7.5;
    expect(Math.abs(rows - reel) / reel).toBeLessThan(0.1);
    expect(1920 / c.w).toBeGreaterThan(380);
  });
  it('whole pixels at every pixel ratio, the same shape, never under the least a letter can be drawn in', () => {
    for (const pr of [0.5, 0.75, 1, 1.25, 1.5, 2, 3]) {
      const c = textCell(pr);
      expect(Number.isInteger(c.w) && Number.isInteger(c.h), `${pr}`).toBe(true);
      expect(c.w).toBeGreaterThanOrEqual(TEXT_CELL.min);
      expect(Math.abs(c.h / c.w - TEXT_CELL.tall)).toBeLessThan(0.15);
    }
    expect(textCell(2)).toEqual({ w: 10, h: 16 });
  });
  it('the sheet is drawn at twice the size it is shown: each screen pixel is four of its own, no stroke falls between', () => {
    expect(sheetGlyph({ w: 5, h: 8 })).toEqual({ w: 10, h: 16 });
    expect(sheetGlyph({ w: 10, h: 16 })).toEqual({ w: 20, h: 32 });
  });
  it('the pass takes the cell\'s width and height, and its sheet is that cell\'s', () => {
    const pass = new AsciiPass();
    pass.set(1, 0, 0, 0, { w: 5, h: 8 });
    expect(pass.uniforms.uCell.value).toBe(5);
    expect(pass.uniforms.uCellH.value).toBe(8);
    const f = pass.material.fragmentShader;
    expect(f).toContain('vec2 cellPx = vec2(uCell, uCellH);');
    expect(f).not.toContain('uCell * 1.6');
  });
});
