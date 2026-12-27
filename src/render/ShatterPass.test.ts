import { describe, expect, it } from 'vitest';
import { NoColorSpace, Vector2, type Color } from 'three';
import { SHATTER, SHATTER_FRAGMENT, ShatterCues, ShatterPass, screenPoint, shardCell, shardShift, shatterCue, shatterOn, fissure, splitGap, splitAt, shardFall } from './ShatterPass';

const REST = { crack: 0, shard: 0, wedge: 0, lines: 0, flash: 0, black: 0, ink: 0, fall: 0 };

describe('the screen break is off until a spell asks for it', () => {
  it('at rest nothing is drawn; any one level up turns it on', () => {
    expect(shatterOn(REST)).toBe(false);
    for (const k of Object.keys(REST) as Array<keyof typeof REST>) expect(shatterOn({ ...REST, [k]: 0.3 }), k).toBe(true);
    // (A level left a hair above nothing by a fade does not hold a whole pass on.)
    expect(shatterOn({ ...REST, flash: 0.001 })).toBe(false);
  });
  it('a fresh cue is at rest, with its own seed, and not done', () => {
    const a = shatterCue(), b = shatterCue();
    expect(shatterOn(a)).toBe(false);
    expect(a.done).toBe(false);
    expect(a.seed).not.toBe(b.seed);
    expect(a.seed).toBeGreaterThanOrEqual(0);
    expect(a.seed).toBeLessThan(64);
    expect(a.a).not.toBe(a.b);
  });
});

describe('the shards (Voronoi cells in screen space, the height as the unit)', () => {
  it('every point lies in one shard: the one whose own point is nearest', () => {
    // Against a search of the 5 x 5 cells round it (the shader looks at 3 x 3).
    let wrong = 0, n = 0;
    for (let i = 0; i < 1500; i++) {
      const x = ((i * 0.6180339) % 1) * 1.7 - 0.85, y = ((i * 0.7548776) % 1) - 0.5;
      const got = shardCell(x, y, 11.5, SHATTER.cells);
      let best = Infinity;
      for (let cy = -2; cy <= 2; cy++) for (let cx = -2; cx <= 2; cx++) {
        const s = shardCell((Math.floor(x * SHATTER.cells) + cx + 0.5) / SHATTER.cells, (Math.floor(y * SHATTER.cells) + cy + 0.5) / SHATTER.cells, 11.5, SHATTER.cells);
        best = Math.min(best, Math.hypot(s.sx - x, s.sy - y));
      }
      n++;
      if (Math.hypot(got.sx - x, got.sy - y) > best + 1e-9) wrong++;
      expect(got.edge).toBeGreaterThanOrEqual(0);
    }
    expect(wrong / n).toBeLessThan(0.01);
  });
  it('the frame breaks into a dozen or two big shards, as struck glass does (the reel: each a tilted piece of the world, not a honeycomb); fewer on Low; another seed breaks it another way', () => {
    const count = (cells: number, seed: number) => {
      const ids = new Set<string>();
      for (let y = -0.5; y <= 0.5; y += 0.02) for (let x = -0.88; x <= 0.88; x += 0.02) { const c = shardCell(x, y, seed, cells); ids.add(`${c.cx},${c.cy}`); }
      return ids;
    };
    const fine = count(SHATTER.cells, 3), coarse = count(SHATTER.cheapCells, 3);
    expect(fine.size).toBeGreaterThan(8);
    expect(fine.size).toBeLessThan(36);
    expect(coarse.size).toBeLessThan(fine.size);
    const a = shardCell(0.2, 0.1, 3, SHATTER.cells), b = shardCell(0.2, 0.1, 3, SHATTER.cells), c = shardCell(0.2, 0.1, 40, SHATTER.cells);
    expect(a).toEqual(b);
    expect([c.sx, c.sy]).not.toEqual([a.sx, a.sy]);
  });
  it('the layout is the same at any resolution: nothing in it is measured in pixels', () => {
    expect(SHATTER_FRAGMENT).not.toMatch(/gl_FragCoord/);
    // (The frame's size is used for its shape and for the least width a line may have, nothing else.)
    expect(SHATTER_FRAGMENT.match(/uRes/g)!.length).toBeLessThanOrEqual(4);
    expect(SHATTER_FRAGMENT).not.toMatch(/uTime/);
  });
  it('a shard lies still until the frame breaks, then slides out from the blow, turns and swells: far enough to see the world in it tilted', () => {
    const cell = shardCell(0.4, 0.2, 5, SHATTER.cells);
    const still = shardShift(cell.cx, cell.cy, cell.sx, cell.sy, 0, 0, 5, 0);
    expect(still).toEqual({ dx: 0, dy: 0, turn: 0, zoom: 1 });
    let turned = 0, far = 0;
    for (let i = 0; i < 200; i++) {
      const x = ((i * 0.6180339) % 1) * 1.6 - 0.8, y = ((i * 0.7548776) % 1) - 0.5;
      const c = shardCell(x, y, 5, SHATTER.cells);
      const half = shardShift(c.cx, c.cy, c.sx, c.sy, 0.1, -0.2, 5, 0.5), full = shardShift(c.cx, c.cy, c.sx, c.sy, 0.1, -0.2, 5, 1);
      // Out from the blow, twice as far at twice the break; a good part of the frame, never a fifth of it.
      expect(full.dx * (c.sx - 0.1) + full.dy * (c.sy + 0.2)).toBeGreaterThan(0);
      expect(full.dx).toBeCloseTo(half.dx * 2, 9);
      expect(Math.hypot(full.dx, full.dy)).toBeLessThan(0.18);
      expect(Math.hypot(full.dx, full.dy)).toBeGreaterThan(0.02);
      expect(Math.abs(full.turn)).toBeLessThanOrEqual(SHATTER.turn / 2 + 1e-9);
      expect(full.zoom).toBeGreaterThan(0.9);
      expect(full.zoom).toBeLessThan(1.2);
      expect(half.zoom - 1).toBeCloseTo((full.zoom - 1) / 2, 9);
      if (Math.abs(full.turn) > 0.12) turned++;
      if (Math.hypot(full.dx, full.dy) > 0.06) far++;
    }
    // (The reel's shards are plainly askew: most of ours turn seven degrees or more, and most slide well clear.)
    expect(turned).toBeGreaterThan(100);
    expect(far).toBeGreaterThan(100);
  });
});

// The playtest of 2026-12-26, the third: "this spell creates a crack that looks like an upside christmas tree, it
// should instead look like we're splitting the world into half with a crack". It was a V of sky laid over the picture,
// its two sides sawn in regular steps, each side's teeth its own. Now one crack runs the frame from top to bottom
// through his fists, and the picture's two halves are moved apart along it.
describe('the split (the reel at 8.3 s: one jagged crack down the whole frame, the world in two halves either side)', () => {
  const O = { x: 0.1, y: -0.15 };
  const mid = (y: number, seed: number) => O.x + fissure(y - O.y, seed);
  it('the crack wanders in straight runs that turn sharply, no two alike, and passes between the fists', () => {
    for (const seed of [2, 9.5, 31]) {
      expect(fissure(0, seed)).toBeCloseTo(0, 9);
      let turns = 0, last = 0;
      const slopes = new Set<number>();
      for (let y = -0.35; y < 0.65; y += 0.001) {
        const w = fissure(y, seed);
        expect(Math.abs(w)).toBeLessThan(0.3);
        const s = Math.round((fissure(y + 0.001, seed) - w) * 1e5);
        if (last !== 0 && Math.abs(s - last) > 8) turns++;
        last = s || last;
        slopes.add(Math.round(s / 10));
      }
      // (Across one frame: a dozen turns or more, and many different slants: not a saw's two.)
      expect(turns).toBeGreaterThanOrEqual(10);
      expect(slopes.size).toBeGreaterThanOrEqual(8);
    }
    // Another cast, another crack.
    let differs = 0;
    for (let y = -0.3; y < 0.6; y += 0.01) if (Math.abs(fissure(y, 2) - fissure(y, 9.5)) > 0.01) differs++;
    expect(differs).toBeGreaterThan(40);
  });
  it('is shut until asked for: every point is where it was, on its own side of the line', () => {
    for (let y = -0.5; y <= 0.5; y += 0.05) for (let x = -0.8; x <= 0.8; x += 0.05) {
      const s = splitAt(x, y, O.x, O.y, 0, 2);
      expect(s.side).toBe(x < mid(y, 2) ? -1 : 1);
      expect([s.qx, s.qy]).toEqual([x, y]);
    }
  });
  it('opens upward from his fists: nothing under them, a hair at them, a quarter of the frame across at its top; wider the more it is open', () => {
    expect(splitGap(-0.2, 1)).toBe(0);
    expect(splitGap(0, 1)).toBeLessThan(0.012);
    expect(splitGap(0.65, 1) * 2).toBeGreaterThan(0.25);
    expect(splitGap(0.65, 1) * 2).toBeLessThan(0.8);
    let last = 0;
    for (let y = 0; y < 1; y += 0.01) { const g = splitGap(y, 1); expect(g).toBeGreaterThanOrEqual(last); last = g; }
    expect(splitGap(0.5, 0.5)).toBeLessThan(splitGap(0.5, 1) * 0.6);
    expect(splitGap(0.5, 0)).toBe(0);
  });
  it('the two sides are the halves of one tear: the same line, moved apart (the saw had teeth of its own each side)', () => {
    const edges = (y: number) => {
      let l = NaN, r = NaN, was = -1;
      for (let x = -0.8; x <= 0.8; x += 0.0005) {
        const s = splitAt(x, y, O.x, O.y, 1, 2).side;
        if (was === -1 && s !== -1) l = x;
        if (was !== 1 && s === 1) r = x;
        was = s;
      }
      return [l, r];
    };
    for (let y = 0.0; y <= 0.45; y += 0.03) {
      const [l, r] = edges(y), g = splitGap(y - O.y, 1);
      // As wide as the gap says, and centred on the crack (to within the little the halves are stepped up and down).
      expect(r - l).toBeGreaterThan(2 * g - 0.05);
      expect(r - l).toBeLessThan(2 * g + 0.05);
      expect(Math.abs((l + r) / 2 - mid(y, 2))).toBeLessThan(0.04);
    }
  });
  it('each half is the picture itself moved off, whole: a point in it shows what lay beside it, and at the tear\'s lip what lay on the crack', () => {
    const y = 0.3, g = splitGap(y - O.y, 1);
    const far = splitAt(-0.7, y, O.x, O.y, 1, 2);
    expect(far.side).toBe(-1);
    expect(far.qx - -0.7).toBeCloseTo(g, 6);
    const other = splitAt(0.75, y, O.x, O.y, 1, 2);
    expect(other.side).toBe(1);
    expect(0.75 - other.qx).toBeCloseTo(g, 6);
    // (Stepped: the left half up a little, the right down, so nothing lines up across it.)
    expect(far.qy).toBeLessThan(y);
    expect(other.qy).toBeGreaterThan(y);
    // In the gap: neither half.
    const gap = splitAt(mid(y, 2), y, O.x, O.y, 1, 2);
    expect(gap.side).toBe(0);
    // And `edge` is how far into its half a point is: nothing at the lip, growing inward.
    let x = -0.7, s = splitAt(x, y, O.x, O.y, 1, 2);
    while (splitAt(x + 0.0005, y, O.x, O.y, 1, 2).side === -1) { x += 0.0005; s = splitAt(x, y, O.x, O.y, 1, 2); }
    expect(s.edge).toBeLessThan(0.002);
    expect(far.edge).toBeGreaterThan(0.3);
  });
  it('the shader splits by the same numbers, and its gap falls away with the shards (the world does not close up again)', () => {
    expect(SHATTER_FRAGMENT).toMatch(/float fissure\(/);
    expect(SHATTER_FRAGMENT).toMatch(/float splitGap\(/);
    expect(SHATTER_FRAGMENT).toContain(SHATTER.splitWide.toFixed(2));
    expect(SHATTER_FRAGMENT).not.toMatch(/wedgeHalf|teeth/);
    expect(SHATTER_FRAGMENT).toMatch(/gapKeep[^;]*uFall/);
  });
  // The review of 2026-12-27: the crack's hairline glow squared its distance from the crack with pow(d, 2.0), and d
  // is negative for every pixel left of the crack. GLSL leaves pow undefined for a negative base: a driver that
  // makes it exp2(y * log2(x)) gives NaN, and half the picture goes black for the length of the split.
  it('no pow in the shader takes a base that can be negative', () => {
    const pows = SHATTER_FRAGMENT.match(/pow\(([^;]*)/g) ?? [];
    for (const call of pows) expect(call, call).toMatch(/^pow\((max|abs|clamp|smoothstep)\(/);
  });
});

describe('where the fists are on the screen', () => {
  it('a point in view maps to its place; one behind the camera to the middle', () => {
    expect(screenPoint(0, 0, 0.5)).toEqual([0.5, 0.5]);
    expect(screenPoint(-1, 1, 0.9)).toEqual([0, 1]);
    expect(screenPoint(0.5, -0.5, 0.2)).toEqual([0.75, 0.25]);
    expect(screenPoint(0.7, 0.3, 1.4)).toEqual([0.5, 0.5]);
    expect(screenPoint(NaN, 0.3, 0.4)).toEqual([0.5, 0.5]);
  });
});

describe('the cues spells hold', () => {
  it('none held, or all at rest: nothing to draw', () => {
    const cues = new ShatterCues();
    expect(cues.frame()).toBeNull();
    cues.hold();
    expect(cues.frame()).toBeNull();
  });
  it('the frame shows the strongest of each level, from the points of the cue that asks the most; a finished cue is let go', () => {
    const cues = new ShatterCues();
    const a = cues.hold(), b = cues.hold();
    a.crack = 0.6; a.flash = 0.2; a.a.set(1, 2, 3);
    b.black = 1; b.flash = 0.5; b.a.set(7, 8, 9); b.tint = 0xb45cff;
    const f = cues.frame()!;
    expect(f.levels).toEqual({ crack: 0.6, shard: 0, wedge: 0, lines: 0, flash: 0.5, black: 1, ink: 0, fall: 0 });
    expect(f.lead).toBe(b);
    b.done = true;
    const g = cues.frame()!;
    expect(g.lead).toBe(a);
    expect(g.levels.black).toBe(0);
    a.done = true;
    expect(cues.frame()).toBeNull();
    expect(cues.held).toBe(0);
  });
});

describe('the pass', () => {
  it('costs nothing at rest and carries what it is given when on', () => {
    const p = new ShatterPass();
    expect(p.enabled).toBe(false);
    p.setSize(1600, 900);
    expect((p.uniforms.uRes.value as Vector2).toArray()).toEqual([1600, 900]);
    p.set({ ...REST, crack: 0.5, wedge: 0.25, ink: 0.75, fall: 0.125 }, [0.4, 0.5], [0.6, 0.55], 0xfff0c8, 12, false);
    expect(p.enabled).toBe(true);
    const u = p.uniforms;
    expect([u.uCrack.value, u.uShard.value, u.uWedge.value, u.uLines.value, u.uFlash.value, u.uBlack.value, u.uInk.value, u.uFall.value]).toEqual([0.5, 0, 0.25, 0, 0, 0, 0.75, 0.125]);
    expect((u.uA.value as Vector2).toArray()).toEqual([0.4, 0.5]);
    expect((u.uB.value as Vector2).toArray()).toEqual([0.6, 0.55]);
    expect((u.uFlashColor.value as Color).getHex(NoColorSpace)).toBe(0xfff0c8);
    expect(u.uSeed.value).toBe(12);
    expect(u.uCheap.value).toBe(0);
    p.set({ ...REST, black: 1 }, [0.5, 0.5], [0.5, 0.5], 0xb45cff, 3, true);
    expect(u.uCheap.value).toBe(1);
    p.set(REST, [0.5, 0.5], [0.5, 0.5], 0xb45cff, 3, true);
    expect(p.enabled).toBe(false);
  });
  it('declares every uniform it is given, and its braces and brackets balance', () => {
    const p = new ShatterPass();
    for (const name of ['tDiffuse', 'uRes', 'uA', 'uB', 'uCrack', 'uShard', 'uWedge', 'uLines', 'uFlash', 'uFlashColor', 'uBlack', 'uInk', 'uFall', 'uSeed', 'uCheap']) {
      expect(p.uniforms[name], name).toBeDefined();
      expect(SHATTER_FRAGMENT, name).toMatch(new RegExp(`uniform [^;]*\\b${name}\\b`));
    }
    const count = (ch: string) => SHATTER_FRAGMENT.split(ch).length - 1;
    expect(count('{')).toBe(count('}'));
    expect(count('(')).toBe(count(')'));
    // (Written without a compiler to hand: no bare integers where GLSL ES wants a float.)
    expect(SHATTER_FRAGMENT).not.toMatch(/[^\w.](\d+)\s*\*\s*u[A-Z]/);
    expect(SHATTER_FRAGMENT).not.toMatch(/NaN|undefined|Infinity/);
  });
  it('draws the impact frame (the reel at 8.3 s: the picture as white line art on the dark) from the frame\'s own edges', () => {
    // (Two taps beside the pixel: the difference in brightness is the line.)
    expect(SHATTER_FRAGMENT).toMatch(/uInk > 0\.001/);
    expect(SHATTER_FRAGMENT).toMatch(/float lineArt\(/);
  });
});

// The review of 2026-12-26: the tail after the blast ends by dropping the cue, so every shard must be gone by then
// (`fall` 1), or the last of them pop out of the frame at once. Nothing held the shader's numbers to that.
describe('shardFall: the shards drop out of the frame after the blast', () => {
  it('nothing has gone before the fall starts, everything by its end', () => {
    for (const r of [0, 0.25, 0.5, 0.75, 1]) {
      expect(shardFall(0, r).keep).toBe(1);
      expect(shardFall(1, r).keep).toBe(0);
    }
  });
  it('they go one after another: past half way some are gone and some whole, and none comes back', () => {
    expect(shardFall(0.6, 0).keep).toBeLessThan(0.5);
    expect(shardFall(0.6, 1).keep).toBeGreaterThan(0.5);
    for (const r of [0, 0.5, 1]) {
      let last = 1;
      for (let f = 0; f <= 1.0001; f += 0.05) { const k = shardFall(Math.min(1, f), r).keep; expect(k).toBeLessThanOrEqual(last + 1e-9); last = k; }
    }
  });
  it('the shader falls by the same numbers', () => {
    const src = new ShatterPass().material.fragmentShader;
    expect(src).toContain(`uFall * ${SHATTER.fallRate.toFixed(1)}`);
    expect(src).toContain(`* ${SHATTER.fallLag.toFixed(1)}, 0.0, 1.0)`);
    expect(src).toContain(`smoothstep(${SHATTER.fallOut.toFixed(2)}, 1.0, mine)`);
  });
});
