import { describe, expect, it } from 'vitest';
import { ShaderMaterial } from 'three';
import { LAVA_LOOK, SHORE, lavaColor, lavaSea, lavaShore, shoreAt, shoreFootprints, shoreHeight, shoreLine, shoreReach } from './Lava';

// The playtest of 2026-12-27, the fifth look, the Star Sea: "the lava looks more like fire, and the lava should also
// go to the end of the shot so you can't see it breaking". It was sheets of yellow streaks hung off the land's edge,
// ending in mid-air. Lava is rock: a dark crust with the fire only in its cracks, and here a sea of it.
describe('lava is a dark crust with the fire in its cracks, not a flame', () => {
  const top = (c: number[]) => Math.max(...c);
  it('cold, it is nearly black stone; hot, a red-orange that blooms; never white, never a channel past what bloom can hold', () => {
    expect(top(lavaColor(0))).toBeLessThan(0.1);
    const hot = lavaColor(1);
    expect(hot[0]).toBeGreaterThan(1.2);
    expect(hot[0]).toBeLessThanOrEqual(1.6);
    // (A deep orange: the yellow-white of the first build read as fire again.)
    expect(hot[1]).toBeLessThan(hot[0] * 0.3);
    expect(hot[2]).toBeLessThan(hot[1] * 0.5);
  });
  it('red before it is orange: a crack\'s edge is deep red, its middle orange', () => {
    const edge = lavaColor(0.45), mid = lavaColor(0.8);
    expect(edge[1]).toBeLessThan(edge[0] * 0.35);
    expect(mid[1] / mid[0]).toBeGreaterThan(edge[1] / edge[0]);
    for (const c of [edge, mid]) { expect(c[0]).toBeGreaterThan(c[1]); expect(c[1]).toBeGreaterThan(c[2]); }
  });
  it('brighter the hotter, all the way', () => {
    let last = -1;
    for (let h = 0; h <= 1.0001; h += 0.05) { const l = top(lavaColor(h)); expect(l).toBeGreaterThanOrEqual(last); last = l; }
  });
  it('most of a field is crust: nothing glows under the least heat', () => {
    expect(lavaColor(LAVA_LOOK.from)).toEqual(lavaColor(0));
    expect(LAVA_LOOK.from).toBeGreaterThanOrEqual(0.1);
  });
});

describe('the sea and its shore', () => {
  it('a sea: one disc at its level, in the scene\'s fog, moving with the game\'s clock, glowing at the land it lies against', () => {
    const sea = lavaSea(1000, -900, 560, -0.5, [{ x: 1000, z: -900, hw: 38, hd: 75 }]);
    expect(sea.position.y).toBeCloseTo(-0.5, 6);
    expect(sea.position.x).toBe(1000);
    expect(sea.position.z).toBe(-900);
    const m = sea.material as ShaderMaterial;
    expect(m.fog).toBe(true);
    expect(m.uniforms.uTime).toBeDefined();
    // (The land's rectangle as its bounds: x0, x1, z0, z1.)
    expect(m.uniforms.uLandA.value.toArray()).toEqual([962, 1038, -975, -825]);
    sea.geometry.computeBoundingSphere();
    expect(sea.geometry.boundingSphere!.radius).toBeCloseTo(560, 0);
  });
  // "the floor looks like it's got edges ... it should at least not look like there are edges": a land in lava has a
  // shore of cooled rock that runs out a different way at every step, so no straight line shows where the land stops.
  const land = [1000, -900, 38, 75, 0, 0.5] as const;
  it('a shore: a bank from just under the land\'s floor down to a shelf of cooled crust, which goes under the lava', () => {
    const shore = lavaShore(...land);
    shore.geometry.computeBoundingBox();
    const b = shore.geometry.boundingBox!;
    expect(shore.position.y + b.max.y).toBeLessThan(0.012);
    expect(shore.position.y + b.max.y).toBeGreaterThan(-0.05);
    expect(shore.position.y + b.min.y).toBeLessThan(-0.5 - 0.3);
    // (Round the whole land, out past where it goes under.)
    for (const [lo, hi, half] of [[b.min.x, b.max.x, 38], [b.min.z, b.max.z, 75]]) {
      for (const out of [-lo - half, hi - half]) { expect(out).toBeGreaterThan(SHORE.line[0]); expect(out).toBeLessThanOrEqual(SHORE.line[1] + SHORE.past); }
    }
    // Its first row is the land's own edge.
    const pos = shore.geometry.getAttribute('position');
    const rows = SHORE.shelf + 3;
    expect(pos.count % rows).toBe(0);
    for (let i = 0; i < pos.count; i += rows) expect(Math.max(Math.abs(pos.getX(i)) - 38, Math.abs(pos.getZ(i)) - 75)).toBeCloseTo(0, 4);
  });
  it('the shelf is over the lava right out to its line, and under it past that', () => {
    for (let s = 0; s < 452; s += 3.7) {
      const line = shoreLine(s, 452);
      expect(shoreHeight(0, s, 0.5, line)).toBeCloseTo(-0.02, 6);
      expect(shoreHeight(SHORE.bank, s, 0.5, line)).toBeCloseTo(-0.5 + SHORE.lip, 6);
      for (const k of [0.3, 0.6, 0.9]) { const h = shoreHeight(SHORE.bank + (line - SHORE.bank) * k, s, 0.5, line); expect(h).toBeGreaterThan(-0.5); expect(h).toBeLessThan(-0.5 + SHORE.lip + SHORE.bump + 1e-6); }
      expect(shoreHeight(line, s, 0.5, line)).toBeCloseTo(-0.5, 6);
      expect(shoreHeight(line + SHORE.past, s, 0.5, line)).toBeLessThan(-0.5 - 0.3);
    }
  });
  it('the shoreline is never straight: nearer here and farther there, in coves and points, all the way round', () => {
    const line = Array.from({ length: 452 }, (_, s) => shoreLine(s, 452));
    expect(Math.min(...line)).toBeGreaterThanOrEqual(SHORE.line[0]);
    expect(Math.max(...line)).toBeLessThanOrEqual(SHORE.line[1]);
    // In any 20 m of shore it moves in and out by more than a metre; over the whole of it, by most of its range.
    for (let s = 0; s + 20 <= line.length; s += 5) {
      const part = line.slice(s, s + 20);
      expect(Math.max(...part) - Math.min(...part), `at ${s}`).toBeGreaterThan(1);
    }
    expect(Math.max(...line) - Math.min(...line)).toBeGreaterThan((SHORE.line[1] - SHORE.line[0]) * 0.7);
    // And it meets itself where the walk round the land ends (no step in the shore at that corner).
    expect(shoreLine(452, 452)).toBeCloseTo(shoreLine(0, 452), 6);
    expect(shoreLine(128, 128)).toBeCloseTo(shoreLine(0, 128), 6);
  });
  // The user's standing rule: nothing to walk through. What looks like rock is rock.
  it('the shelf is rock to stand on: solid a step under the land, and nearly all of what is drawn', () => {
    const feet = shoreFootprints(...land);
    expect(feet.length).toBeGreaterThan(300);
    const top = -0.5 + SHORE.lip / 2;
    let area = 0;
    for (const f of feet) {
      expect(f.top).toBeCloseTo(top, 6);
      // (A step the hero walks up: under CharacterController's stepHeight.)
      expect(0 - f.top).toBeLessThan(0.5);
      area += f.hw * f.hd * 4;
    }
    // The shelf's own area: its line along the four sides, and a quarter-round at each corner.
    let shelf = 0;
    for (let s = 0; s < 452; s += 0.25) shelf += shoreLine(s, 452) * 0.25;
    for (const s of [0, 76, 226, 302]) shelf += Math.PI * shoreLine(s, 452) ** 2 / 4;
    expect(area / shelf).toBeGreaterThan(0.85);
    expect(area / shelf).toBeLessThanOrEqual(1);
  });
  // The review of 2026-12-28: by a river's mouth 5 m of drawn shelf had no ground (a box took the least line of its
  // 2.6 m, and none at all where that was under the bank), and a corner's disc held the hero up on open lava 2 m past
  // the rock of the sides beside it. The ground is the drawn rock, column for column.
  const lands: Array<[string, readonly [number, number, number, number, number, number], Array<{ x: number; z: number; r: number }>]> = [
    ['the street, its river\'s mouth open', land, [{ x: 1004.3, z: -825, r: 5 }]],
    ['the landing', [996, -1061, 18, 14, 0, 0.5], []],
  ];
  const within = (f: ReturnType<typeof shoreFootprints>[number], px: number, pz: number): boolean => Math.abs(px - f.x) <= f.hw + 1e-6 && Math.abs(pz - f.z) <= f.hd + 1e-6;
  // (Points of the shore: `out` m from the land's edge, along each side and round each corner.)
  const round = (x: number, z: number, hw: number, hd: number, each: (px: number, pz: number, nx: number, nz: number) => void): void => {
    for (let a = -hw; a <= hw; a += 0.31) { each(x + a, z - hd, 0, -1); each(x + a, z + hd, 0, 1); }
    for (let a = -hd; a <= hd; a += 0.31) { each(x - hw, z + a, -1, 0); each(x + hw, z + a, 1, 0); }
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (let d = 5; d <= 85; d += 5) each(x + sx * hw, z + sz * hd, sx * Math.cos(d * Math.PI / 180), sz * Math.sin(d * Math.PI / 180));
  };
  for (const [name, l, gaps] of lands) {
    it(`${name}: no ground past the drawn rock (nobody stands on the lava)`, () => {
      const [x, z, hw, hd] = l, reach = shoreReach(x, z, hw, hd, gaps);
      for (const f of shoreFootprints(...l, gaps)) {
        // (Every one a box, its sides along the land's: over the shelf at its four corners, it is over it throughout,
        // the shelf's line straight between two columns and round at a corner.)
        expect(f.kind).toBe('box');
        for (const [px, pz] of [[f.x - f.hw, f.z - f.hd], [f.x + f.hw, f.z - f.hd], [f.x + f.hw, f.z + f.hd], [f.x - f.hw, f.z + f.hd]]) {
          expect(shoreAt(px - x, pz - z, hw, hd).out, `${px.toFixed(2)},${pz.toFixed(2)}`).toBeLessThanOrEqual(reach(px, pz) + 1e-6);
        }
      }
    });
    it(`${name}: the drawn shelf is ground all over, to within a stride of where it goes under`, () => {
      const [x, z, hw, hd] = l, reach = shoreReach(x, z, hw, hd, gaps), feet = shoreFootprints(...l, gaps);
      let n = 0;
      round(x, z, hw, hd, (px, pz, nx, nz) => {
        for (let out = SHORE.bank + 0.05; ; out += 0.4) {
          const qx = px + nx * out, qz = pz + nz * out;
          if (out > reach(qx, qz) - SHORE.margin - 0.75) break;
          n++;
          expect(feet.some((f) => within(f, qx, qz)), `${qx.toFixed(2)},${qz.toFixed(2)} (${out.toFixed(2)} m out of ${reach(qx, qz).toFixed(2)})`).toBe(true);
        }
      });
      expect(n).toBeGreaterThan(2000);
    });
  }
  it('the ground is read off the drawn rock: the mesh\'s own columns, straight between them', () => {
    const gaps = [{ x: 1004.3, z: -825, r: 5 }];
    const shore = lavaShore(...land, gaps), reach = shoreReach(1000, -900, 38, 75, gaps);
    const pos = shore.geometry.getAttribute('position'), rows = SHORE.shelf + 3;
    for (let i = 0; i < pos.count; i += rows) {
      // (Each column's row at the lava's line, against the reach asked a little short of it.)
      const j = i + SHORE.shelf + 1, ex = pos.getX(i), ez = pos.getZ(i), lx = pos.getX(j), lz = pos.getZ(j);
      const line = Math.hypot(lx - ex, lz - ez);
      expect(reach(1000 + ex + (lx - ex) * 0.999, -900 + ez + (lz - ez) * 0.999), `column ${i / rows}`).toBeCloseTo(line, 3);
    }
  });
  it('at a river\'s mouth there is only the bank: the water falls into lava, not onto rock, and no shelf stands there', () => {
    const gap = [{ x: 1006, z: -825, r: 5 }];
    const open = lavaShore(...land), cut = lavaShore(...land, gap);
    const out = (m: typeof open, x: number): number => {
      const pos = m.geometry.getAttribute('position');
      let far = 0;
      // (The row at the lava's line: one short of the last.)
      for (let i = SHORE.shelf + 1; i < pos.count; i += SHORE.shelf + 3) if (Math.abs(pos.getX(i) - x) < 1.5 && pos.getZ(i) > 74.9) far = Math.max(far, pos.getZ(i) - 75);
      return far;
    };
    expect(out(open, 6)).toBeGreaterThan(SHORE.line[0] - 1e-6);
    expect(out(cut, 6)).toBeLessThan(0.6);
    // (And untouched away from it.)
    expect(out(cut, -25)).toBeCloseTo(out(open, -25), 6);
    for (const f of shoreFootprints(...land, gap)) if (f.z > -826) expect(Math.abs(f.x - 1006) - f.hw, `${f.x}`).toBeGreaterThan(2);
  });
});
