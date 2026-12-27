import { describe, expect, it, vi } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { DebrisSim, GRAVITY, MAX_ACTIVE } from './Debris';

const flat = () => 0;
const run = (sim: DebrisSim, s: number, dt = 1 / 60) => { for (let t = 0; t < s; t += dt) sim.step(dt); };

describe('DebrisSim', () => {
  it('does not rebuild its contact grid while every piece sleeps', () => {
    const sim = new DebrisSim(flat);
    const ps = [sim.add({ x: 0, y: 2, z: 0, r: 0.3 }), sim.add({ x: 3, y: 2, z: 0, r: 0.3 })];
    run(sim, 4);
    expect(ps.every((p) => !p.awake)).toBe(true);
    const grid = vi.spyOn(sim as unknown as { grid: () => unknown }, 'grid');
    run(sim, 3);
    expect(grid.mock.calls.length).toBeLessThanOrEqual(1);
    // Once something moves the grid is rebuilt again.
    const p = ps[0];
    sim.wake(p);
    p.vy = 2;
    run(sim, 0.1);
    expect(grid.mock.calls.length).toBeGreaterThan(1);
  });

  it('a dropped piece falls, lands on the ground and comes to rest', () => {
    const sim = new DebrisSim(flat);
    const p = sim.add({ x: 0, y: 5, z: 0, r: 0.3 });
    run(sim, 4);
    expect(p.y).toBeCloseTo(0.3, 1);
    expect(p.awake).toBe(false);
  });

  it('bounces fewer than three times', () => {
    const sim = new DebrisSim(flat);
    const p = sim.add({ x: 0, y: 8, z: 0, r: 0.3 });
    run(sim, 4);
    expect(p.bounces).toBeLessThan(3);
  });

  it('slides to a stop on the ground (friction)', () => {
    const sim = new DebrisSim(flat);
    const p = sim.add({ x: 0, y: 0.3, z: 0, r: 0.3, vx: 6 });
    run(sim, 4);
    expect(p.x).toBeGreaterThan(0.5);
    expect(p.x).toBeLessThan(8);
    expect(p.awake).toBe(false);
  });

  it('follows the ground it lands on', () => {
    const sim = new DebrisSim((x) => (x > 0 ? 3 : 0));
    const p = sim.add({ x: 2, y: 9, z: 0, r: 0.25 });
    run(sim, 4);
    expect(p.y).toBeCloseTo(3.25, 1);
  });

  it('never has more than MAX_ACTIVE awake', () => {
    const sim = new DebrisSim(flat);
    for (let i = 0; i < MAX_ACTIVE + 120; i++) sim.add({ x: (i % 30) * 2, y: 0.3, z: Math.floor(i / 30) * 2, r: 0.3, vx: 1 });
    expect(sim.active).toBeLessThanOrEqual(MAX_ACTIVE);
    sim.step(1 / 60);
    expect(sim.active).toBeLessThanOrEqual(MAX_ACTIVE);
  });

  it('pieces dropped on one spot pile up higher than one piece', () => {
    const sim = new DebrisSim(flat);
    const ps = [];
    for (let i = 0; i < 25; i++) ps.push(sim.add({ x: (i % 5) * 0.05, y: 1 + i * 0.7, z: 0, r: 0.3 }));
    run(sim, 6);
    expect(Math.max(...ps.map((p) => p.y))).toBeGreaterThan(0.75);
  });

  it('wakes and pushes pieces near a blast', () => {
    const sim = new DebrisSim(flat);
    const p = sim.add({ x: 1, y: 0.3, z: 0, r: 0.3 });
    run(sim, 2);
    expect(p.awake).toBe(false);
    sim.blast(0, 0, 0, 3, 10);
    expect(p.awake).toBe(true);
    expect(p.vx).toBeGreaterThan(0);
    expect(p.vy).toBeGreaterThan(0);
  });

  it('a sweep carries pieces on along a heading: it wakes them, never lifts them, and twenty of it are no more than one', () => {
    const sim = new DebrisSim(flat);
    const p = sim.add({ x: 1, y: 0.3, z: 0, r: 0.3 }), far = sim.add({ x: 9, y: 0.3, z: 0, r: 0.3 });
    run(sim, 2);
    expect(p.awake).toBe(false);
    sim.sweep(0, 0.3, 0, 3, 1, 0, 6);
    expect(p.awake).toBe(true);
    expect(p.vx).toBeCloseTo(6 * (1 - 1 / 3), 5);
    expect(p.vy).toBe(0);
    expect(p.vz).toBe(0);
    for (let i = 0; i < 20; i++) sim.sweep(0, 0.3, 0, 3, 1, 0, 6);
    expect(p.vx).toBeCloseTo(6 * (1 - 1 / 3), 5);
    // (One already going faster that way is left alone; one out of reach is not woken.)
    p.vx = 9;
    sim.sweep(0, 0.3, 0, 3, 1, 0, 6);
    expect(p.vx).toBe(9);
    expect(far.awake).toBe(false);
  });

  it('a resting piece whose ground drops away falls again', () => {
    let floor = 2;
    const sim = new DebrisSim(() => floor);
    const p = sim.add({ x: 0, y: 2.3, z: 0, r: 0.3 });
    run(sim, 2);
    expect(p.awake).toBe(false);
    floor = 0;
    run(sim, 3);
    expect(p.y).toBeCloseTo(0.3, 1);
  });

  it('drops pieces that fall into the void', () => {
    const sim = new DebrisSim(() => -1000);
    sim.add({ x: 0, y: 0, z: 0, r: 0.3 });
    run(sim, 5);
    expect(sim.pieces.length).toBe(0);
  });

  it('falls at real gravity', () => {
    expect(GRAVITY).toBeCloseTo(9.81, 1);
  });

  it('a box comes to rest flat on its broad face, its half-height up', () => {
    const sim = new DebrisSim(flat);
    // A slab 2 x 0.3 x 1.2 m, dropped tumbling at a slant.
    const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0.4, 0.2).normalize(), 0.9);
    const p = sim.add({ x: 0, y: 3, z: 0, r: 1.2, box: { x: 1, y: 0.15, z: 0.6 }, q, wx: 2, wz: -3 });
    run(sim, 6);
    expect(p.awake).toBe(false);
    expect(p.y).toBeGreaterThan(0.1);
    expect(p.y).toBeLessThan(0.22);
    // Its thin axis (local y) points up or down.
    const up = new Vector3(0, 1, 0).applyQuaternion(new Quaternion(p.qx, p.qy, p.qz, p.qw));
    expect(Math.abs(up.y)).toBeGreaterThan(0.95);
  });

  it('a box landing on its corner tips over instead of standing on it', () => {
    const sim = new DebrisSim(flat);
    const q = new Quaternion().setFromEuler({ x: Math.PI / 4, y: 0, z: Math.PI / 5, order: 'XYZ' } as never);
    const p = sim.add({ x: 0, y: 2, z: 0, r: 0.9, box: { x: 0.5, y: 0.5, z: 0.5 }, q });
    run(sim, 6);
    expect(p.y).toBeCloseTo(0.5, 1);
  });

  it('three boxes dropped on each other stack and stay stacked', () => {
    const sim = new DebrisSim(flat);
    const b = { x: 0.6, y: 0.25, z: 0.6 };
    const ps = [0, 1, 2].map((i) => sim.add({ x: i * 0.05, y: 0.25 + i * 0.6, z: 0, r: 0.9, box: b }));
    run(sim, 6);
    const ys = ps.map((p) => p.y).sort((a, c) => a - c);
    expect(ys[0]).toBeCloseTo(0.25, 1);
    expect(ys[1]).toBeGreaterThan(0.6);
    expect(ys[2]).toBeGreaterThan(1.1);
  });

  it('each bounce of a dropped box is lower than the last', () => {
    const sim = new DebrisSim(flat);
    const p = sim.add({ x: 0, y: 6, z: 0, r: 0.5, box: { x: 0.3, y: 0.3, z: 0.3 } });
    const peaks: number[] = [];
    let up = false, prev = p.y;
    for (let t = 0; t < 4; t += 1 / 120) {
      sim.step(1 / 120);
      if (p.y > prev) up = true;
      else if (up && p.y < prev) { if (prev > 0.4) peaks.push(prev); up = false; }
      prev = p.y;
    }
    for (let i = 1; i < peaks.length; i++) expect(peaks[i]).toBeLessThan(peaks[i - 1]);
  });

  it('over the cap it freezes pieces where they are, never deletes one in the air', () => {
    const sim = new DebrisSim(flat, 10);
    const ps = [];
    for (let i = 0; i < 20; i++) ps.push(sim.add({ x: i * 2, y: 5, z: 0, r: 0.3 }));
    expect(sim.active).toBeLessThanOrEqual(10);
    expect(ps.every((p) => !p.dead)).toBe(true);
  });

  it('a piece placed where it stood does not jump on its first step (no pop when a building turns to chunks)', () => {
    const sim = new DebrisSim(flat);
    const b = { x: 0.5, y: 0.5, z: 0.5 };
    // Two chunks of a wall touching each other, standing on the ground.
    const a = sim.add({ x: 0, y: 0.5, z: 0, r: 0.9, box: b });
    const c = sim.add({ x: 0.95, y: 0.5, z: 0, r: 0.9, box: b });
    sim.step(1 / 60);
    expect(Math.abs(a.x)).toBeLessThan(0.02);
    expect(Math.abs(c.x - 0.95)).toBeLessThan(0.02);
  });

  it('a heap of thirty tumbling chunks settles: all asleep, none sunk into the ground, none flung away', () => {
    const sim = new DebrisSim(flat);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const ps = [];
    for (let i = 0; i < 30; i++) {
      const b = { x: 0.2 + rnd() * 0.6, y: 0.1 + rnd() * 0.3, z: 0.2 + rnd() * 0.5 };
      const q = new Quaternion().setFromAxisAngle(new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), rnd() * 3);
      ps.push(sim.add({ x: (rnd() - 0.5) * 3, y: 1 + i * 0.4, z: (rnd() - 0.5) * 3, r: Math.hypot(b.x, b.y, b.z), box: b, q, wx: rnd() * 4 - 2, wz: rnd() * 4 - 2 }));
    }
    run(sim, 10);
    expect(ps.filter((p) => p.awake).length).toBeLessThanOrEqual(1);
    for (const p of ps) {
      expect(p.y).toBeGreaterThan(0.05);
      expect(Math.hypot(p.x, p.z)).toBeLessThan(8);
    }
  });
});

describe('a resting piece and its own rubble collider (review 2026-11-16)', () => {
  it('the sleep check asks for the ground under the piece itself, so a host can leave its own collider out', () => {
    let floor = 2;
    const asked: unknown[] = [];
    const sim = new DebrisSim((_x, _z, _y, p) => { asked.push(p); return floor; });
    const p = sim.add({ x: 0, y: 3, z: 0, r: 0.3 });
    run(sim, 4);
    expect(p.awake).toBe(false);
    floor = 0;
    run(sim, 0.5);
    expect(asked).toContain(p);
    expect(p.awake).toBe(true);
  });
  it('onWake fires when a sleeping piece wakes (the host drops its rubble collider then)', () => {
    const sim = new DebrisSim(flat);
    const woke: unknown[] = [];
    sim.onWake = (q) => woke.push(q);
    const p = sim.add({ x: 0, y: 1, z: 0, r: 0.3 });
    run(sim, 4);
    expect(p.awake).toBe(false);
    sim.blast(0, 0, 0, 3, 5);
    expect(woke).toEqual([p]);
  });
});

describe('nothing floats (playtest 2026-11-17: blocks hanging in the air over a collapse)', () => {
  it('over the cap, a piece that touched something once and is falling again is not frozen in the air', () => {
    const sim = new DebrisSim(() => 0, 1);
    const p = sim.add({ x: 0, y: 3, z: 0, r: 0.35, box: { x: 0.3, y: 0.2, z: 0.3 }, vy: -3 });
    // (It glanced off another piece a moment ago: the sim remembers it as grounded.)
    p.grounded = true;
    for (let i = 0; i < 4; i++) sim.add({ x: 10 + i * 2, y: 4, z: 0, r: 0.3 });
    for (let i = 0; i < 240; i++) sim.step(1 / 60);
    expect(p.y).toBeLessThan(0.6);
  });
  it('a resting piece whose ground went away under one end, not its middle, still falls', () => {
    let wallTop = 2;
    // A ledge 2 m high for x < 0.2; the piece rests on it with most of its length out over the drop.
    const ground = (x: number) => (x < 0.2 ? wallTop : 0);
    const sim = new DebrisSim((x) => ground(x));
    const p = sim.add({ x: 0, y: 2.1, z: 0, r: 0.6, box: { x: 0.5, y: 0.1, z: 0.2 } });
    for (let i = 0; i < 120; i++) sim.step(1 / 60);
    wallTop = 0;
    for (let i = 0; i < 180; i++) sim.step(1 / 60);
    expect(p.y).toBeLessThan(0.5);
  });
  // Playtest 2026-11-18: a block asleep 2 m up with nothing under it, a lower piece beside it counted as its support.
  it('a sleeping piece whose ground went away is not held up by a lower piece beside it, only by one under it', () => {
    let shelf = 2;
    const sim = new DebrisSim((x) => (x < 0.4 ? shelf : 0));
    const p = sim.add({ x: 0, y: 2.2, z: 0, r: 0.4, box: { x: 0.3, y: 0.2, z: 0.3 } });
    // A big block on the ground beside the shelf (x 0.5..2.3): lower, and within the old loose test's reach.
    const q = sim.add({ x: 1.4, y: 0.9, z: 0, r: 1.56, box: { x: 0.9, y: 0.9, z: 0.9 } });
    for (let i = 0; i < 120; i++) sim.step(1 / 60);
    expect(p.awake).toBe(false);
    shelf = 0;
    for (let i = 0; i < 180; i++) sim.step(1 / 60);
    expect(p.y).toBeLessThan(0.6);
    expect(q.y).toBeLessThan(1.0);
  });
});

describe('a cloud of blocks never holds itself up (playtest 2026-11-18, third round: a thrown Stone Wall hung in the air in pieces)', () => {
  it('a sleeping block with a gap under it, over a lower block it does not touch, falls onto it', () => {
    const sim = new DebrisSim(() => 0);
    const low = sim.add({ x: 0, y: 0.5, z: 0, r: 0.87, box: { x: 0.5, y: 0.5, z: 0.5 } });
    // 0.6 m of air between them: within the bounding spheres' reach, not touching.
    const high = sim.add({ x: 0.2, y: 2.1, z: 0, r: 0.87, box: { x: 0.5, y: 0.5, z: 0.5 } });
    for (let i = 0; i < 60; i++) sim.step(1 / 60);
    high.y = 2.1; high.vx = high.vy = high.vz = 0; high.awake = false;
    for (let i = 0; i < 90; i++) sim.step(1 / 60);
    expect(high.y).toBeLessThan(1.6);
    expect(low.y).toBeLessThan(0.6);
  });
});

describe('falling through a building\'s column (playtest 2026-11-18: pieces "teleport to their previous position a bit, then drop")', () => {
  /** A solid column 5 m tall over |x| < 2 (a wall or roof still standing above), the ground at 0; `below` asks for surfaces under it. */
  const column = (x: number, _z: number, _y: number, _p?: unknown, below?: number) => {
    const col = Math.abs(x) < 2 ? 5 : 0;
    return below !== undefined && col > below ? 0 : col;
  };
  it('a block knocked loose inside it falls on down, never popped up onto its top', () => {
    const sim = new DebrisSim(column);
    const p = sim.add({ x: 0.5, y: 3, z: 0, r: 0.45, box: { x: 0.3, y: 0.25, z: 0.3 } });
    let prev = p.y, worst = 0;
    for (let i = 0; i < 240; i++) { sim.step(1 / 60); worst = Math.max(worst, p.y - prev); prev = p.y; }
    expect(worst).toBeLessThan(0.1);
    expect(p.y).toBeLessThan(0.6);
  });
  it('a ball inside it too', () => {
    const sim = new DebrisSim(column);
    const p = sim.add({ x: -0.5, y: 2.5, z: 0, r: 0.3 });
    let prev = p.y, worst = 0;
    for (let i = 0; i < 240; i++) { sim.step(1 / 60); worst = Math.max(worst, p.y - prev); prev = p.y; }
    expect(worst).toBeLessThan(0.1);
    expect(p.y).toBeLessThan(0.5);
  });
  it('one dropped onto it from above still lands on its top', () => {
    const sim = new DebrisSim(column);
    const p = sim.add({ x: 0, y: 8, z: 0, r: 0.45, box: { x: 0.3, y: 0.25, z: 0.3 } });
    for (let i = 0; i < 240; i++) sim.step(1 / 60);
    expect(p.y).toBeGreaterThan(5);
    expect(p.y).toBeLessThan(5.6);
  });
});
