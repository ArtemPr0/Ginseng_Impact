import { describe, expect, it } from 'vitest';
import { CAP, FUNGUS, FungusWalk, capAxis, capNeck, fungusCap, fungusLayout, fungusStalk, type FungusKeys } from './MushroomRise';
import { CONTROLLER } from './CharacterController';

const flat = (_x: number, _z: number) => 0;
const none: FungusKeys = { up: false, down: false, letGo: false };
const up: FungusKeys = { up: true, down: false, letGo: false };
const down: FungusKeys = { up: false, down: true, letGo: false };

/**
 * Wren on what grows under her: `vx` walks her along x; she stands on the slice under her (the controller does it
 * through the colliders). Steps `seconds` at 60 Hz.
 */
function run(w: FungusWalk, seconds: number, keys: FungusKeys, me: { x: number; y: number; z: number }, vx = 0, ground = flat, trace?: number[]) {
  for (let t = 0; t < seconds; t += 1 / 60) {
    const on = me.y <= ground(me.x, me.z) + 0.01;
    w.update(1 / 60, keys, me, on, ground);
    me.x += vx / 60;
    // Walking, she stands on its top (main.ts pins her to the level); after, on whatever is under her.
    let g = ground(me.x, me.z);
    for (const s of w.slices) if (Math.hypot(me.x - s.x, me.z - s.z) < s.collider.r) g = Math.max(g, s.collider.top);
    me.y = w.walking ? w.level : g;
    trace?.push(me.y);
  }
}

/** A walk already started and `h` metres up. */
function started(h = 0): { w: FungusWalk; me: { x: number; y: number; z: number } } {
  const w = new FungusWalk();
  const me = { x: 0, y: 0, z: 0 };
  run(w, FUNGUS.hold + 0.05, up, me);
  if (h > 0) { let n = 0; while (w.level < h && n++ < 600) run(w, 1 / 60, up, me); }
  return { w, me };
}

describe('Wren\'s fungus walk (playtest 2026-11-18, second round: she steers it, a wall of tiny mushrooms grows under her)', () => {
  it('Space held on the ground starts it; a tap does not (that is her jump)', () => {
    const w = new FungusWalk();
    const me = { x: 0, y: 0, z: 0 };
    run(w, 0.1, up, me);
    run(w, 0.1, none, me);
    expect(w.walking).toBe(false);
    run(w, FUNGUS.hold + 0.05, up, me);
    expect(w.walking).toBe(true);
  });

  it('she controls the climb: a short press is a small step up, a long hold climbs fast', () => {
    const { w, me } = started();
    const l0 = w.level;
    run(w, 0.1, up, me);
    expect(w.level - l0).toBeLessThan(0.5);
    run(w, 0.1, none, me);
    const l1 = w.level;
    run(w, 1.5, up, me);
    expect(w.level - l1).toBeGreaterThan(6);
  });

  it('let go of Space: she keeps her height and runs on along the top of the wall it grows', () => {
    const { w, me } = started(6);
    const h = w.level;
    const trace: number[] = [];
    run(w, 2, none, me, 9, flat, trace);
    expect(w.level).toBeCloseTo(h, 5);
    expect(Math.min(...trace.slice(5))).toBeGreaterThan(h - 0.05);
    expect(me.x).toBeGreaterThan(15);
  });

  it('the wall runs unbroken along her path, from the ground to her feet', () => {
    const { w, me } = started(5);
    run(w, 1.5, none, me, 9, (x) => x * 0.1);
    const path = w.slices.filter((s) => s.x > 1).sort((a, b) => a.x - b.x);
    expect(path.length).toBeGreaterThan(10);
    for (let i = 1; i < path.length; i++) expect(Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z)).toBeLessThanOrEqual(FUNGUS.spacing + 1e-6);
    for (const s of path) { expect(s.ground).toBeCloseTo(s.x * 0.1, 5); expect(s.top).toBeCloseTo(w.level, 1); }
  });

  it('high up it is a branch a few metres deep, not a wall down to the ground (playtest 2026-11-18, third round): its collider has an underside you walk under', () => {
    const { w, me } = started(12);
    run(w, 1, none, me, 9);
    const s = w.slices[w.slices.length - 1];
    expect(s.top - s.ground).toBeGreaterThan(10);
    const c = s.collider as { bottom?: number; top: number };
    expect(c.bottom).toBeDefined();
    expect(c.top - c.bottom!).toBeLessThanOrEqual(FUNGUS.depth + 1e-6);
    expect(c.top - c.bottom!).toBeGreaterThan(1.5);
    // Low down it still stands on the ground (no gap under a step she climbs).
    const low = started(1.5);
    run(low.w, 0.3, none, low.me, 9);
    const l = low.w.slices[low.w.slices.length - 1].collider as { bottom?: number };
    expect(l.bottom).toBeUndefined();
  });

  it('C takes her down a ramp; reaching the ground ends it', () => {
    const { w, me } = started(4);
    const trace: number[] = [];
    run(w, 0.5, down, me, 6, flat, trace);
    expect(w.level).toBeLessThan(4);
    for (let i = 1; i < trace.length; i++) expect(trace[i] - trace[i - 1]).toBeLessThan(0.3);
    run(w, 3, down, me, 6);
    expect(w.walking).toBe(false);
  });

  it('X lets go: nothing more grows under her', () => {
    const { w, me } = started(3);
    run(w, 1 / 60, { ...none, letGo: true }, me);
    expect(w.walking).toBe(false);
    const n = w.slices.length;
    run(w, 0.5, up, me, 8);
    expect(w.slices.length).toBe(n);
  });

  it('it climbs no higher than FUNGUS.height over the ground, and does not last for ever', () => {
    const { w, me } = started();
    run(w, 6, up, me);
    expect(w.level).toBeLessThanOrEqual(FUNGUS.height + 1e-6);
    expect(w.level).toBeGreaterThan(15);
    run(w, FUNGUS.walk + 1, none, me, 3);
    expect(w.walking).toBe(false);
  });

  it('she runs faster than her sprint on it', () => {
    const { w } = started(2);
    expect(w.walking).toBe(true);
    expect(CONTROLLER.walkSpeed * FUNGUS.run).toBeGreaterThan(CONTROLLER.sprintSpeed);
  });

  it('a long walk keeps at most FUNGUS.maxSlices standing (the oldest shrink away early)', () => {
    const { w, me } = started(8);
    run(w, 10, none, me, 9);
    expect(w.slices.filter((s) => s.t < FUNGUS.life).length).toBeLessThanOrEqual(FUNGUS.maxSlices);
  });

  it('the wall is solid while it stands, then shrinks away and is gone (colliders and all)', () => {
    const w = new FungusWalk();
    const live = new Set<object>();
    w.onAdd = (c) => live.add(c);
    w.onRemove = (c) => live.delete(c);
    const me = { x: 0, y: 0, z: 0 };
    run(w, FUNGUS.hold + 0.5, up, me);
    run(w, 1 / 60, { ...none, letGo: true }, me);
    expect(live.size).toBeGreaterThan(0);
    expect(live.size).toBe(w.slices.length);
    run(w, FUNGUS.life + FUNGUS.fade + 0.2, none, me);
    expect(w.slices.length).toBe(0);
    expect(live.size).toBe(0);
  });
});

describe('fungusLayout: one slice of the wall is many tiny mushrooms grown on top of each other, every which way', () => {
  const slice = { x: 3, z: -2, ground: 1, top: 9, dx: 1, dz: 0, seed: 7 };
  const f = fungusLayout(slice);
  it('tiny ones, filling the branch from its underside to her feet without gaps; never down to ground far below', () => {
    expect(f.length).toBeGreaterThan(20);
    for (const m of f) expect(m.r).toBeLessThan(1);
    const ys = f.map((m) => m.y).sort((a, b) => a - b);
    expect(ys[0]).toBeGreaterThan(slice.top - FUNGUS.depth - 0.6);
    expect(ys[0]).toBeLessThan(slice.top - FUNGUS.depth * 0.6);
    // Low over the ground it reaches the ground.
    const low = fungusLayout({ ...slice, top: slice.ground + 1.6 }).map((m) => m.y);
    expect(Math.min(...low)).toBeLessThan(slice.ground + 0.5);
    expect(ys[ys.length - 1]).toBeGreaterThan(slice.top - 0.4);
    for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeLessThan(0.8);
  });
  it('smallest near her feet, a cluster of near-upright caps on top to stand on', () => {
    const top = f.filter((m) => m.y > slice.top - 0.4);
    expect(top.length).toBeGreaterThanOrEqual(3);
    for (const m of top) expect(m.tilt).toBeLessThan(0.5);
    const avg = (a: typeof f) => a.reduce((t, m) => t + m.r, 0) / a.length;
    expect(avg(f.filter((m) => m.y > slice.top - 0.8))).toBeLessThan(avg(f.filter((m) => m.y < slice.top - 1.6)));
  });
  it('facing different ways, sticking out of the wall at different angles, scattered (not a neat wall)', () => {
    const sd = (a: number[]) => { const m = a.reduce((t, v) => t + v, 0) / a.length; return Math.sqrt(a.reduce((t, v) => t + (v - m) ** 2, 0) / a.length); };
    expect(sd(f.map((m) => m.yaw))).toBeGreaterThan(1);
    expect(sd(f.map((m) => m.tilt))).toBeGreaterThan(0.25);
    expect(sd(f.map((m) => m.z - slice.z))).toBeGreaterThan(0.15);
    for (const m of f) expect(Math.hypot(m.x - slice.x, m.z - slice.z)).toBeLessThan(1.4);
  });
  it('dense and thick enough to look like it holds her (playtest 2026-11-18, third round: "too big gaps"): from behind and from the side its caps cover the wall', () => {
    // Each drawn mushroom covers about r either side of its foot and from its foot up to its cap (1.6 r h tall).
    const covered = (u: (m: typeof f[0]) => number, lo: number, hi: number) => {
      let hit = 0, all = 0;
      for (let y = slice.top - FUNGUS.depth * 0.6; y < slice.top - 0.2; y += 0.1) for (let w = lo; w <= hi; w += 0.05) {
        all++;
        if (f.some((m) => Math.abs(u(m) - w) < m.r * 0.9 && y >= m.y - 0.05 && y <= m.y + 1.6 * m.r * m.h)) hit++;
      }
      return hit / all;
    };
    const lat = (m: typeof f[0]) => (m.z - slice.z) * slice.dx - (m.x - slice.x) * slice.dz;
    const along = (m: typeof f[0]) => (m.x - slice.x) * slice.dx + (m.z - slice.z) * slice.dz;
    const mid = f.reduce((t, m) => t + lat(m), 0) / f.length;
    expect(covered(lat, mid - 0.3, mid + 0.3)).toBeGreaterThan(0.9);
    // (Side on: one slice spans its share of the path, 0.4 m.)
    expect(covered(along, -0.2, 0.2)).toBeGreaterThan(0.9);
    const avg = f.reduce((t, m) => t + m.r, 0) / f.length;
    expect(avg).toBeGreaterThan(0.2);
  });
  it('the same slice always grows the same way (no flicker when redrawn)', () => {
    expect(fungusLayout(slice)).toEqual(f);
  });
});

describe('one big mushroom growing where she steers it, a fungus of smaller ones round it (playtest 2026-11-19)', () => {
  /** A walk 6 m up run 4 s along x, then let go. */
  function walked() {
    const { w, me } = started(6);
    run(w, 4, none, me, 9);
    run(w, 1 / 60, { ...none, letGo: true }, me);
    return { w, path: w.slices.filter((s) => s.x > 0.5) };
  }

  it('the mushrooms change size and shape along the line ("about the same size for every mushroom")', () => {
    const { path } = walked();
    const mean = (a: number[]) => a.reduce((t, v) => t + v, 0) / a.length;
    const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) ** 2))); };
    // Slice by slice the fungus swells and thins: its mean cap size differs a lot from place to place.
    const sizes = path.map((s) => mean(fungusLayout(s).map((m) => m.r)));
    expect(Math.max(...sizes) / Math.min(...sizes)).toBeGreaterThan(1.8);
    // Smoothly, not at random from slice to slice (it grows, it does not flicker).
    for (let i = 1; i < sizes.length; i++) expect(Math.abs(sizes[i] - sizes[i - 1])).toBeLessThan(0.12);
    // Shapes: flat shelves and tall narrow ones, and some much bigger than the rest.
    const all = path.flatMap((s) => fungusLayout(s));
    expect(sd(all.map((m) => m.h))).toBeGreaterThan(0.25);
    expect(all.some((m) => m.r > 0.6)).toBe(true);
    expect(all.some((m) => m.r < 0.15)).toBe(true);
  });

  it('one stalk runs the whole way, unbroken, thick at its foot and thinner toward its cap', () => {
    const { w, path } = walked();
    const st = fungusStalk(w.slices);
    expect(st.length).toBeGreaterThanOrEqual(path.length - 1);
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1], b = st[i];
      if (a.walk !== b.walk) continue;
      expect(Math.hypot(b.ax - a.bx, b.ay - a.by, b.az - a.bz)).toBeLessThan(1e-6);
    }
    expect(st[0].r).toBeGreaterThan(st[st.length - 1].r * 1.3);
    // Under her feet, inside the fungus (not poking above its top).
    for (const s of st) expect(s.by).toBeLessThan(s.top);
  });

  it('a big cap at its end is what she stands on, and it stays when she lets go', () => {
    const { w } = walked();
    const caps = w.slices.filter((s) => s.cap);
    expect(caps.length).toBe(1);
    const end = caps[0];
    expect(end).toBe(w.slices[w.slices.length - 1]);
    const c = fungusCap(end);
    expect(c.r).toBeGreaterThanOrEqual(FUNGUS.capR);
    // Its top is her feet (the drawn cap stands CAP.tall r h over its foot, along its leaning stem).
    expect(c.y + capAxis(end).y * CAP.tall * c.r * c.h).toBeCloseTo(end.top, 1);
    // Solid the whole width of the cap.
    expect(end.collider.r).toBeCloseTo(FUNGUS.capR, 5);
    // While she walks, the cap moves with her: only the newest slice has it.
    const { w: w2, me } = started(4);
    run(w2, 1, none, me, 9);
    expect(w2.slices.filter((s) => s.cap)).toEqual([w2.slices[w2.slices.length - 1]]);
  });
});

describe('the big cap grows on its stalk and leans the way she goes (playtest 2026-11-19, round 6: "the cap is vertical ... not attached to anything")', () => {
  /** A walk 5 m up, run along (vx, vz). */
  function walkedAlong(vx: number, vz: number) {
    const { w, me } = started(5);
    for (let t = 0; t < 2; t += 1 / 60) {
      const on = false;
      w.update(1 / 60, none, me, on, flat);
      me.x += vx / 60; me.z += vz / 60;
      me.y = w.level;
    }
    return { w, end: w.slices[w.slices.length - 1] };
  }

  it('its head tilts a little toward the way she walks, whichever way that is', () => {
    for (const [vx, vz] of [[9, 0], [0, -9], [-6, 6]]) {
      const { end } = walkedAlong(vx, vz);
      const c = fungusCap(end);
      const L = Math.hypot(vx, vz);
      // Leaning toward her heading...
      expect(c.tx * (vx / L) + c.tz * (vz / L)).toBeGreaterThan(0.95);
      // ...slightly: not upright, not falling over.
      expect(c.tilt).toBeGreaterThan(0.2);
      expect(c.tilt).toBeLessThan(0.5);
      const a = capAxis(end);
      expect(a.x * (vx / L) + a.z * (vz / L)).toBeGreaterThan(0.15);
    }
  });

  it('its top is still under her feet when it leans', () => {
    const { end } = walkedAlong(9, 0);
    const c = fungusCap(end), a = capAxis(end), len = CAP.tall * c.r * c.h;
    expect(c.x + a.x * len).toBeCloseTo(end.x, 5);
    expect(c.y + a.y * len).toBeCloseTo(end.top, 5);
    expect(c.z + a.z * len).toBeCloseTo(end.z, 5);
  });

  it('the stalk runs into its stem: the last piece ends at the cap\'s neck, behind and under her (it grows up into the cap)', () => {
    const { w, end } = walkedAlong(9, 0);
    const st = fungusStalk(w.slices);
    const last = st[st.length - 1];
    const n = capNeck(end);
    expect(Math.hypot(last.bx - n.x, last.by - n.y, last.bz - n.z)).toBeLessThan(1e-6);
    expect(n.y).toBeLessThan(end.top - 0.3);
    expect(n.x).toBeLessThan(end.x);
    // As thick there as the cap's own stem, not a thread.
    expect(last.r).toBeGreaterThanOrEqual(CAP.neckR - 1e-9);
  });

  it('a walk of one slice still stands on a stalk up out of the ground into its cap', () => {
    const { w, me } = started(0);
    run(w, 0.4, up, me);
    const st = fungusStalk(w.slices);
    const end = w.slices[w.slices.length - 1];
    const n = capNeck(end);
    const last = st[st.length - 1];
    expect(Math.hypot(last.bx - n.x, last.by - n.y, last.bz - n.z)).toBeLessThan(1e-6);
    // Rooted: it starts in (or at) the ground.
    expect(st[0].ay).toBeLessThanOrEqual(1e-6);
  });
});
