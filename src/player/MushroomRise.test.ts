import { describe, expect, it } from 'vitest';
import { CAP, FUNGUS, FungusWalk, STALK_SINK, capAxis, capNeck, fungusCap, fungusLayout, fungusShown, fungusStalk, stalkShown, type FungusKeys, type FungusSlice } from './MushroomRise';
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
    expect(c.top - c.bottom!).toBeGreaterThan(0.9);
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

describe('the fungus is a tube of tiny mushrooms round the stalk, as thick climbing as walking (playtest 2026-11-19, round 7)', () => {
  /** The distance of a point from the line through a and b. */
  const off = (p: { x: number; y: number; z: number }, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => {
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, L = Math.hypot(ux, uy, uz);
    const px = p.x - a.x, py = p.y - a.y, pz = p.z - a.z, t = (px * ux + py * uy + pz * uz) / (L * L);
    return Math.hypot(px - ux * t, py - uy * t, pz - uz * t);
  };
  /** How far the drawn caps reach out from the axis: each mushroom's foot plus its height along its own lean. */
  const reach = (f: ReturnType<typeof fungusLayout>, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => f.map((m) => {
    const len = 1.6 * m.r * m.h, s = Math.sin(m.tilt);
    return off({ x: m.x + m.tx * s * len, y: m.y + Math.cos(m.tilt) * len, z: m.z + m.tz * s * len }, a, b);
  });
  const mean = (v: number[]) => v.reduce((t, x) => t + x, 0) / v.length;
  // A slice grown climbing in place (its segment straight up) and one grown walking (its segment level).
  const up = { x: 0, z: 0, top: 6, seed: 7, ax: 0, ay: 4.95, az: 0 };
  const level = { x: 0.4, z: 0, top: 6, seed: 7, ax: 0, ay: 6 - STALK_SINK, az: 0 };
  const end = (s: typeof up) => ({ x: s.x, y: s.top - STALK_SINK, z: s.z });

  it('climbing and walking grow the same thickness: the same reach round the axis, the same number a metre', () => {
    const fu = fungusLayout(up), fl = fungusLayout(level);
    const ru = mean(reach(fu, { x: up.ax, y: up.ay, z: up.az }, end(up)));
    const rl = mean(reach(fl, { x: level.ax, y: level.ay, z: level.az }, end(level)));
    expect(ru).toBeGreaterThan(0.35);
    expect(Math.abs(ru - rl) / ru).toBeLessThan(0.15);
    const perM = (f: unknown[], s: typeof up) => f.length / Math.hypot(s.x - s.ax, s.top - STALK_SINK - s.ay, s.z - s.az);
    expect(Math.abs(perM(fu, up) - perM(fl, level)) / perM(fu, up)).toBeLessThan(0.25);
  });

  it('every mushroom stands on the tube (none hang metres under it or out to the side)', () => {
    for (const s of [up, level]) for (const m of fungusLayout(s)) expect(off(m, { x: s.ax, y: s.ay, z: s.az }, end(s))).toBeLessThan(0.5);
  });

  it('all the way round it: they point every way out from the axis', () => {
    const f = fungusLayout(level);
    const sides = new Set(f.map((m) => Math.round(Math.atan2(m.y - (level.top - STALK_SINK), m.z) / (Math.PI / 2))));
    expect(sides.size).toBeGreaterThanOrEqual(4);
  });

  it('walking, the ones on top stand near upright under her feet, close to the top', () => {
    const f = fungusLayout(level).filter((m) => m.y > level.top - STALK_SINK + 0.15);
    expect(f.length).toBeGreaterThanOrEqual(2);
    for (const m of f) expect(m.tilt).toBeLessThan(1.0);
    // Their caps come up to her feet, not far over them.
    for (const m of f) expect(m.y + Math.cos(m.tilt) * 1.6 * m.r * m.h).toBeLessThan(level.top + 0.25);
  });

  it('the same slice always grows the same way (no flicker when redrawn)', () => {
    expect(fungusLayout(level)).toEqual(fungusLayout(level));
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

  it('as thick at the end of the line as at its start: the fungus does not swell and thin (round 7: "uniform throughout")', () => {
    const { path } = walked();
    const sizes = path.map((s) => fungusLayout(s).reduce((t, m) => t + m.r, 0) / fungusLayout(s).length);
    expect(Math.max(...sizes) / Math.min(...sizes)).toBeLessThan(1.25);
  });

  it('one stalk runs the whole way, unbroken, one thickness from its foot to its cap', () => {
    const { w, path } = walked();
    const st = fungusStalk(w.slices);
    expect(st.length).toBeGreaterThanOrEqual(path.length - 1);
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1], b = st[i];
      if (a.walk !== b.walk) continue;
      expect(Math.hypot(b.ax - a.bx, b.ay - a.by, b.az - a.bz)).toBeLessThan(1e-6);
    }
    for (const p of st) expect(p.r).toBeCloseTo(st[0].r, 5);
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

  it('climbing straight up it stands upright: no lean before she has gone anywhere (round 7)', () => {
    const { w } = started(5);
    const end = w.slices[w.slices.length - 1];
    expect(fungusCap(end).tilt).toBeLessThan(0.02);
    const a = capAxis(end);
    expect(a.y).toBeGreaterThan(0.999);
  });

  it('it starts to lean once she walks on, and stands up again when she climbs in place', () => {
    const { w, me } = started(3);
    run(w, 0.6, none, me, 9);
    expect(fungusCap(w.slices[w.slices.length - 1]).tilt).toBeGreaterThan(0.2);
    run(w, 1.5, up, me);
    expect(fungusCap(w.slices[w.slices.length - 1]).tilt).toBeLessThan(0.05);
  });

  it('the tube of tiny mushrooms reaches right up into the cap\'s stem (it never thins to a gap under the cap)', () => {
    const { w } = walkedAlong(9, 0);
    const end = w.slices[w.slices.length - 1];
    const f = fungusLayout(end);
    expect(f.length).toBeGreaterThan(3);
    const n = capNeck(end);
    expect(Math.min(...f.map((m) => Math.hypot(m.x - n.x, m.y - n.y, m.z - n.z)))).toBeLessThan(0.6);
  });
});

describe('the stem never lags behind its cap (playtest 2026-11-19, round 8: "the cap and the main stem are delayed at connecting ... always a gap")', () => {
  it('at every moment of a fast walk, the drawn tube and stalk reach right up into the cap', () => {
    const { w, me } = started(4);
    for (let t = 0; t < 1.5; t += 1 / 60) {
      w.update(1 / 60, none, me, false, flat);
      me.x += 11 / 60;
      me.y = w.level;
      const end = w.slices[w.slices.length - 1];
      const n = capNeck(end);
      // The tiny mushrooms of the newest slice are out in full the moment it grows...
      const shown = fungusLayout(end).filter((f) => fungusShown(end, f) > 0.95);
      expect(shown.length).toBeGreaterThan(3);
      expect(Math.min(...shown.map((m) => Math.hypot(m.x - n.x, m.y - n.y, m.z - n.z)))).toBeLessThan(0.6);
      // ...and so is its piece of stalk, which ends in the cap's stem.
      expect(stalkShown(end)).toBeGreaterThan(0.95);
    }
  });

  it('it still shrinks away at the end of its life', () => {
    const { w } = started(2);
    const s = w.slices[0];
    s.t = FUNGUS.life + FUNGUS.fade * 0.5;
    expect(fungusShown(s, fungusLayout(s)[0])).toBeCloseTo(0.5, 5);
    expect(stalkShown(s)).toBeCloseTo(0.5, 5);
  });
});

describe('going down, the cap faces down and the stem keeps its mushrooms (playtest 2026-11-19, round 8)', () => {
  /** Mushrooms drawn of a slice (the renderer leaves out what stands above its top). */
  const drawn = (s: FungusSlice) => fungusLayout(s).filter((f) => fungusShown(s, f) > 0);

  /** Walked out 5 m up, then straight down in place for `secs`. */
  function walkedThenDown(secs: number) {
    const { w, me } = started(5);
    run(w, 0.6, none, me, 9);
    run(w, secs, down, me);
    return { w, me };
  }

  it('the cap faces down when she comes down: tilted well past its walking lean, toward the way she went', () => {
    const { w } = walkedThenDown(0.45);
    const end = w.slices[w.slices.length - 1];
    expect(w.walking).toBe(true);
    const c = fungusCap(end);
    expect(c.tilt).toBeGreaterThan(0.8);
    expect(c.tx).toBeGreaterThan(0.9);
  });

  it('climbing it stands up, walking it leans a little, coming down it faces down', () => {
    const climb = started(5).w;
    const tUp = fungusCap(climb.slices[climb.slices.length - 1]).tilt;
    const { w, me } = started(5);
    run(w, 0.6, none, me, 9);
    const tWalk = fungusCap(w.slices[w.slices.length - 1]).tilt;
    run(w, 0.45, down, me);
    const tDown = fungusCap(w.slices[w.slices.length - 1]).tilt;
    expect(tUp).toBeLessThan(tWalk);
    expect(tWalk).toBeLessThan(tDown);
  });

  it('straight down, the stem it grows is covered in tiny mushrooms all the way (no bare pole)', () => {
    const { w } = walkedThenDown(0.45);
    const walk = w.slices[w.slices.length - 1].walk;
    const shown = w.slices.filter((s) => s.walk === walk).flatMap((s) => drawn(s));
    for (const p of fungusStalk(w.slices).filter((q) => q.walk === walk)) {
      const L = Math.hypot(p.bx - p.ax, p.by - p.ay, p.bz - p.az);
      for (let d = 0; d <= L; d += 0.3) {
        const k = L > 0 ? d / L : 0;
        const x = p.ax + (p.bx - p.ax) * k, y = p.ay + (p.by - p.ay) * k, z = p.az + (p.bz - p.az) * k;
        // (The last stretch runs up into the cap's own stem.)
        if (p.slice.cap && L - d < 0.6) continue;
        expect(Math.min(...shown.map((f) => Math.hypot(f.x - x, f.y - y, f.z - z)))).toBeLessThan(0.6);
      }
    }
  });

  it('nothing of it is left standing over her head as she comes down in place', () => {
    const { w, me } = walkedThenDown(0.45);
    for (const s of w.slices) if (Math.hypot(me.x - s.x, me.z - s.z) < FUNGUS.r) expect(s.top).toBeLessThanOrEqual(w.level + 0.6);
  });

  it('another walk she comes down through still sinks under her: none of its mushrooms stand above her feet', () => {
    const s = { t: 1, top: 2, sunk: true };
    const f = { x: 0, y: 3, z: 0, yaw: 0, tilt: 0, tx: 1, tz: 0, r: 0.2, h: 1, delay: 0 };
    expect(fungusShown(s, f)).toBe(0);
    expect(fungusShown({ ...s, sunk: false }, f)).toBe(1);
  });
});

describe('a friend\'s fungus walk, drawn from their poses (the playtest of 2026-11-21: the other player saw Wren walking on air)', () => {
  const flat = () => 0;
  function walkAlong(f: FungusWalk, steps: number, y: number) {
    for (let i = 0; i <= steps; i++) f.trace(1 / 20, { x: i * 0.25, y, z: 0 }, true, flat);
  }
  it('grows slices under where they walk, at their feet, while the walk bit is on', () => {
    const f = new FungusWalk();
    walkAlong(f, 40, 3);
    expect(f.slices.length).toBeGreaterThan(6);
    for (const s of f.slices) expect(s.top).toBeCloseTo(3, 1);
    expect(f.slices.at(-1)!.x).toBeGreaterThan(8);
  });
  it('the same path grows the same wall', () => {
    const a = new FungusWalk(), b = new FungusWalk();
    walkAlong(a, 30, 2.5); walkAlong(b, 30, 2.5);
    expect(a.slices.map((s) => [s.x, s.z, s.top, s.seed])).toEqual(b.slices.map((s) => [s.x, s.z, s.top, s.seed]));
  });
  it('the cap stays when the bit goes off, and it all fades in its own time', () => {
    const f = new FungusWalk();
    walkAlong(f, 20, 2);
    const n = f.slices.length;
    f.trace(1 / 20, { x: 5, y: 2, z: 0 }, false, flat);
    expect(f.slices.length).toBe(n);
    for (let i = 0; i < 20 * 10; i++) f.trace(1 / 20, { x: 5, y: 0, z: 0 }, false, flat);
    expect(f.slices.length).toBe(0);
  });
  it('never asks for a collider: what others see does not block', () => {
    const f = new FungusWalk();
    let added = 0;
    f.onAdd = () => added++;
    walkAlong(f, 20, 2);
    expect(added).toBe(0);
  });
});

describe('the fungus walk under a roof (the playtest of 2026-11-22: up through the Endless Halls\' ceiling)', () => {
  it('climbs only to a head below the roof, never through it', () => {
    const f = new FungusWalk();
    const me = { x: 0, y: 0, z: 0 };
    const roof = () => 3.3;
    for (let i = 0; i < 400; i++) {
      f.update(1 / 60, { up: true, down: false, letGo: false }, me, i === 0 || !f.walking, () => 0, roof);
      if (f.walking) me.y = f.level;
    }
    expect(f.walking).toBe(true);
    expect(f.level).toBeLessThanOrEqual(3.3 - 1.95 + 1e-6);
    expect(f.level).toBeGreaterThan(1);
  });
});

describe('the fungus walk and a jump across the map (review N3, round 10)', () => {
  it('a teleport (a portal, the Rift, a wipe back to the spawn) ends the walk: no wall laid from the old spot to the new', () => {
    const { w, me } = started(6);
    run(w, 0.5, none, me, 5);
    expect(w.walking).toBe(true);
    const before = w.slices.length;
    me.x += 900; me.z -= 400; me.y = 0;
    w.update(1 / 60, none, me, true, flat);
    expect(w.walking).toBe(false);
    expect(w.slices.length).toBeLessThanOrEqual(before + 1);
  });

  it('a dash (a fast step) still carries the walk on', () => {
    const { w, me } = started(4);
    for (let i = 0; i < 10; i++) { me.x += 0.6; w.update(1 / 60, none, me, false, flat); }
    expect(w.walking).toBe(true);
  });
});
