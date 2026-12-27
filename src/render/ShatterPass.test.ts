import { describe, expect, it } from 'vitest';
import { NoColorSpace, Vector2, type Color } from 'three';
import { SHATTER, SHATTER_FRAGMENT, ShatterCues, ShatterPass, screenPoint, shardCell, shardShift, shatterCue, shatterOn, fissure, splitGap, splitAt, shardFall, breakReach, shardNear, shardCells } from './ShatterPass';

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
  // The fourth look, 2026-12-27: with the break kept to his fists the rest of the frame is whole, and a bar of starry
  // night showed along its top edge, right of the tear, for as long as the world was split: the right half is stepped
  // down, so its top rows asked for the picture above the frame, which is the night.
  it('no half asks for the picture past the frame\'s top or foot: the step eases out towards them', () => {
    for (const lift of [0, 0.12]) for (const open of [0.3, 0.6, 1]) for (const seed of [2, 9, 31]) {
      for (let y = -0.5; y <= 0.5; y += 0.0025) for (let x = -0.85; x <= 0.85; x += 0.05) {
        const s = splitAt(x, y, O.x, O.y, open, seed, lift);
        if (s.side === 0) continue;
        expect(s.qy, `${x} ${y} open ${open}`).toBeLessThanOrEqual(0.5);
        expect(s.qy, `${x} ${y} open ${open}`).toBeGreaterThanOrEqual(-0.5);
      }
      // Still stepped where it shows, half way up: the left half up, the right half down.
      expect(splitAt(-0.7, 0.25, O.x, O.y, open, seed, lift).qy).toBeLessThan(0.25);
      expect(splitAt(0.75, 0.25, O.x, O.y, open, seed, lift).qy).toBeGreaterThan(0.25);
    }
    // And the shader eases it by the same number.
    expect(SHATTER_FRAGMENT).toMatch(new RegExp(`float v = [^;]*smoothstep\\(${String(0.5 - SHATTER.splitStepEase).replace('.', '\\.')}, 0\\.5, abs\\(p\\.y\\)`));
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

// The playtest of 2026-12-27: "this spell cracks the entire screen, but instead it should crack just near the area
// where the spell is cast". Every shard of the frame slid and turned, corner to corner, the ground at his feet too.
describe('the frame breaks where the spell is cast, not all over the screen', () => {
  it('reaches a few metres of the world round his fists: less of the frame the farther off it is seen, and never all of it', () => {
    const near = breakReach(6, 44), far = breakReach(30, 44);
    expect(near).toBeGreaterThan(far);
    expect(near).toBeLessThanOrEqual(SHATTER.reachMax);
    expect(far).toBeGreaterThanOrEqual(SHATTER.reachMin);
    // (The frame is half its height up from its middle and 0.89 across: the most it reaches leaves the sides whole.)
    expect(SHATTER.reachMax).toBeLessThan(0.6);
    // The same metres through a wider lens take less of the frame.
    expect(breakReach(12, 70)).toBeLessThan(breakReach(12, 40));
    expect(breakReach(12, 40)).toBeCloseTo(SHATTER.reachM / (2 * 12 * Math.tan((20 * Math.PI) / 180)), 9);
    // (Seen from nowhere, or through no lens: the most it may be, never a number that is none.)
    for (const [d, f] of [[0, 44], [NaN, 44], [6, 0], [6, NaN], [-3, 44]]) expect(breakReach(d, f), `${d} ${f}`).toBe(SHATTER.reachMax);
  });
  it('a shard by the blow breaks whole and one past the reach lies still, with a soft edge between', () => {
    expect(shardNear(0.05, 0.1, 0, 0, 0.5)).toBe(1);
    expect(shardNear(0.6, 0.1, 0, 0, 0.5)).toBe(0);
    expect(shardNear(-0.7, 0.4, 0, 0, 0.5)).toBe(0);
    let last = 1;
    for (let d = 0; d <= 0.7; d += 0.01) { const k = shardNear(0.1 + d, -0.2, 0.1, -0.2, 0.5); expect(k).toBeLessThanOrEqual(last + 1e-12); expect(k).toBeGreaterThanOrEqual(0); last = k; }
    const mid = shardNear(0.1 + 0.5 * (SHATTER.reachSoft + 1) / 2, -0.2, 0.1, -0.2, 0.5);
    expect(mid).toBeGreaterThan(0.2);
    expect(mid).toBeLessThan(0.8);
  });
  it('reaches less far down under his fists than up: he and the ground at his feet stay whole, as in the reel', () => {
    expect(shardNear(0, 0.3, 0, 0, 0.5)).toBe(1);
    expect(shardNear(0, -0.3, 0, 0, 0.5)).toBe(0);
    expect(SHATTER.reachDown).toBeGreaterThan(1.5);
  });
  it('seen from behind his shoulder the corners of the frame are whole: no shard there is moved at all', () => {
    for (const seed of [1, 5, 23.5]) for (const [x, y] of [[-0.86, -0.48], [0.86, -0.48], [-0.86, 0.48], [0.86, 0.48], [-0.88, -0.2], [0.88, -0.2]]) {
      const c = shardCell(x, y, seed, SHATTER.cells);
      const near = shardNear(c.sx, c.sy, 0, -0.1, SHATTER.reachMax);
      expect(near, `${x} ${y}`).toBe(0);
      expect(shardShift(c.cx, c.cy, c.sx, c.sy, 0, -0.1, seed, 1 * near)).toEqual({ dx: 0, dy: 0, turn: 0, zoom: 1 });
    }
  });
  it('the pass is told the reach, and the shader breaks by the same numbers', () => {
    const p = new ShatterPass();
    expect(SHATTER_FRAGMENT).toMatch(/uniform [^;]*\buReach\b/);
    expect(p.uniforms.uReach.value).toBe(SHATTER.reachMax);
    p.set({ ...REST, shard: 1 }, [0.5, 0.4], [0.5, 0.4], 0xffffff, 1, false, 0.31);
    expect(p.uniforms.uReach.value).toBe(0.31);
    // (Not told: the most it may be.)
    p.set({ ...REST, shard: 1 }, [0.5, 0.4], [0.5, 0.4], 0xffffff, 1, false);
    expect(p.uniforms.uReach.value).toBe(SHATTER.reachMax);
    expect(SHATTER_FRAGMENT).toContain(`smoothstep(uReach * ${SHATTER.reachSoft}, uReach, `);
    expect(SHATTER_FRAGMENT).toContain(`d.y * ${SHATTER.reachDown.toFixed(1)}`);
    // A shard's slide, turn, swell, gap and lit lip all go by its own share of the break, none by the whole frame's.
    const open = 'if (uShard > 0.001) {';
    const shards = SHATTER_FRAGMENT.slice(SHATTER_FRAGMENT.indexOf(open) + open.length, SHATTER_FRAGMENT.indexOf('} else if (uWedge > 0.001 && uFall > 0.001)'));
    expect(shards).toMatch(/float am = uShard \* nearBlow\(site, o\)/);
    expect(shards.replace(/float am = uShard \* nearBlow\(site, o\);/, '')).not.toMatch(/uShard/);
  });
  // The review of 2026-12-27: a shard's slide, turn, gap and lip went by its own share of the break, but the fall
  // after the blast did not: every shard of the frame wore away from its edges, tinted blue with a lit rim, so for
  // most of a second the whole screen was a mosaic again, corner to corner.
  it('after the blast a shard that never broke has no edges to wear from: it gives way whole, as the halves do with no shards', () => {
    // One that broke goes in its own time, by its own number, and wears; one that did not goes with the frame.
    for (const f of [0.2, 0.4, 0.6, 0.8]) {
      const first = shardFall(f, 0, 0), last = shardFall(f, 1, 0);
      expect(first.keep).toBe(last.keep);
      expect(first.wear).toBe(0);
      expect(last.wear).toBe(0);
      expect(shardFall(f, 0.3)).toEqual(shardFall(f, 0.3, 1));
    }
    expect(shardFall(0.6, 0).wear).toBeGreaterThan(0.5);
    expect(shardFall(0.6, 0).keep).not.toBe(shardFall(0.6, 1).keep);
    // Whole until the frame starts to give way, gone by its end, and never back.
    expect(shardFall(0.08, 0.5, 0).keep).toBe(1);
    expect(shardFall(0.4, 0.5, 0).keep).toBeCloseTo(0.5, 9);
    expect(shardFall(1, 0.5, 0).keep).toBe(0);
    let last = 1;
    for (let f = 0; f <= 1.0001; f += 0.05) { const k = shardFall(Math.min(1, f), 0.5, 0).keep; expect(k).toBeLessThanOrEqual(last + 1e-9); last = k; }
    // The shader: the same, by the shard's own share of the break (`live`).
    const open = 'if (uShard > 0.001) {';
    const shards = SHATTER_FRAGMENT.slice(SHATTER_FRAGMENT.indexOf(open) + open.length, SHATTER_FRAGMENT.indexOf('} else if (uWedge > 0.001 && uFall > 0.001)'));
    expect(shards).toContain('keep = mix(1.0 - smoothstep(0.1, 0.7, uFall), ');
    expect(shards).toMatch(/keep = mix\([^;]*, live\);/);
    expect(shards).toContain('mine * 0.6 * live');
    expect(shards).toContain('* 0.35 * keep * live');
  });
  // (The same review: a shard past the reach has no gap at all, and smoothstep between two edges alike is undefined
  // in GLSL: black or garbage over the far frame on a driver that makes a NaN of it.)
  it('no shard\'s gap is nothing: the night between two shards is never asked for between two edges alike', () => {
    expect(SHATTER_FRAGMENT).toContain(`float gap = max(${SHATTER.gap} * am, 0.00001);`);
  });
  // (And: the reel's frame is 9:16. Half its height reaches from its middle past both its sides, and a shard of a
  // wide frame is two thirds of its width: the whole reel broke, side to side and most of the way up.)
  it('in a frame taller than it is wide (the reel) the break goes by its width: its top and its foot stay whole', () => {
    const tall = 9 / 16, wide = 16 / 9;
    // A wide frame: as it was.
    expect(breakReach(3, 44, wide)).toBe(breakReach(3, 44));
    expect(breakReach(30, 44, wide)).toBe(breakReach(30, 44));
    expect(shardCells(wide)).toBe(SHATTER.cells);
    expect(shardCells(wide, true)).toBe(SHATTER.cheapCells);
    expect(shardCells(1)).toBe(SHATTER.cells);
    // A tall one: never past its sides from its middle (they are aspect / 2 frame heights off) ...
    expect(breakReach(3, 44, tall)).toBeCloseTo(SHATTER.reachMax * tall, 9);
    expect(breakReach(3, 44, tall)).toBeLessThanOrEqual(tall / 2 + 1e-9);
    expect(breakReach(300, 44, tall)).toBeLessThanOrEqual(breakReach(3, 44, tall));
    // ... and as many shards across its width as a wide frame has up its height.
    expect(shardCells(tall) * tall).toBeCloseTo(SHATTER.cells, 9);
    expect(shardCells(tall, true) * tall).toBeCloseTo(SHATTER.cheapCells, 9);
    for (const a of [0, NaN, -1]) expect(shardCells(a), `${a}`).toBe(SHATTER.cells);
    // His fists a little under its middle: no shard along its top or its foot is moved.
    for (const seed of [1, 5, 23.5]) for (const [x, y] of [[-0.27, 0.46], [0, 0.46], [0.27, 0.46], [-0.27, -0.46], [0, -0.46], [0.27, -0.46]]) {
      const c = shardCell(x, y, seed, shardCells(tall));
      expect(shardNear(c.sx, c.sy, 0, -0.05, breakReach(3, 44, tall)), `${x} ${y}`).toBe(0);
    }
    expect(SHATTER_FRAGMENT).toContain('* max(1.0, 1.0 / asp)');
  });
  it('the cracks struck out of his fists stop within the break too', () => {
    expect(SHATTER.crackOf).toBeGreaterThan(1);
    expect((0.35 + 0.75) * SHATTER.crackOf * SHATTER.reachMax).toBeLessThan(0.8);
    expect(SHATTER_FRAGMENT).toContain(`uReach * ${SHATTER.crackOf}`);
  });
});
